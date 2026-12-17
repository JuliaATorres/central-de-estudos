"""FastAPI application for Central de Estudos."""
from __future__ import annotations

import contextlib
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Optional
from uuid import UUID, uuid4

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from .config import settings
from .database import (
    session_scope,
    CollectionModel,
    NotebookModel,
    SourceModel,
    GenerationModel,
    DocumentModel,
    AdminOperationModel,
    JobModel,
    init_db,
    get_session,
    migrate_from_json_catalog,
)
from .engine import (
    upload_pdf,
    generate_materials,
    plan_rename,
    execute_rename,
    plan_move,
    execute_move,
    archive_item,
    restore_item,
    delete_preview_engine,
    delete_confirm_engine,
    sync_catalog_from_db,
    load_or_migrate_catalog,
    sync_db_to_json,
    clean_title,
    pdf_title,
    full_id,
)
from .schemas import (
    Collection,
    Notebook,
    Source,
    Generation,
    GenerationOutput,
    Document,
    AdminOperation,
    AdminOperationKind,
    AdminOperationStatus,
    GenerationKind,
    ItemKind,
    Job,
    JobStatus,
    JobResponse,
    JobCreate,
    JobAcknowledge,
    NameRequest,
    RenameRequest,
    MoveRequest,
    DeleteConfirmRequest,
    GenerationRequest,
    CatalogProjection,
    HealthResponse,
    OperationsResponse,
    ContentResponse,
    UploadResponse,
)


# --- Queue System ---

class LocalLock:
    """Prevent multiple servers using the same local queue."""

    def __init__(self, path: Path):
        self.path = path
        self.file = None

    def acquire(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        f = self.path.open("a+b")
        try:
            if f.seek(0, 2) == 0:
                f.write(b"0")
                f.flush()
            f.seek(0)
            if sys.platform == "win32":
                import msvcrt
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except Exception:
            f.close()
            raise RuntimeError("Outra instância da API está usando esta fila. Encerre-a primeiro.")
        self.file = f

    def release(self):
        if self.file:
            self.file.close()
            self.file = None


class JobQueue:
    """Sequential job queue with persistence."""

    def __init__(self):
        self.jobs_dir = settings.jobs_dir
        self.staging_dir = settings.staging_dir
        self.lock = LocalLock(settings.lock_file)
        self.executor: Optional[ThreadPoolExecutor] = None
        self.guard = threading.RLock()

    def start(self):
        self.lock.acquire()
        try:
            self.jobs_dir.mkdir(parents=True, exist_ok=True)
            self.staging_dir.mkdir(parents=True, exist_ok=True)

            # Mark interrupted jobs on restart
            for path in self.jobs_dir.glob("*.json"):
                job = json.loads(path.read_text(encoding="utf-8-sig"))
                if job.get("status") in ("queued", "running"):
                    job.update(
                        status="interrupted",
                        finished_at=datetime.now(timezone.utc).isoformat(),
                        error={
                            "code": "SERVER_RESTART",
                            "message": "Execução prévia interrompida. Confira o motor e o catálogo; não houve reenvio automático.",
                        },
                    )
                    atomic_json_write(path, job)

            self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="central-estudos")
        except Exception:
            self.lock.release()
            raise

    def stop(self):
        try:
            if self.executor:
                self.executor.shutdown(wait=True, cancel_futures=False)
        finally:
            self.lock.release()

    def all_jobs(self) -> list[dict]:
        with self.guard:
            return sorted(
                (json.loads(p.read_text(encoding="utf-8-sig")) for p in self.jobs_dir.glob("*.json")),
                key=lambda x: x["created_at"],
                reverse=True,
            )

    def get_job(self, jid: str) -> dict:
        try:
            UUID(jid)
        except ValueError:
            raise HTTPException(404, "Operação não encontrada.")
        path = self.jobs_dir / (jid + ".json")
        if not path.is_file():
            raise HTTPException(404, "Operação não encontrada.")
        with self.guard:
            return json.loads(path.read_text(encoding="utf-8-sig"))

    def _write_job(self, job: dict):
        atomic_json_write(self.jobs_dir / (job["id"] + ".json"), job)

    @staticmethod
    def public(job: dict) -> dict:
        return {k: v for k, v in job.items() if k not in ("key_hash", "fingerprint")}

    def submit(
        self,
        operation: str,
        args: list[str],
        *,
        key: Optional[str] = None,
        identity: Optional[dict] = None,
        stage: Optional[Path] = None,
    ) -> dict:
        if key is not None and (not key.strip() or len(key) > 128):
            raise HTTPException(422, "Idempotency-Key inválida.")

        key_hash = hashlib.sha256(key.encode()).hexdigest() if key else None
        fingerprint = hashlib.sha256(
            json.dumps({"operation": operation, "identity": identity or args}, ensure_ascii=False, sort_keys=True).encode()
        ).hexdigest()

        with self.guard:
            existing = self.all_jobs()

            if key_hash:
                old = next((j for j in existing if j.get("key_hash") == key_hash), None)
                if old:
                    if old.get("fingerprint") != fingerprint:
                        raise HTTPException(409, "Esta chave já foi usada para outra operação.")
                    if stage:
                        shutil.rmtree(stage, ignore_errors=True)
                    return self.public(old)

            if any(j.get("status") == "interrupted" and not j.get("acknowledged_at") for j in existing):
                raise HTTPException(
                    409,
                    "Há operação interrompida. Verifique o motor e reconheça a interrupção antes de enviar outra escrita.",
                )

            if sum(j.get("status") in ("queued", "running") for j in existing) >= settings.max_queue_size:
                raise HTTPException(429, "Fila local cheia; aguarde.")

            if not self.executor:
                raise HTTPException(503, "Fila indisponível.")

            job = {
                "id": str(uuid4()),
                "operation": operation,
                "args": args,
                "status": JobStatus.QUEUED.value,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "key_hash": key_hash,
                "fingerprint": fingerprint,
            }
            self._write_job(job)

            try:
                self.executor.submit(self._work, job["id"], args, stage)
            except Exception:
                job.update(
                    status=JobStatus.INTERRUPTED.value,
                    finished_at=datetime.now(timezone.utc).isoformat(),
                    error={"code": "QUEUE_ERROR", "message": "Não foi possível iniciar a operação."},
                )
                self._write_job(job)
                raise

            return self.public(job)

    def _work(self, jid: str, args: list[str], stage: Optional[Path]):
        with self.guard:
            job = self.get_job(jid)

            # Check for blocking interruptions
            if any(
                j["id"] != jid and j.get("status") == "interrupted" and not j.get("acknowledged_at")
                for j in self.all_jobs()
            ):
                job.update(
                    status=JobStatus.INTERRUPTED.value,
                    finished_at=datetime.now(timezone.utc).isoformat(),
                    error={
                        "code": "BLOCKED_BY_INTERRUPTION",
                        "message": "Não executada devido a uma operação anterior interrompida. Confira o journal antes de reconhecer.",
                    },
                )
                self._write_job(job)
                if stage:
                    shutil.rmtree(stage, ignore_errors=True)
                return

            job.update(status=JobStatus.RUNNING.value, started_at=datetime.now(timezone.utc).isoformat())
            self._write_job(job)

        try:
            outcome = self._run_engine(job["operation"], args)
            if outcome.get("status") not in ("completed", "failed", "interrupted"):
                raise RuntimeError("bad outcome")
        except Exception as exc:
            outcome = {
                "status": "interrupted",
                "error": {
                    "code": "ENGINE_EXECUTION",
                    "message": f"Falha de execução local: {exc}. Não houve repetição automática; confira o journal e o catálogo.",
                },
            }
        finally:
            if stage:
                shutil.rmtree(stage, ignore_errors=True)

        # Sync database to JSON for backward compatibility with legacy engine
        if outcome.get("status") in ("completed", "failed"):
            try:
                sync_db_to_json()
            except Exception as e:
                print(f"Warning: Failed to sync database to JSON: {e}")

        with self.guard:
            job.update(outcome, finished_at=datetime.now(timezone.utc).isoformat())
            self._write_job(job)

    def _run_engine(self, operation: str, args: list[str]) -> dict:
        """Run engine operation via subprocess (for now, using existing CLI)."""
        # For MVP, we'll use the existing CLI via subprocess
        # In future, this can call engine functions directly
        cmd = [sys.executable, str(settings.engine_script), *args, "--out", str(settings.materials_dir)]
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1", NO_COLOR="1")
        env.pop("CENTRAL_API_TOKEN", None)

        try:
            process = subprocess.run(
                cmd,
                cwd=str(settings.engine_script.parent),
                env=env,
                shell=False,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                timeout=7200,
            )
        except subprocess.TimeoutExpired:
            return {
                "status": "interrupted",
                "error": {
                    "code": "ENGINE_TIMEOUT",
                    "message": "Limite de espera atingido. A escrita remota pode ter ocorrido; verifique o estado antes de qualquer nova tentativa.",
                },
            }

        if process.returncode:
            return {"status": "failed", "error": safe_error(process.stderr, process.stdout, process.returncode)}

        return {"status": "completed", "result": from_stdout(process.stdout)}

    def acknowledge(self, jid: str) -> dict:
        with self.guard:
            job = self.get_job(jid)
            if job.get("status") != JobStatus.INTERRUPTED.value:
                raise HTTPException(409, "A operação não está interrompida.")
            job["acknowledged_at"] = datetime.now(timezone.utc).isoformat()
            self._write_job(job)
            return self.public(job)


queue = JobQueue()


def atomic_json_write(path: Path, data: dict):
    """Write JSON atomically."""
    tmp = path.with_name(path.name + ".tmp-" + uuid4().hex)
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def from_stdout(stdout: str) -> dict:
    """Extract JSON from CLI stdout."""
    lines = stdout.splitlines()
    for i in reversed(range(len(lines))):
        if lines[i].lstrip().startswith(("{", "[")):
            try:
                parsed = json.loads("\n".join(lines[i:]))
            except json.JSONDecodeError:
                continue
            if isinstance(parsed, (dict, list)):
                return parsed
    for line in reversed(lines):
        import re
        match = re.fullmatch(r"Coleção:\s*(.+)\s+\(([0-9a-fA-F-]{36})\)", line.strip())
        if match:
            return {"id": match.group(2), "name": match.group(1)}
        if line.strip().startswith("Concluído:"):
            return {"status": "complete", "scientific_validation": "pending"}
    return {"status": "complete"}


def safe_error(stderr: str, stdout: str, code: int) -> dict:
    """Sanitize error message."""
    joined = stderr + "\n" + stdout
    if "AUTH_ERROR" in joined:
        return {
            "code": "NOTEBOOKLM_AUTH_REQUIRED",
            "message": "A sessão NotebookLM precisa ser renovada. Pare as mutações, execute notebooklm login localmente e confira operacoes antes de retomar.",
        }
    import re
    candidates = [x.strip() for x in stderr.splitlines() if x.strip().startswith("Interrompido:")]
    msg = candidates[-1][:500] if candidates else "O motor local não concluiu a operação. Consulte o estado do catálogo e do journal antes de repetir."
    msg = re.sub(r"https?://\S+", "[URL privada omitida]", msg)
    if re.search(r"(?i)cookie|access_token|refresh_token|client_secret|authorization\s*[:=]|storage_state\.json", msg):
        msg = "O motor encontrou um problema de sessão/credenciais. Verifique a configuração local sem expor segredos."
    return {"code": "ENGINE_ERROR", "message": msg, "exit_code": code}


# --- Auth ---

security = HTTPBearer(auto_error=False)


def verify_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]):
    if not credentials or credentials.scheme.lower() != "bearer" or not hmac.compare_digest(
        credentials.credentials.encode("utf-8"), settings.api_token.encode("utf-8")
    ):
        raise HTTPException(
            401, "Token local ausente ou inválido.", headers={"WWW-Authenticate": "Bearer"}
        )


# --- Lifespan ---

@asynccontextmanager
async def lifespan(app: FastAPI):
    if len(settings.api_token) < 32 and settings.environment == "production":
        raise RuntimeError("Defina CENTRAL_API_TOKEN com pelo menos 32 caracteres antes de iniciar.")
    if not settings.engine_script.is_file():
        raise RuntimeError("O motor gerador_estudos_v05c.py não está na pasta esperada.")

    # Always initialize database and load catalog
    init_db()
    load_or_migrate_catalog()
    queue.start()

    try:
        yield
    finally:
        queue.stop()


# --- App ---

app = FastAPI(
    title="Central de Estudos — API Local",
    version="0.2.0",
    lifespan=lifespan,
    description="API privada de desenvolvimento. Use somente em localhost. Toda escrita passa pelo motor v0.5C e sua fila sequencial.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter(dependencies=[Depends(verify_token)])
KeyHeader = Annotated[str | None, Header(alias="Idempotency-Key", max_length=128)]


# --- Health ---

@app.get("/health", tags=["Sistema"], response_model=HealthResponse)
def health():
    return {
        "status": "ok",
        "mode": "local",
        "api_version": "0.2.0",
        "engine": "0.5C",
        "remote_health": "not_checked",
    }


@app.get("/auth/validate", tags=["Autenticação"])
def validate_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]):
    """Validate the Bearer token - returns 200 if valid, 401 if invalid."""
    if not credentials or credentials.scheme.lower() != "bearer" or not hmac.compare_digest(
        credentials.credentials.encode("utf-8"), settings.api_token.encode("utf-8")
    ):
        raise HTTPException(
            401, "Token inválido.", headers={"WWW-Authenticate": "Bearer"}
        )
    return {"valid": True, "message": "Token válido"}


# --- Catalog ---

@router.get("/catalogo", tags=["Catálogo"], response_model=CatalogProjection)
def catalogo(incluir_inativos: bool = False):
    data = sync_catalog_from_db()
    if not incluir_inativos:
        # Filter inactive (already done in sync_catalog_from_db)
        pass
    return data


# --- Operations ---

@router.get("/operacoes", tags=["Sistema"], response_model=OperationsResponse)
def operacoes():
    with session_scope() as session:
        pending = session.execute(
            select(AdminOperationModel).where(AdminOperationModel.status != AdminOperationStatus.COMPLETE)
        ).scalar_one_or_none()
        history = session.execute(
            select(AdminOperationModel).where(AdminOperationModel.status == AdminOperationStatus.COMPLETE)
            .order_by(AdminOperationModel.completed_at.desc())
        ).scalars().all()

        return {
            "pendente": AdminOperation.model_validate(pending) if pending else None,
            "historico": [AdminOperation.model_validate(h) for h in history],
        }


# --- Jobs ---

@router.get("/jobs", tags=["Operações"], response_model=list[JobResponse])
def jobs():
    with queue.guard:
        return [queue.public(j) for j in queue.all_jobs()[:100]]


@router.get("/jobs/{job_id}", tags=["Operações"], response_model=JobResponse)
def job(job_id: UUID):
    return queue.public(queue.get_job(str(job_id)))


@router.post("/jobs/{job_id}/reconhecer-interrupcao", tags=["Operações"], response_model=JobResponse)
def acknowledge(job_id: UUID, body: JobAcknowledge):
    return queue.acknowledge(str(job_id))


# --- Disciplinas ---

@router.post("/disciplinas", status_code=202, tags=["Disciplinas"], response_model=JobResponse)
def create_collection(body: NameRequest, key: KeyHeader = None):
    return queue.submit("criar_disciplina", ["disciplina", "--disciplina", clean_title(body.name)], key=key)


@router.get("/disciplinas/{collection_id}", tags=["Disciplinas"], response_model=Collection)
def get_collection(collection_id: UUID):
    with session_scope() as session:
        collection = session.get(CollectionModel, collection_id)
        if not collection:
            raise HTTPException(404, "Disciplina não encontrada.")
        return Collection.model_validate(collection)


# --- Notebooks ---

@router.post("/disciplinas/{collection_id}/notebooks", status_code=202, tags=["Notebooks"], response_model=JobResponse)
def create_notebook(collection_id: UUID, body: NameRequest, key: KeyHeader = None):
    return queue.submit(
        "criar_notebook",
        ["notebook", "--collection-id", str(collection_id), "--aula", clean_title(body.name)],
        key=key,
    )


@router.get("/disciplinas/{collection_id}/notebooks/{notebook_id}", tags=["Notebooks"], response_model=Notebook)
def get_notebook(collection_id: UUID, notebook_id: UUID):
    with session_scope() as session:
        notebook = session.get(NotebookModel, notebook_id)
        if not notebook or notebook.collection_id != collection_id:
            raise HTTPException(404, "Notebook não encontrado.")
        return Notebook.model_validate(notebook)


# --- Fontes ---

@router.post("/disciplinas/{collection_id}/notebooks/{notebook_id}/fontes/consultar", status_code=202, tags=["Fontes"], response_model=JobResponse)
def refresh_sources(collection_id: UUID, notebook_id: UUID, key: KeyHeader = None):
    return queue.submit(
        "consultar_fontes",
        ["fontes", "--collection-id", str(collection_id), "--notebook-id", str(notebook_id)],
        key=key,
    )


@router.get("/disciplinas/{collection_id}/notebooks/{notebook_id}/fontes", tags=["Fontes"], response_model=list[Source])
def list_sources_endpoint(collection_id: UUID, notebook_id: UUID):
    with session_scope() as session:
        notebook = session.get(NotebookModel, notebook_id)
        if not notebook or notebook.collection_id != collection_id:
            raise HTTPException(404, "Notebook não encontrado.")
        return [Source.model_validate(s) for s in notebook.sources if s.available and not s.deleted and not s.archived]


# --- Artefatos ---

@router.post("/disciplinas/{collection_id}/notebooks/{notebook_id}/artefatos/consultar", status_code=202, tags=["Materiais"], response_model=JobResponse)
def refresh_artifacts(collection_id: UUID, notebook_id: UUID, key: KeyHeader = None):
    return queue.submit(
        "consultar_artefatos",
        ["artefatos", "--collection-id", str(collection_id), "--notebook-id", str(notebook_id)],
        key=key,
    )


# --- Upload ---

@router.post("/disciplinas/{collection_id}/notebooks/{notebook_id}/upload", status_code=202, tags=["Fontes"], response_model=UploadResponse)
async def upload(
    collection_id: UUID,
    notebook_id: UUID,
    arquivo: Annotated[UploadFile, File()],
    titulo: Annotated[str | None, Form(max_length=180)] = None,
    key: KeyHeader = None,
):
    stage = None
    try:
        name = pdf_title(arquivo.filename or "")
        custom = clean_title(titulo) if titulo is not None else None
        stage = queue.staging_dir / uuid4().hex
        stage.mkdir(parents=True, exist_ok=False)
        target = stage / name
        size = 0
        hasher = hashlib.sha256()
        first = b""

        with target.open("xb") as dest:
            while chunk := await arquivo.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_upload_size:
                    raise HTTPException(413, "PDF acima de 100 MiB nesta API local.")
                if len(first) < 1024:
                    first = (first + chunk)[:1024]
                hasher.update(chunk)
                dest.write(chunk)

        if b"%PDF-" not in first:
            raise HTTPException(422, "Arquivo não possui cabeçalho PDF válido.")

        args = ["upload", str(target), "--collection-id", str(collection_id), "--notebook-id", str(notebook_id)]
        if custom is not None:
            args += ["--titulo", custom]

        ident = {
            "collection_id": str(collection_id),
            "notebook_id": str(notebook_id),
            "filename": name,
            "sha256": hasher.hexdigest(),
            "titulo": custom,
        }

        result = queue.submit("upload", args, key=key, identity=ident, stage=stage)
        stage = None
        return UploadResponse(job=JobResponse(**result), sha256=hasher.hexdigest(), filename=name)
    finally:
        await arquivo.close()
        if stage:
            shutil.rmtree(stage, ignore_errors=True)


# --- Geração ---

@router.post("/disciplinas/{collection_id}/notebooks/{notebook_id}/gerar", status_code=202, tags=["Materiais"], response_model=JobResponse)
def generate(collection_id: UUID, notebook_id: UUID, body: GenerationRequest, key: KeyHeader = None):
    args = ["gerar", "--collection-id", str(collection_id), "--notebook-id", str(notebook_id), "--tipos", *[k.value for k in dict.fromkeys(body.tipos)]]
    for source in dict.fromkeys(body.fontes):
        args += ["--fonte", str(source)]
    return queue.submit("gerar", args, key=key)


# --- Conteúdo ---

@router.get("/conteudo/{collection_id}/{notebook_id}/{generation_id}/{kind}", tags=["Materiais"])
def content(collection_id: UUID, notebook_id: UUID, generation_id: str, kind: GenerationKind):
    with session_scope() as session:
        collection = session.get(CollectionModel, collection_id)
        notebook = session.get(NotebookModel, notebook_id)
        if not collection or not notebook or notebook.collection_id != collection_id:
            raise HTTPException(404, "Conteúdo inativo.")

        generation = session.execute(
            select(GenerationModel).where(
                GenerationModel.id == UUID(generation_id),
                GenerationModel.notebook_id == notebook_id,
            )
        ).scalar_one_or_none()

        if not generation:
            raise HTTPException(404, "Geração não encontrada.")

        out = generation.outputs.get(kind.value)
        if not out:
            raise HTTPException(404, "Conteúdo indisponível.")

        expected = ".md" if kind == GenerationKind.REPORT else ".json"
        base = settings.materials_dir.resolve()
        path = (base / Path(out["file"])).resolve()

        if not path.is_relative_to(base) or path.suffix.lower() != expected or not path.is_file():
            raise HTTPException(404, "Arquivo gerado não encontrado.")

        return FileResponse(
            path,
            media_type="text/markdown" if kind == GenerationKind.REPORT else "application/json",
        )


# --- Gerenciamento ---

@router.post("/renomear", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def rename(body: RenameRequest, key: KeyHeader = None):
    args = ["renomear-" + body.tipo.value, "--collection-id", str(body.collection_id)]
    if body.notebook_id:
        args += ["--notebook-id", str(body.notebook_id)]
    args += ["--novo-nome", clean_title(body.novo_nome)]
    if body.item_id:
        args += ["--item-id", str(body.item_id)]
    return queue.submit("renomear", args, key=key)


@router.post("/mover", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def move(body: MoveRequest, key: KeyHeader = None):
    if body.collection_id == body.destino_collection_id:
        raise HTTPException(422, "Destino deve ser diferente da origem.")
    return queue.submit(
        "mover",
        [
            "mover-notebook",
            "--collection-id", str(body.collection_id),
            "--notebook-id", str(body.notebook_id),
            "--destino-collection-id", str(body.destino_collection_id),
        ],
        key=key,
    )


@router.post("/arquivar", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def archive(body: RenameRequest, key: KeyHeader = None):
    # Reuse RenameRequest structure for item identification
    args = ["arquivar", "--tipo", body.tipo.value, "--collection-id", str(body.collection_id)]
    if body.notebook_id:
        args += ["--notebook-id", str(body.notebook_id)]
    if body.item_id:
        args += ["--item-id", str(body.item_id)]
    return queue.submit("arquivar", args, key=key)


@router.post("/restaurar", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def restore(body: RenameRequest, key: KeyHeader = None):
    args = ["restaurar", "--tipo", body.tipo.value, "--collection-id", str(body.collection_id)]
    if body.notebook_id:
        args += ["--notebook-id", str(body.notebook_id)]
    if body.item_id:
        args += ["--item-id", str(body.item_id)]
    return queue.submit("restaurar", args, key=key)


@router.post("/exclusoes/previa", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def deletion_preview(body: RenameRequest, key: KeyHeader = None):
    args = ["excluir", "--tipo", body.tipo.value, "--collection-id", str(body.collection_id)]
    if body.notebook_id:
        args += ["--notebook-id", str(body.notebook_id)]
    if body.item_id:
        args += ["--item-id", str(body.item_id)]
    return queue.submit("exclusao_previa", args, key=key)


@router.post("/exclusoes/confirmar", status_code=202, tags=["Gerenciamento"], response_model=JobResponse)
def deletion_confirm(body: DeleteConfirmRequest, key: KeyHeader = None):
    args = ["excluir", "--tipo", body.tipo.value, "--collection-id", str(body.collection_id), "--confirmar", body.codigo_confirmacao]
    if body.notebook_id:
        args += ["--notebook-id", str(body.notebook_id)]
    if body.item_id:
        args += ["--item-id", str(body.item_id)]
    return queue.submit("exclusao_confirmada", args, key=key)


app.include_router(router)


# Import select for database queries
from sqlalchemy import select