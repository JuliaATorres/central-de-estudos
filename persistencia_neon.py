"""Persistência PostgreSQL da Central de Estudos, schema 001.

Não importa ou exporta segredos. Não executa NotebookLM ou Drive.
O catálogo e os arquivos de um checkpoint são gravados na mesma transação.
O armazenamento não constitui por si só uma fila distribuída.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

MAX_FILE = 16 * 1024 * 1024
_UUID = r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
_PATH = re.compile(rf"{_UUID}/{_UUID}/[0-9]{{8}}-[0-9]{{6}}-[0-9a-f]{{8}}/(manifest\.json|quiz\.json|flashcards\.json|resumo\.md)")
_HASH = re.compile(r"[0-9a-f]{64}")
STATUSES = {"queued", "running", "completed", "failed", "interrupted"}
_LOCK = 62533918651  # trava transacional exclusiva das escritas do adaptador


class StorageError(RuntimeError):
    pass


class Conflict(StorageError):
    pass


def digest(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def checked_path(path: str) -> str:
    if not isinstance(path, str) or not _PATH.fullmatch(path):
        raise StorageError("Caminho de material inválido.")
    return path


def checked_file(path: str, content: bytes) -> tuple[str, bytes, str]:
    checked_path(path)
    if not isinstance(content, bytes) or not 0 < len(content) <= MAX_FILE:
        raise StorageError("Material vazio ou acima de 16 MiB.")
    try:
        decoded = content.decode("utf-8-sig")
        if path.endswith(".json"):
            if not isinstance(json.loads(decoded), dict):
                raise ValueError()
        elif not decoded.strip():
            raise ValueError()
    except (UnicodeError, ValueError):
        raise StorageError("Arquivo gerado não é JSON/Markdown UTF-8 válido.") from None
    return path, content, digest(content)


def catalog_paths(catalog: dict) -> set[str]:
    """Inclui gerações históricas e inativas. Não reconstrói caminhos pelo título atual."""
    if not isinstance(catalog, dict) or catalog.get("schema_version") != 3 or not isinstance(catalog.get("collections"), list):
        raise StorageError("Use o catálogo integral schema 3, não a projeção da API.")
    paths = set()
    try:
        for collection in catalog["collections"]:
            for notebook in collection["notebooks"]:
                for generation in notebook.get("generations", []):
                    manifest = checked_path(generation["manifest"])
                    if not manifest.endswith("/manifest.json"):
                        raise StorageError("Manifesto inválido.")
                    paths.add(manifest)
                    for kind, output in generation.get("outputs", {}).items():
                        name = {"quiz": "quiz.json", "flashcards": "flashcards.json", "report": "resumo.md"}.get(kind)
                        if name is None:
                            raise StorageError("Tipo de material desconhecido.")
                        path = checked_path(output["file"])
                        if path != manifest.rsplit("/", 1)[0] + "/" + name:
                            raise StorageError("Material fora da pasta da geração.")
                        paths.add(path)
    except (KeyError, TypeError, AttributeError):
        raise StorageError("Estrutura interna do catálogo inválida.") from None
    return paths


def checked_job(job: dict) -> tuple:
    try:
        jid = str(UUID(job["id"]))
        operation, status, raw_date = job["operation"], job["status"], job["created_at"]
        created = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
        if job["id"] != jid or not isinstance(operation, str) or not 0 < len(operation) <= 100 or status not in STATUSES or created.tzinfo is None:
            raise ValueError()
        for key in ("key_hash", "fingerprint"):
            value = job.get(key)
            if value is not None and (not isinstance(value, str) or not _HASH.fullmatch(value)):
                raise ValueError()
    except (KeyError, TypeError, AttributeError, ValueError):
        raise StorageError("Registro de operação inválido.") from None
    return jid, operation, status, created


def read_snapshot(materials: Path, jobs_dir: Path | None = None) -> tuple[dict, dict[str, bytes], list[dict]]:
    """Lê o backup local em modo somente leitura. Pare o backend antes de chamar."""
    materials = materials.resolve(strict=True)
    cat = materials / "catalogo.json"
    if cat.is_symlink() or not cat.is_file():
        raise StorageError("Catálogo local não encontrado.")
    catalog = json.loads(cat.read_text(encoding="utf-8-sig"))
    files = {}
    for relative in sorted(catalog_paths(catalog)):
        path = materials / relative
        if path.is_symlink() or not path.resolve().is_relative_to(materials) or not path.is_file():
            raise StorageError("Material referenciado não encontrado no backup; importação interrompida.")
        if path.stat().st_size > MAX_FILE:
            raise StorageError("Material acima do limite da migração.")
        content = path.read_bytes()
        checked_file(relative, content)
        files[relative] = content
    jobs = []
    if jobs_dir is not None:
        if not jobs_dir.is_dir():
            raise StorageError("Pasta de operações não encontrada.")
        for path in sorted(jobs_dir.glob("*.json")):
            if path.is_symlink():
                raise StorageError("Link simbólico na pasta de operações.")
            job = json.loads(path.read_text(encoding="utf-8-sig"))
            jid, *_ = checked_job(job)
            if path.stem != jid:
                raise StorageError("Nome de arquivo do job não corresponde ao ID.")
            if job["status"] in {"queued", "running"}:
                raise StorageError("Há job ativo. Encerre e reconcilie a fila local antes da importação.")
            jobs.append(job)
    return catalog, files, jobs


class NeonStorage:
    def __init__(self, dsn: str | None = None):
        self._dsn = dsn or os.environ.get("DATABASE_URL")
        if not self._dsn:
            raise StorageError("Defina DATABASE_URL somente no ambiente privado do backend.")

    def _connect(self):
        # Import tardio: testes de validação / dry-run não dependem do driver.
        import psycopg
        from psycopg.conninfo import conninfo_to_dict
        info = conninfo_to_dict(self._dsn)
        mode = info.get("sslmode", "require")
        if mode not in {"require", "verify-ca", "verify-full"}:
            raise StorageError("Conexão PostgreSQL deve exigir TLS.")
        return psycopg.connect(self._dsn, connect_timeout=15, sslmode=mode)

    @staticmethod
    def _json(value):
        from psycopg.types.json import Jsonb
        return Jsonb(value)

    @staticmethod
    def _lock(conn):
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK,))

    @staticmethod
    def _verify_version(conn):
        found = conn.execute("SELECT version FROM central_estudos.schema_migrations ORDER BY version").fetchall()
        if (1,) not in found:
            raise StorageError("Migração 001 não encontrada; não inicialize automaticamente.")

    def catalog(self) -> tuple[int, dict] | None:
        with self._connect() as conn:
            self._verify_version(conn)
            row = conn.execute("SELECT revision, catalog FROM central_estudos.catalog_state WHERE singleton").fetchone()
            return (int(row[0]), row[1]) if row else None

    def file(self, path: str) -> bytes | None:
        checked_path(path)
        with self._connect() as conn:
            row = conn.execute("SELECT content, sha256 FROM central_estudos.generated_files WHERE path = %s", (path,)).fetchone()
            if row is None:
                return None
            content = bytes(row[0])
            if digest(content) != row[1]:
                raise StorageError("Falha de integridade do material.")
            return content

    @staticmethod
    def _write_files(conn, rows):
        for row in rows:
            path, _, sha = row
            if not path.endswith('/manifest.json'):
                prior = conn.execute("SELECT sha256 FROM central_estudos.generated_files WHERE path=%s", (path,)).fetchone()
                if prior and prior[0] != sha:
                    raise Conflict("Um material já exportado teria seus bytes alterados. Preserve o histórico.")
            conn.execute("""INSERT INTO central_estudos.generated_files(path,content,sha256)
                VALUES (%s,%s,%s) ON CONFLICT(path) DO UPDATE
                SET content=EXCLUDED.content,sha256=EXCLUDED.sha256,updated_at=now()
                WHERE central_estudos.generated_files.sha256 <> EXCLUDED.sha256""", row)

    def checkpoint(self, revision: int, catalog: dict, files: dict[str, bytes], *, fence=None) -> int:
        """Persiste um checkpoint antes de prosseguir com novas escritas externas.

        `files` contém apenas novos/alterados. Nenhum arquivo antigo é removido.
        Conflito ou erro deve parar o motor, nunca cair em persistência local.
        """
        required = catalog_paths(catalog)
        if not files.keys() <= required:
            raise StorageError("Checkpoint tem materiais sem vínculo no catálogo.")
        rows = [checked_file(p, content) for p, content in files.items()]
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            if fence is not None:
                fence(conn)
            current = conn.execute("SELECT revision FROM central_estudos.catalog_state WHERE singleton FOR UPDATE").fetchone()
            if not current or current[0] != revision:
                raise Conflict("Catálogo mudou ou não foi inicializado. Não repita uma mutação sem reconciliar.")
            self._write_files(conn, rows)
            if required:
                count = conn.execute("SELECT count(*) FROM central_estudos.generated_files WHERE path = ANY(%s::text[])", (sorted(required),)).fetchone()[0]
                if count != len(required):
                    raise StorageError("Catálogo referenciaria material ausente. Checkpoint revertido.")
            next_revision = conn.execute("UPDATE central_estudos.catalog_state SET catalog=%s,revision=revision+1,updated_at=now() WHERE singleton RETURNING revision", (self._json(catalog),)).fetchone()[0]
            return int(next_revision)

    def import_snapshot(self, catalog: dict, files: dict[str, bytes], jobs: list[dict]) -> dict:
        """Inicialização única atômica, recusa qualquer banco com dados existentes."""
        required = catalog_paths(catalog)
        if required != files.keys():
            raise StorageError("Backup não contém exatamente os materiais referenciados.")
        rows = [checked_file(p, content) for p, content in files.items()]
        for job in jobs:
            checked_job(job)
            if job["status"] in {"queued", "running"}:
                raise StorageError("Não importe jobs em andamento.")
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            # Bloqueia também escritores que não adotam a trava advisory.
            conn.execute("LOCK TABLE central_estudos.catalog_state, central_estudos.generated_files, central_estudos.jobs IN SHARE ROW EXCLUSIVE MODE")
            for table in ("catalog_state", "generated_files", "jobs"):
                if conn.execute(f"SELECT EXISTS(SELECT 1 FROM central_estudos.{table})").fetchone()[0]:
                    raise Conflict("Banco já inicializado ou possui dados. Nada foi sobrescrito.")
            self._write_files(conn, rows)
            conn.execute("INSERT INTO central_estudos.catalog_state (revision,catalog) VALUES (1,%s)", (self._json(catalog),))
            for job in jobs:
                self._insert_job(conn, job)
        return {"revision": 1, "files": len(files), "jobs": len(jobs)}

    def _insert_job(self, conn, job):
        conn.execute("INSERT INTO central_estudos.jobs(id,operation,status,created_at,payload) VALUES (%s,%s,%s,%s,%s)", (*checked_job(job), self._json(job)))

    def add_job(self, job: dict):
        with self._connect() as conn:
            self._lock(conn)
            self._insert_job(conn, job)

    def update_job(self, before: dict, after: dict):
        """CAS do payload completo, inclusive reconhecimento de interrupções."""
        old_id, old_op, old_status, old_date = checked_job(before)
        jid, op, status, created = checked_job(after)
        if (jid, op, created) != (old_id, old_op, old_date) or any(before.get(k) != after.get(k) for k in ("key_hash", "fingerprint")):
            raise StorageError("Identidade imutável do job alterada.")
        transitions = {"queued": {"running", "interrupted"}, "running": {"completed", "failed", "interrupted"}, "interrupted": {"interrupted"}, "completed": set(), "failed": set()}
        if status not in transitions[old_status]:
            raise StorageError("Transição de estado do job inválida.")
        with self._connect() as conn:
            self._lock(conn)
            result = conn.execute("UPDATE central_estudos.jobs SET payload=%s,status=%s,updated_at=now() WHERE id=%s AND payload=%s RETURNING id", (self._json(after), status, jid, self._json(before))).fetchone()
            if not result:
                raise Conflict("Job mudou; não sobrescreva dados nem repita a operação.")

    def jobs(self, limit: int = 100) -> list[dict]:
        if type(limit) is not int or not 1 <= limit <= 1000:
            raise StorageError("Limite de listagem inválido.")
        with self._connect() as conn:
            return [r[0] for r in conn.execute("SELECT payload FROM central_estudos.jobs ORDER BY created_at DESC,id DESC LIMIT %s", (limit,)).fetchall()]


class EngineCheckpoint:
    """Ponte para os hooks load_catalog/store do motor v0.5C.

    A pasta de trabalho deve ser temporária, vazia e exclusiva do job.
    Nunca lê o catálogo local no modo Neon, nem rebaixa para disco após falha.
    """
    def __init__(self, storage: NeonStorage):
        self.storage = storage
        self.revision = None
        self.root = None
        self.hashes: dict[str, str] = {}
        self.faulted = False

    def load(self, root: Path) -> dict:
        if self.root is not None:
            raise StorageError("Checkpoint já inicializado.")
        root = root.resolve()
        root.mkdir(parents=True, exist_ok=True)
        if any(root.iterdir()):
            raise StorageError("A pasta de trabalho do job deve estar vazia.")
        state = self.storage.catalog()
        if state is None:
            raise StorageError("Banco não inicializado. Importe um backup ou inicialize conscientemente um catálogo vazio.")
        self.revision, catalog = state
        catalog_paths(catalog)
        self.root = root
        return catalog

    def store(self, root: Path, catalog: dict):
        if self.faulted or self.root != root.resolve() or self.revision is None:
            raise StorageError("Checkpoint indisponível. Pare a operação e reconcilie.")
        try:
            files = {}
            hashes = {}
            for relative in catalog_paths(catalog):
                path = self.root / relative
                if path.exists():
                    if path.is_symlink() or not path.resolve().is_relative_to(self.root) or not path.is_file() or path.stat().st_size > MAX_FILE:
                        raise StorageError("Material local inválido.")
                    content = path.read_bytes()
                    _, _, sha = checked_file(relative, content)
                    if self.hashes.get(relative) != sha:
                        files[relative] = content
                        hashes[relative] = sha
            self.revision = self.storage.checkpoint(self.revision, catalog, files)
            self.hashes.update(hashes)
        except Exception:
            # Inclusive uma resposta ambígua de commit: não se pode repetir a escrita
            # com o estado local antigo ou começar outra mutação remota.
            self.faulted = True
            raise

