"""Core engine for Central de Estudos - business logic layer."""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import select

from .client import (
    api,
    ensure_collection,
    ensure_membership,
    ensure_notebook,
    list_collections,
    list_notebooks,
    list_sources,
    refresh_sources,
    validate_cards,
    validate_quiz,
    wait_source,
    generate_content,
    wait_artifact,
    download_artifact,
    list_artifacts,
    rename_collection,
    rename_notebook,
    rename_source,
    rename_artifact,
    move_notebook,
    remove_notebook_from_collection,
    archive_collection,
    restore_collection,
    archive_notebook,
    restore_notebook,
    delete_preview,
    delete_confirm,
    unique,
    UUID_REGEX,
)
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
    migrate_from_json_catalog,
)
from .drive import (
    authenticate,
    ensure_folder,
    ensure_pdf,
    drive_item,
    verify_pdf_integrity,
    rename_drive_item,
    move_drive_folder,
    create_drive_folder,
    find_folder,
    qstr,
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
    DocumentStatus,
    GenerationKind,
    ItemKind,
    JobStatus,
    SourceStatus,
)


# --- Helpers ---

def atomic_json_write(path: Path, data: dict) -> None:
    """Write JSON atomically."""
    tmp = path.with_name(path.name + ".tmp-" + uuid4().hex)
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def clean_title(value: str) -> str:
    """Validate and clean title."""
    value = value.strip()
    if not value or len(value) > 180 or any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise ValueError("Nome inválido: informe de 1 a 180 caracteres sem caracteres de controle.")
    return value


def pdf_title(value: str) -> str:
    """Validate and clean PDF filename."""
    value = clean_title(value)
    if not value.lower().endswith(".pdf"):
        value += ".pdf"
    if any(c in value for c in '<>:"/\\|?*') or value.rstrip(" .") != value or value[:-4].rstrip(" .") != value[:-4] or not value[:-4]:
        raise ValueError("O nome do PDF deve ser um nome de arquivo simples, sem caracteres reservados.")
    if re.fullmatch(r"(?i)(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?", value[:-4]):
        raise ValueError("Nome reservado do Windows.")
    return value


def full_id(value: str) -> UUID:
    """Validate full UUID."""
    if not re.fullmatch(UUID_REGEX, value):
        raise ValueError("Use o UUID completo do item, não um prefixo ou nome.")
    return UUID(value)


# --- Catalog sync ---

def sync_catalog_from_db() -> dict:
    """Build catalog projection from database."""
    with session_scope() as session:
        collections = session.execute(
            select(CollectionModel).where(
                CollectionModel.deleted == False, CollectionModel.archived == False
            )
        ).scalars().all()

        result = {"schema_version": 3, "collections": [], "operation_pending": False}

        for c in collections:
            notebooks = []
            for n in c.notebooks:
                if n.archived or n.deleted:
                    continue

                sources = []
                for s in n.sources:
                    if s.deleted or s.archived or not s.available:
                        continue
                    sources.append(
                        Source(
                            id=s.id,
                            title=s.title,
                            status=SourceStatus(s.status),
                            available=s.available,
                            sha256=s.sha256,
                            deleted=s.deleted,
                            archived=s.archived,
                            original_filename=s.original_filename,
                            drive_file_id=s.drive_file_id,
                            drive_folder_id=s.drive_folder_id,
                            drive_web_view_link=s.drive_web_view_link,
                        )
                    )

                documents = {}
                active_source_ids = {s.id for s in sources}
                for d in n.documents:
                    if d.status == DocumentStatus.COMPLETE and d.notebooklm_source_id in active_source_ids:
                        documents[d.sha256] = Document(
                            sha256=d.sha256,
                            filename=d.filename,
                            bytes=d.bytes,
                            status=d.status,
                            original_filename=d.original_filename,
                            drive=d.drive,
                            notebooklm_source_id=d.notebooklm_source_id,
                            drive_upload_pending=d.drive_upload_pending,
                            verified_at=d.verified_at,
                            verified_by=d.verified_by,
                        )

                generations = []
                for g in n.generations:
                    outputs = {}
                    for kind_str, out_data in g.outputs.items():
                        kind = GenerationKind(kind_str)
                        if out_data.get("artifact_id") in active_source_ids:
                            outputs[kind] = GenerationOutput(**out_data)
                    if outputs:
                        generations.append(
                            Generation(
                                id=g.id,
                                collection_id=g.collection_id,
                                collection_name=g.collection_name,
                                notebook_id=g.notebook_id,
                                notebook_title=g.notebook_title,
                                source_ids=g.source_ids,
                                requested=[GenerationKind(k) for k in g.requested],
                                language=g.language,
                                status=g.status,
                                scientific_validation=g.scientific_validation,
                                outputs=outputs,
                                tasks=g.tasks,
                                manifest=g.manifest,
                                created_at=g.created_at,
                            )
                        )

                notebooks.append(
                    Notebook(
                        id=n.id,
                        title=n.title,
                        archived=n.archived,
                        deleted=n.deleted,
                        drive_folder_id=n.drive_folder_id,
                        sources=sources,
                        generations=generations,
                        documents=documents,
                        artifact_titles=n.artifact_titles,
                        artifact_states=n.artifact_states,
                        pending_uploads=n.pending_uploads,
                        created_at=n.created_at,
                    )
                )

            result["collections"].append(
                Collection(
                    id=c.id,
                    name=c.name,
                    archived=c.archived,
                    deleted=c.deleted,
                    drive_folder_id=c.drive_folder_id,
                    notebooks=notebooks,
                    created_at=c.created_at,
                )
            )

        # Check for pending admin operation
        pending = session.execute(
            select(AdminOperationModel).where(AdminOperationModel.status != AdminOperationStatus.COMPLETE)
        ).scalar_one_or_none()
        result["operation_pending"] = pending is not None

        return result


def load_or_migrate_catalog() -> dict:
    """Load catalog from database, migrating from JSON if needed."""
    with session_scope() as session:
        # Check if database has any collections
        count = session.execute(select(CollectionModel)).scalars().first()
        if count is None:
            # Empty database, try to migrate from JSON
            json_path = settings.catalog_path
            if json_path.exists():
                print("Migrando catálogo do JSON para banco de dados...")
                counts = migrate_from_json_catalog(json_path)
                print(f"Migração concluída: {counts}")
            else:
                print("Nenhum catálogo encontrado. Iniciando vazio.")
        else:
            # Database has data, check if JSON is out of sync
            json_path = settings.catalog_path
            if json_path.exists():
                try:
                    import json
                    with open(json_path, 'r', encoding='utf-8-sig') as f:
                        json_data = json.load(f)
                    # Check if JSON has data that's not in DB (e.g., admin_history)
                    if json_data.get('admin_history') and not session.execute(
                        select(AdminOperationModel).where(AdminOperationModel.status == AdminOperationStatus.COMPLETE)
                    ).scalars().first():
                        print("Catálogo JSON tem dados não sincronizados. Sincronizando do JSON...")
                        # The migration will add missing data
                        migrate_from_json_catalog(json_path)
                except Exception as e:
                    print(f"Aviso: não foi possível verificar sincronismo do JSON: {e}")
    return sync_catalog_from_db()


def sync_db_to_json() -> None:
    """Sync database state to legacy JSON catalog file for backward compatibility."""
    data = sync_catalog_from_db()
    # Convert to JSON-serializable format
    json_data = {
        "schema_version": data["schema_version"],
        "collections": [],
        "operation_pending": data["operation_pending"],
    }
    for c in data["collections"]:
        c_dict = {
            "id": str(c.id),
            "name": c.name,
            "archived": c.archived,
            "deleted": c.deleted,
            "drive_folder_id": c.drive_folder_id,
            "notebooks": [],
        }
        for n in c.notebooks:
            n_dict = {
                "id": str(n.id),
                "title": n.title,
                "archived": n.archived,
                "deleted": n.deleted,
                "drive_folder_id": n.drive_folder_id,
                "sources": [],
                "generations": [],
                "documents": {},
                "artifact_titles": n.artifact_titles,
                "artifact_states": n.artifact_states,
                "pending_uploads": n.pending_uploads,
            }
            for s in n.sources:
                n_dict["sources"].append({
                    "id": s.id,
                    "title": s.title,
                    "status": s.status.value if hasattr(s.status, 'value') else s.status,
                    "available": s.available,
                    "sha256": s.sha256,
                    "deleted": s.deleted,
                    "archived": s.archived,
                    "original_filename": s.original_filename,
                    "drive_file_id": s.drive_file_id,
                    "drive_folder_id": s.drive_folder_id,
                    "drive_web_view_link": s.drive_web_view_link,
                })
            for g in n.generations:
                outputs = {}
                for kind, out in g.outputs.items():
                    kind_str = kind.value if hasattr(kind, 'value') else kind
                    outputs[kind_str] = {
                        "file": out.file,
                        "artifact_id": out.artifact_id,
                        "display_title": out.display_title,
                        "questions": out.questions,
                        "cards": out.cards,
                        "words": out.words,
                    }
                n_dict["generations"].append({
                    "id": str(g.id),
                    "collection_id": str(g.collection_id),
                    "collection_name": g.collection_name,
                    "notebook_id": str(g.notebook_id),
                    "notebook_title": g.notebook_title,
                    "source_ids": g.source_ids,
                    "requested": [k.value if hasattr(k, 'value') else k for k in g.requested],
                    "language": g.language,
                    "status": g.status,
                    "scientific_validation": g.scientific_validation,
                    "outputs": outputs,
                    "tasks": g.tasks,
                    "manifest": g.manifest,
                    "created_at": g.created_at.isoformat() if hasattr(g.created_at, 'isoformat') else str(g.created_at),
                })
            for sha, d in n.documents.items():
                n_dict["documents"][sha] = {
                    "sha256": d.sha256,
                    "filename": d.filename,
                    "bytes": d.bytes,
                    "status": d.status.value if hasattr(d.status, 'value') else d.status,
                    "original_filename": d.original_filename,
                    "drive": d.drive,
                    "notebooklm_source_id": d.notebooklm_source_id,
                    "drive_upload_pending": d.drive_upload_pending,
                    "verified_at": d.verified_at.isoformat() if d.verified_at and hasattr(d.verified_at, 'isoformat') else (str(d.verified_at) if d.verified_at else None),
                    "verified_by": d.verified_by,
                }
            c_dict["notebooks"].append(n_dict)
        json_data["collections"].append(c_dict)

    # Backup existing catalog before overwriting
    json_path = settings.catalog_path
    if json_path.exists():
        import shutil
        from datetime import datetime
        backup_path = json_path.parent / f"catalogo.backup.{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
        shutil.copy2(json_path, backup_path)
        print(f"Backup do catálogo criado: {backup_path}")

    # Admin operations
    with session_scope() as session:
        from .database import AdminOperationModel, AdminOperationStatus
        from sqlalchemy import select
        pending = session.execute(
            select(AdminOperationModel).where(AdminOperationModel.status != AdminOperationStatus.COMPLETE)
        ).scalar_one_or_none()
        if pending:
            json_data["pending_admin_operation"] = {
                "id": str(pending.id),
                "kind": pending.kind.value if hasattr(pending.kind, 'value') else pending.kind,
                "collection_id": str(pending.collection_id),
                "notebook_id": str(pending.notebook_id) if pending.notebook_id else None,
                "item_id": pending.item_id,
                "old_title": pending.old_title,
                "new_title": pending.new_title,
                "nlm_status": pending.nlm_status,
                "drive": pending.drive,
                "drive_skipped_reason": pending.drive_skipped_reason,
                "document_sha256": pending.document_sha256,
                "document_bytes": pending.document_bytes,
                "status": pending.status.value if hasattr(pending.status, 'value') else pending.status,
                "destination_collection_id": str(pending.destination_collection_id) if pending.destination_collection_id else None,
                "origin_name": pending.origin_name,
                "destination_name": pending.destination_name,
                "notebook_title": pending.notebook_title,
                "nlm_destination_status": pending.nlm_destination_status,
                "nlm_origin_status": pending.nlm_origin_status,
                "confirmation_token": pending.confirmation_token,
                "created_at": pending.created_at.isoformat() if hasattr(pending.created_at, 'isoformat') else str(pending.created_at),
            }
        history = session.execute(
            select(AdminOperationModel).where(AdminOperationModel.status == AdminOperationStatus.COMPLETE)
            .order_by(AdminOperationModel.completed_at.desc())
        ).scalars().all()
        json_data["admin_history"] = []
        for h in history:
            json_data["admin_history"].append({
                "id": str(h.id),
                "kind": h.kind.value if hasattr(h.kind, 'value') else h.kind,
                "collection_id": str(h.collection_id),
                "notebook_id": str(h.notebook_id) if h.notebook_id else None,
                "item_id": h.item_id,
                "old_title": h.old_title,
                "new_title": h.new_title,
                "nlm_status": h.nlm_status,
                "drive": h.drive,
                "drive_skipped_reason": h.drive_skipped_reason,
                "document_sha256": h.document_sha256,
                "document_bytes": h.document_bytes,
                "status": h.status.value if hasattr(h.status, 'value') else h.status,
                "destination_collection_id": str(h.destination_collection_id) if h.destination_collection_id else None,
                "origin_name": h.origin_name,
                "destination_name": h.destination_name,
                "notebook_title": h.notebook_title,
                "nlm_destination_status": h.nlm_destination_status,
                "nlm_origin_status": h.nlm_origin_status,
                "confirmation_token": h.confirmation_token,
                "created_at": h.created_at.isoformat() if hasattr(h.created_at, 'isoformat') else str(h.created_at),
                "completed_at": h.completed_at.isoformat() if h.completed_at and hasattr(h.completed_at, 'isoformat') else (str(h.completed_at) if h.completed_at else None),
            })

    json_path = settings.catalog_path
    json_path.parent.mkdir(parents=True, exist_ok=True)
    with json_path.open("w", encoding="utf-8") as f:
        json.dump(json_data, f, ensure_ascii=False, indent=2)


# --- Upload ---

def upload_pdf(
    collection_id: UUID,
    notebook_id: UUID,
    pdf_path: Path,
    custom_title: Optional[str] = None,
    allow_same_name: bool = False,
) -> dict:
    """Upload PDF to both Drive and NotebookLM."""
    pdf_path = pdf_path.expanduser().resolve(strict=True)
    if not pdf_path.is_file() or pdf_path.suffix.lower() != ".pdf":
        raise ValueError("Informe um PDF existente.")

    with tempfile.TemporaryDirectory(prefix="central-estudos-upload-") as temporary:
        snapshot_name = pdf_title(custom_title) if custom_title else pdf_path.name
        snapshot = Path(temporary) / snapshot_name
        shutil.copyfile(pdf_path, snapshot)

        with snapshot.open("rb") as stream:
            if b"%PDF-" not in stream.read(1024):
                raise ValueError("O arquivo não contém o cabeçalho PDF esperado.")

        digest = sha256_digest(snapshot)

        with session_scope() as session:
            collection = session.get(CollectionModel, collection_id)
            notebook = session.get(NotebookModel, notebook_id)
            if not collection or not notebook:
                raise RuntimeError("Disciplina ou notebook não encontrado.")
            if collection.id != notebook.collection_id:
                raise RuntimeError("Notebook não pertence à disciplina informada.")

            # Check for deleted document
            existing_doc = session.get(DocumentModel, digest)
            if existing_doc and existing_doc.status == DocumentStatus.DELETED:
                raise RuntimeError(
                    "Este PDF foi excluído. Reimportação precisa de ação explícita."
                )

            # Preflight checks
            refresh_notebook_sources(session, notebook)
            session.commit()

            active_sources = [s for s in notebook.sources if s.available and not s.deleted]
            if any(s.sha256 == digest and s.archived and not s.deleted for s in notebook.sources):
                raise RuntimeError("PDF arquivado. Restaure seu registro antes de reutilizá-lo.")

            known = [s for s in active_sources if s.sha256 == digest]
            if len(known) > 1:
                raise RuntimeError("Mais de uma fonte tem o mesmo hash; resolva a duplicação.")

            if known:
                print("PDF já conhecido; reutilizando fonte sem novo upload.", flush=True)
                source_id = known[0].id
            else:
                ambiguous = [
                    s for s in active_sources if s.title == snapshot.name and not s.sha256
                ]
                if ambiguous and not allow_same_name:
                    raise RuntimeError(
                        "Fonte antiga com mesmo nome e hash desconhecido. "
                        "Use --permitir-homonimo apenas se desejar novo upload."
                    )

                pending = notebook.pending_uploads or {}
                if digest in pending:
                    raise RuntimeError(
                        "Upload anterior não reconciliado para esse hash. "
                        "Inspecione fontes e catálogo antes de novo envio."
                    )

                pending[digest] = {"title": snapshot.name, "status": "started"}
                notebook.pending_uploads = pending
                session.commit()

                response = api(
                    "source", "add", str(snapshot), "--notebook", str(notebook_id), "--type", "file",
                    "--request-timeout", "120"
                )
                source_id = response["source"]["id"]

                row = unique(notebook.sources, "id", source_id)
                if row is None:
                    source = SourceModel(
                        id=source_id,
                        notebook_id=notebook.id,
                        title=snapshot.name,
                        sha256=digest,
                        status=SourceStatus.PROCESSING,
                        available=True,
                    )
                    session.add(source)
                else:
                    row.title = snapshot.name
                    row.sha256 = digest
                    row.status = SourceStatus.PROCESSING
                    row.available = True

                del pending[digest]
                notebook.pending_uploads = pending
                session.commit()

            wait_source(source_id, notebook_id, timeout=300)
            refresh_notebook_sources(session, notebook)
            session.commit()

            row = unique(notebook.sources, "id", source_id)
            if not row or not row.available or row.status != SourceStatus.READY:
                raise RuntimeError("Fonte não confirmada como ready. Consulte a listagem.")

            # Drive backup
            credentials = settings.drive_credentials_path
            drive_service = authenticate(credentials)
            doc = backup_drive(session, drive_service, collection, notebook, snapshot, digest, credentials)

            # Link source to Drive
            row.drive_file_id = doc.drive["id"]
            row.drive_folder_id = doc.drive["folder_id"]
            row.drive_web_view_link = doc.drive.get("web_view_link")
            row.original_filename = doc.original_filename
            session.commit()

            print(
                json.dumps(
                    {
                        "status": doc.status,
                        "drive_file_id": doc.drive["id"],
                        "notebooklm_source_id": row.id,
                        "sha256": digest,
                        "drive_link": doc.drive.get("web_view_link"),
                        "geracao_solicitada": False,
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                flush=True,
            )

            return {
                "status": doc.status,
                "drive_file_id": doc.drive["id"],
                "notebooklm_source_id": row.id,
                "sha256": digest,
                "drive_link": doc.drive.get("web_view_link"),
            }


def sha256_digest(path: Path) -> str:
    """Calculate SHA-256 hash of file."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def refresh_notebook_sources(session, notebook: NotebookModel) -> list:
    """Refresh sources from NotebookLM and sync to database."""
    rows = api("source", "list", "--notebook", str(notebook.id))["sources"]
    for s in notebook.sources:
        s.available = False

    for s in rows:
        row = unique(notebook.sources, "id", s["id"])
        if row is None:
            source = SourceModel(
                id=s["id"],
                notebook_id=notebook.id,
                title=s.get("title") or s.get("name", ""),
                status=SourceStatus(s.get("status", "unknown")),
                available=True,
            )
            session.add(source)
        else:
            row.title = s.get("title") or s.get("name", "")
            row.status = SourceStatus(s.get("status", "unknown"))
            row.available = True
    return rows


def backup_drive(
    session,
    drive_service,
    collection: CollectionModel,
    notebook: NotebookModel,
    pdf_path: Path,
    digest: str,
    credentials: Path,
) -> Document:
    """Backup PDF to Google Drive with durable record."""
    doc_data = notebook.documents.get(digest)
    if not doc_data:
        doc_data = {
            "sha256": digest,
            "filename": pdf_path.name,
            "bytes": pdf_path.stat().st_size,
            "status": DocumentStatus.STARTED,
            "drive": None,
            "notebooklm_source_id": None,
        }
        # Store in notebook's document dict for reference
        notebook.documents[digest] = doc_data

    doc_data.setdefault("original_filename", pdf_path.name)
    session.commit()

    registered = doc_data.get("drive")
    lookup_fields = "id,name,mimeType,parents,trashed,sha256Checksum,size"

    if registered:
        try:
            metadata = drive_service.files().get(fileId=registered["id"], fields=lookup_fields).execute(num_retries=2)
        except Exception as exc:
            raise RuntimeError(
                "O arquivo Drive registrado não pôde ser consultado. "
                "Verifique a conta, permissões e lixeira; não será recriado automaticamente."
            ) from exc
        folder_id = registered["folder_id"]
        if folder_id not in metadata.get("parents", []):
            raise RuntimeError(
                "O PDF registrado foi movido para outra pasta no Drive; "
                "verifique a organização antes de continuar."
            )
        print("PDF vinculado ao catálogo do Drive; reutilizando ID confirmado.", flush=True)
    else:
        folder_id = notebook.drive_folder_id
        if folder_id:
            try:
                folder = drive_service.files().get(fileId=folder_id, fields="id,mimeType,trashed").execute(num_retries=2)
            except Exception as exc:
                raise RuntimeError("Pasta Drive registrada não pôde ser consultada; confirme a conta de estudos.") from exc
            if folder.get("trashed") or folder.get("mimeType") != "application/vnd.google-apps.folder":
                raise RuntimeError("Pasta Drive registrada não está disponível.")
        else:
            hub = ensure_folder(drive_service, "Central de Estudos")
            subject = ensure_folder(drive_service, collection.name, hub)
            folder_id = ensure_folder(drive_service, notebook.title, subject)
            notebook.drive_folder_id = folder_id
            collection.drive_folder_id = subject
            session.commit()

        if doc_data.get("drive_upload_pending"):
            query = (
                f"trashed = false and mimeType = 'application/pdf' and {qstr(folder_id)} in parents and "
                f"appProperties has {{ key='sha256' and value={qstr(digest)} }}"
            )
            from .drive import search
            candidates = search(drive_service, query)
            if len(candidates) != 1:
                raise RuntimeError(
                    "Envio Drive anterior não reconciliado. "
                    "Nenhuma nova escrita será tentada; inspecione a pasta e o catálogo."
                )
            metadata = candidates[0]
            print("Upload Drive anterior reconciliado pela busca do hash.", flush=True)
        else:
            doc_data["drive_upload_pending"] = True
            session.commit()
            metadata = ensure_pdf(drive_service, pdf_path, folder_id, digest)

    verification = verify_pdf_integrity(drive_service, metadata, digest, doc_data["bytes"])
    doc_data["drive"] = {
        "id": metadata["id"],
        "folder_id": folder_id,
        "web_view_link": metadata.get("webViewLink") or registered.get("web_view_link"),
        "sha256": digest,
        "name": metadata.get("name") or registered.get("name") or doc_data["filename"],
        "verified_by": verification,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }
    doc_data.pop("drive_upload_pending", None)
    doc_data["status"] = DocumentStatus.DRIVE_READY
    session.commit()

    print(f"Drive pronto: {doc_data['drive']['id']} (integridade verificada).", flush=True)
    return Document(**doc_data)


# --- Generation ---

def generate_materials(
    collection_id: UUID,
    notebook_id: UUID,
    kinds: list[GenerationKind],
    source_ids: list[str],
) -> dict:
    """Generate study materials from sources."""
    with session_scope() as session:
        collection = session.get(CollectionModel, collection_id)
        notebook = session.get(NotebookModel, notebook_id)
        if not collection or not notebook:
            raise RuntimeError("Disciplina ou notebook não encontrado.")
        if collection.id != notebook.collection_id:
            raise RuntimeError("Notebook não pertence à disciplina informada.")

        refresh_notebook_sources(session, notebook)
        session.commit()

        ready_sources = {
            s.id: s for s in notebook.sources
            if s.available and s.status == SourceStatus.READY and not s.archived and not s.deleted
        }
        ids = list(dict.fromkeys(source_ids)) if source_ids else list(ready_sources.keys())
        if not ids or any(sid not in ready_sources for sid in ids):
            raise ValueError("Selecione fontes existentes e ready; nenhuma geração foi iniciada.")

        gid = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S") + "-" + uuid4().hex[:8]
        out_dir = settings.materials_dir / str(collection_id) / str(notebook_id) / gid
        out_dir.mkdir(parents=True)

        generation = GenerationModel(
            id=UUID(gid),
            notebook_id=notebook.id,
            collection_id=collection.id,
            collection_name=collection.name,
            notebook_title=notebook.title,
            source_ids=ids,
            requested=kinds,
            language="pt_BR",
            status="in_progress",
            scientific_validation="pending",
            outputs={},
            tasks={},
            manifest=str(out_dir / "manifest.json").replace(str(settings.materials_dir) + "/", ""),
        )
        session.add(generation)
        session.commit()

        manifest = {
            "schema_version": 3,
            "generation_id": gid,
            "collection_id": str(collection.id),
            "collection_name": collection.name,
            "notebook_id": str(notebook.id),
            "notebook_title": notebook.title,
            "source_ids": ids,
            "language": "pt_BR",
            "requested": [k.value for k in kinds],
            "outputs": {},
            "tasks": {},
            "status": "in_progress",
            "scientific_validation": "pending",
        }

        def persist():
            atomic_json_write(out_dir / "manifest.json", manifest)
            session.commit()

        persist()

        specs = {
            GenerationKind.QUIZ: (
                ["Use exclusivamente as fontes selecionadas. Priorize conceitos importantes e explique as alternativas.",
                 "--difficulty", "medium", "--quantity", "more",
                 "--question-types", "multiple-choice", "--text-only"],
                "quiz.json",
                ["--format", "json"],
                validate_quiz,
            ),
            GenerationKind.FLASHCARDS: (
                ["Priorize conceitos fundamentais, perguntas objetivas e respostas concisas, usando as fontes selecionadas.",
                 "--quantity", "more", "--difficulty", "medium", "--text-only"],
                "flashcards.json",
                [],
                validate_cards,
            ),
            GenerationKind.REPORT: (
                ["--format", "study-guide",
                 "--append", "Organize em tópicos didáticos e use exclusivamente as fontes selecionadas."],
                "resumo.md",
                [],
                lambda p: len(p.read_text(encoding="utf-8-sig").split()),
            ),
        }

        try:
            for kind in kinds:
                options, filename, download_options, validator = specs[kind]
                print(f"Gerando {kind.value}...", flush=True)

                manifest["tasks"][kind.value] = {"status": "submitting"}
                persist()

                generated = generate_content(kind.value, notebook.id, ids, options)
                aid = generated.get("task_id")
                if not isinstance(aid, str) or not aid:
                    raise RuntimeError("Geração sem task_id; confira artefatos antes de repetir.")

                manifest["tasks"][kind.value] = {"artifact_id": aid, "status": generated.get("status")}
                persist()

                if generated.get("notebook_id", notebook.id) != notebook.id:
                    raise RuntimeError("Notebook retornado diferente do solicitado.")

                finished = wait_artifact(aid, notebook.id, timeout=600)
                manifest["tasks"][kind.value]["status"] = finished.get("status")
                persist()

                if finished.get("status") != "completed":
                    raise RuntimeError(f"Geração {kind.value} não concluída; consulte manifest.")

                target = out_dir / filename
                download_artifact(kind.value, target, notebook.id, aid, download_options)

                counts = {"artifact_id": aid}
                if kind == GenerationKind.QUIZ:
                    counts["questions"] = validator(target)
                elif kind == GenerationKind.FLASHCARDS:
                    counts["cards"] = validator(target)
                else:
                    counts["words"] = validator(target)
                    if counts["words"] == 0:
                        raise ValueError("Resumo vazio.")

                manifest["outputs"][kind.value] = {"file": filename, **counts}
                generation.outputs[kind.value] = {
                    **manifest["outputs"][kind.value],
                    "file": str(target.relative_to(settings.materials_dir)),
                }
                persist()

            manifest["status"] = generation.status = "completed"
            persist()
            print(f"Concluído: {out_dir}. Validação científica pendente.", flush=True)
            return {"generation_id": gid, "outputs": manifest["outputs"]}

        except Exception as exc:
            manifest["status"] = generation.status = "failed_or_interrupted"
            manifest["error_type"] = type(exc).__name__
            persist()
            raise


# --- Admin Operations ---

def get_drive_service():
    """Get authenticated Drive service."""
    return authenticate(settings.drive_credentials_path)


def plan_rename(
    collection_id: UUID,
    notebook_id: Optional[UUID],
    kind: ItemKind,
    item_id: str,
    new_title: str,
) -> AdminOperation:
    """Plan a rename operation."""
    with session_scope() as session:
        collection = session.get(CollectionModel, collection_id)
        if not collection:
            raise RuntimeError("Disciplina não registrada no catálogo.")
        if collection.archived or collection.deleted:
            raise RuntimeError("Restaure a disciplina arquivada/excluída antes de renomear.")

        notebook = None
        if notebook_id:
            notebook = session.get(NotebookModel, notebook_id)
            if not notebook:
                raise RuntimeError("Notebook não registrado nesse catálogo.")
            if notebook.archived or notebook.deleted:
                raise RuntimeError("Restaure o notebook arquivado/excluído antes de renomear.")

        # Check for conflicts in NotebookLM
        if kind == ItemKind.DISCIPLINA:
            rows, field = list_collections(), "name"
        elif kind == ItemKind.NOTEBOOK:
            rows, field = list_notebooks(collection_id), "title"
        elif kind == ItemKind.PDF:
            rows = list_sources(notebook_id)
            field = "title"
        else:
            rows = list_artifacts(notebook_id)
            field = "title"

        row = unique(rows, "id", item_id)
        if not row:
            raise RuntimeError("Item não localizado na listagem NotebookLM.")
        if any(r["id"] != item_id and r.get(field) == new_title for r in rows):
            raise RuntimeError("O novo nome já é usado por outro item no mesmo contexto.")

        # Plan Drive changes
        drive_plan = None
        document_sha256 = None
        document_bytes = None

        if kind != ItemKind.ARTEFATO:
            drive_service = get_drive_service()
            if kind == ItemKind.DISCIPLINA:
                target = find_subject_folder(drive_service, collection, row[field])
            elif kind == ItemKind.NOTEBOOK:
                target = find_notebook_folder(drive_service, collection, notebook, row[field])
            else:  # PDF
                source = unique(notebook.sources, "id", item_id)
                if not source:
                    raise RuntimeError("Fonte não registrada localmente.")
                doc_sha, doc = next(
                    ((sha, d) for sha, d in notebook.documents.items() if d.get("notebooklm_source_id") == item_id),
                    (None, None)
                )
                if not doc_sha or not isinstance(doc.get("drive"), dict) or doc.get("status") != DocumentStatus.COMPLETE:
                    raise RuntimeError("Fonte sem vínculo único e completo com Drive.")
                document_sha256 = doc_sha
                document_bytes = doc["bytes"]
                target = drive_item(drive_service, doc["drive"]["id"])
                if doc["drive"]["folder_id"] not in target.get("parents", []):
                    raise RuntimeError("Arquivo Drive fora da sua pasta registrada.")
                verify_pdf_integrity(drive_service, target, doc_sha, doc["bytes"])

            if target:
                # Check for conflict
                parents = target.get("parents", [])
                if len(parents) != 1:
                    raise RuntimeError("Item Drive sem pai único; operação bloqueada.")
                query = f"trashed = false and name = {qstr(new_title)} and {qstr(parents[0])} in parents"
                from .drive import search
                if any(x["id"] != target["id"] for x in search(drive_service, query)):
                    raise RuntimeError("Já existe item com o novo nome nessa pasta do Drive.")
                drive_plan = {
                    "id": target["id"],
                    "old_name": target["name"],
                    "parent_id": parents[0],
                    "status": "pending",
                }
            else:
                drive_plan = {"drive_skipped_reason": "no_drive_folder"}

        operation = AdminOperation(
            id=uuid4(),
            kind=AdminOperationKind(f"rename_{kind.value}"),
            collection_id=collection_id,
            notebook_id=notebook_id,
            item_id=item_id if kind != ItemKind.DISCIPLINA else None,
            old_title=row[field],
            new_title=new_title,
            nlm_status="pending",
            drive=drive_plan,
            document_sha256=document_sha256,
            document_bytes=document_bytes,
            status=AdminOperationStatus.PENDING,
            created_at=datetime.now(timezone.utc),
        )

        # Save to database
        op_model = AdminOperationModel(
            id=operation.id,
            kind=operation.kind,
            collection_id=collection_id,
            notebook_id=notebook_id,
            item_id=item_id if kind != ItemKind.DISCIPLINA else None,
            old_title=operation.old_title,
            new_title=operation.new_title,
            nlm_status=operation.nlm_status,
            drive=operation.drive,
            drive_skipped_reason=operation.drive_skipped_reason,
            document_sha256=document_sha256,
            document_bytes=document_bytes,
            status=operation.status,
            created_at=operation.created_at,
        )
        session.add(op_model)
        session.commit()

        return operation


def execute_rename(operation: AdminOperation) -> AdminOperation:
    """Execute a planned rename operation."""
    kind = operation.kind.value.replace("rename_", "")

    # Drive first
    if operation.drive and operation.drive.get("id"):
        drive_service = get_drive_service()
        d = operation.drive
        current = drive_item(drive_service, d["id"])
        if d["parent_id"] not in current.get("parents", []):
            raise RuntimeError("O item Drive foi movido fora do plano; operação interrompida.")
        if current["name"] == operation.new_title:
            if kind == "pdf":
                verify_pdf_integrity(drive_service, current, operation.document_sha256, operation.document_bytes)
        else:
            if current["name"] != d["old_name"]:
                raise RuntimeError("O nome Drive mudou fora do plano; reconcilie antes de continuar.")
            rename_drive_item(drive_service, d["id"], operation.new_title, d["parent_id"])
            if kind == "pdf":
                verify_pdf_integrity(drive_service, current, operation.document_sha256, operation.document_bytes)
        operation.drive["status"] = "confirmed"

    # NotebookLM
    item_id = operation.item_id or str(operation.collection_id)
    if kind == "disciplina":
        rename_collection(operation.collection_id, operation.new_title)
    elif kind == "notebook":
        rename_notebook(item_id, operation.new_title)
    elif kind == "pdf":
        rename_source(item_id, operation.notebook_id, operation.new_title)
    else:
        rename_artifact(item_id, operation.notebook_id, operation.new_title)

    operation.nlm_status = "confirmed"

    # Update local catalog
    with session_scope() as session:
        if kind == "disciplina":
            collection = session.get(CollectionModel, operation.collection_id)
            collection.name = operation.new_title
            if operation.drive and operation.drive.get("id"):
                collection.drive_folder_id = operation.drive["id"]
        elif kind == "notebook":
            notebook = session.get(NotebookModel, operation.notebook_id)
            notebook.title = operation.new_title
            if operation.drive and operation.drive.get("id"):
                notebook.drive_folder_id = operation.drive["id"]
        elif kind == "pdf":
            notebook = session.get(NotebookModel, operation.notebook_id)
            source = unique(notebook.sources, "id", item_id)
            source.title = operation.new_title
            doc = notebook.documents.get(operation.document_sha256)
            if doc:
                doc["filename"] = operation.new_title
                doc["display_title"] = operation.new_title
                doc["drive"]["name"] = operation.new_title
        else:
            notebook = session.get(NotebookModel, operation.notebook_id)
            notebook.artifact_titles[item_id] = operation.new_title
            for gen in notebook.generations:
                for out in gen.outputs.values():
                    if out.get("artifact_id") == item_id:
                        out["display_title"] = operation.new_title

        operation.completed_at = datetime.now(timezone.utc)
        operation.status = AdminOperationStatus.COMPLETE

        # Update operation model
        op_model = session.get(AdminOperationModel, operation.id)
        op_model.status = operation.status
        op_model.nlm_status = operation.nlm_status
        op_model.drive = operation.drive
        op_model.completed_at = operation.completed_at
        if operation.drive and operation.drive.get("id"):
            if kind == "disciplina":
                op_model.collection.drive_folder_id = operation.drive["id"]
            elif kind == "notebook":
                op_model.notebook.drive_folder_id = operation.drive["id"]

        session.commit()

    return operation


def plan_move(
    origin_id: UUID,
    dest_id: UUID,
    notebook_id: UUID,
) -> AdminOperation:
    """Plan a notebook move operation."""
    with session_scope() as session:
        origin = session.get(CollectionModel, origin_id)
        dest = session.get(CollectionModel, dest_id)
        notebook = session.get(NotebookModel, notebook_id)

        if not origin or not dest or not notebook:
            raise RuntimeError("Disciplina ou notebook não encontrado.")
        if origin.id == dest.id:
            raise ValueError("A disciplina de destino deve ser diferente da origem.")
        if notebook.collection_id != origin_id:
            raise RuntimeError("Notebook não pertence à disciplina de origem.")
        if origin.archived or dest.archived or notebook.archived:
            raise RuntimeError("Restaure a disciplina e o notebook arquivados antes de mover.")

        # Check for unfinished work
        if notebook.pending_uploads:
            raise RuntimeError("Notebook com envios NotebookLM não reconciliados.")
        if any(d.drive_upload_pending or d.status not in (DocumentStatus.COMPLETE, DocumentStatus.DELETED)
               for d in notebook.documents):
            raise RuntimeError("Notebook contém documentos parcialmente enviados.")
        if any(g.status in ("in_progress", "submitting") for g in notebook.generations):
            raise RuntimeError("Notebook possui geração em andamento; aguarde antes de mover.")

        # Verify remote state
        all_collections = list_collections()
        source_remote = unique(all_collections, "id", str(origin_id))
        dest_remote = unique(all_collections, "id", str(dest_id))
        if not source_remote or not dest_remote:
            raise RuntimeError("Uma das disciplinas não existe no NotebookLM.")
        if source_remote["name"] != origin.name or dest_remote["name"] != dest.name:
            raise RuntimeError("Nome de disciplina divergente do catálogo.")

        source_notebooks = list_notebooks(origin_id)
        row = unique(source_notebooks, "id", str(notebook_id))
        if not row or row["title"] != notebook.title:
            raise RuntimeError("Notebook ausente da origem ou com título divergente.")

        # Check memberships
        memberships = {c["id"] for c in all_collections if unique(list_notebooks(c["id"]), "id", str(notebook_id))}
        if memberships != {origin_id}:
            raise RuntimeError("Notebook não está vinculado exclusivamente à origem.")

        dest_notebooks = list_notebooks(dest_id)
        if any(x.get("title") == notebook.title or x.get("id") == str(notebook_id) for x in dest_notebooks):
            raise RuntimeError("Já existe notebook homônimo ou com esse ID na disciplina de destino.")

        # Plan Drive move
        drive_service = get_drive_service()
        drive_plan = None
        if notebook.drive_folder_id:
            folder = drive_item(drive_service, notebook.drive_folder_id)
            if folder.get("name") != notebook.title or len(folder.get("parents", [])) != 1:
                raise RuntimeError("Pasta Drive do notebook não corresponde ao título/estrutura esperada.")
            old_parent_id = folder["parents"][0]
            old_folder = drive_item(drive_service, old_parent_id)
            if old_folder.get("name") != origin.name or len(old_folder.get("parents", [])) != 1:
                raise RuntimeError("Pasta de origem não corresponde à disciplina.")
            hub_id = old_folder["parents"][0]
            hub = drive_item(drive_service, hub_id)
            if hub.get("mimeType") != "application/vnd.google-apps.folder" or hub.get("name") != "Central de Estudos":
                raise RuntimeError("Pasta raiz Central de Estudos não confirmada.")

            # Verify all documents are in this folder
            for doc in notebook.documents.values():
                if doc.get("status") == DocumentStatus.DELETED:
                    continue
                link = doc.get("drive")
                if not isinstance(link, dict) or link.get("folder_id") != folder["id"]:
                    raise RuntimeError("Há documento sem vínculo único com a pasta do notebook.")
                row = drive_item(drive_service, link["id"])
                if row.get("parents") != [folder["id"]] or row.get("mimeType") != "application/pdf":
                    raise RuntimeError("Um PDF vinculado não se encontra na pasta do notebook.")
                if row.get("sha256Checksum") and row["sha256Checksum"] != doc["sha256"]:
                    raise RuntimeError("Um PDF Drive foi alterado após o upload.")
                if row.get("size") is not None and int(row["size"]) != doc["bytes"]:
                    raise RuntimeError("Tamanho do PDF registrado diverge do Drive.")

            target_folder = find_subject_folder(drive_service, dest, dest.name)
            if target_folder and target_folder == old_parent_id:
                raise RuntimeError("As disciplinas apontam para a mesma pasta Drive; não é seguro mover.")
            if target_folder:
                target = drive_item(drive_service, target_folder)
                if target.get("parents") != [hub_id]:
                    raise RuntimeError("Pasta de destino fora da raiz Central de Estudos.")
                if find_folder(drive_service, notebook.title, target_folder):
                    raise RuntimeError("Pasta de notebook homônima já existe na disciplina de destino.")

            drive_plan = {
                "folder_id": folder["id"],
                "title": folder["name"],
                "old_parent_id": old_parent_id,
                "new_parent_id": target_folder,
                "hub_id": hub_id,
                "destination_create_started": False,
                "status": "pending",
            }
        elif notebook.documents:
            raise RuntimeError("Notebook possui documentos mas nenhuma pasta Drive encontrada.")

        operation = AdminOperation(
            id=uuid4(),
            kind=AdminOperationKind.MOVE_NOTEBOOK,
            collection_id=origin_id,
            destination_collection_id=dest_id,
            notebook_id=notebook_id,
            item_id=str(notebook_id),
            notebook_title=notebook.title,
            origin_name=origin.name,
            destination_name=dest.name,
            nlm_destination_status="pending",
            nlm_origin_status="pending",
            drive=drive_plan,
            status=AdminOperationStatus.PENDING,
            created_at=datetime.now(timezone.utc),
        )

        op_model = AdminOperationModel(
            id=operation.id,
            kind=operation.kind,
            collection_id=origin_id,
            destination_collection_id=dest_id,
            notebook_id=notebook_id,
            item_id=str(notebook_id),
            notebook_title=notebook.title,
            origin_name=origin.name,
            destination_name=dest.name,
            nlm_destination_status=operation.nlm_destination_status,
            nlm_origin_status=operation.nlm_origin_status,
            drive=drive_plan,
            status=operation.status,
            created_at=operation.created_at,
        )
        session.add(op_model)
        session.commit()

        return operation


def execute_move(operation: AdminOperation) -> AdminOperation:
    """Execute a planned move operation."""
    with session_scope() as session:
        notebook = session.get(NotebookModel, operation.notebook_id)
        origin = session.get(CollectionModel, operation.collection_id)
        dest = session.get(CollectionModel, operation.destination_collection_id)

        # Add to destination first
        memberships = {c["id"] for c in list_collections() if unique(list_notebooks(c["id"]), "id", str(operation.notebook_id))}
        if not memberships or memberships - {str(operation.collection_id), str(operation.destination_collection_id)}:
            raise RuntimeError("Vínculos NotebookLM mudaram fora do plano; operação interrompida.")
        if str(operation.destination_collection_id) not in memberships:
            if str(operation.collection_id) not in memberships:
                raise RuntimeError("Notebook não está na origem; não é seguro prosseguir.")
            if any(x.get("title") == operation.notebook_title and x.get("id") != str(operation.notebook_id) for x in list_notebooks(operation.destination_collection_id)):
                raise RuntimeError("Homônimo no destino; movimentação bloqueada.")
            try:
                api("collection", "add", str(operation.destination_collection_id), str(operation.notebook_id))
            except CLIError:
                pass
            # Verify
            for attempt in range(4):
                if unique(list_notebooks(operation.destination_collection_id), "id", str(operation.notebook_id)):
                    break
                if attempt < 3:
                    time.sleep(1)
            else:
                raise RuntimeError("Associação NotebookLM não confirmada.")

        operation.nlm_destination_status = "confirmed"

        # Remove from origin
        try:
            api("collection", "remove", str(operation.collection_id), str(operation.notebook_id))
        except CLIError:
            pass
        for attempt in range(4):
            if not unique(list_notebooks(operation.collection_id), "id", str(operation.notebook_id)):
                break
            if attempt < 3:
                time.sleep(1)
        else:
            raise RuntimeError("Remoção da origem não confirmada.")

        operation.nlm_origin_status = "confirmed"

        # Drive move
        if operation.drive:
            drive_service = get_drive_service()
            q = operation.drive
            current = drive_item(drive_service, q["folder_id"])
            if current.get("name") != q["title"] or current.get("mimeType") != "application/vnd.google-apps.folder":
                raise RuntimeError("A pasta do notebook mudou de título ou tipo fora do plano.")

            # Verify documents still in folder
            for doc in notebook.documents.values():
                if doc.get("status") == DocumentStatus.DELETED:
                    continue
                link = doc.get("drive")
                if not isinstance(link, dict) or link.get("folder_id") != q["folder_id"]:
                    raise RuntimeError("Documento sem vínculo com a pasta do notebook.")
                row = drive_item(drive_service, link["id"])
                if row.get("parents") != [q["folder_id"]] or row.get("mimeType") != "application/pdf":
                    raise RuntimeError("PDF vinculado não está na pasta do notebook.")

            if not q.get("new_parent_id"):
                existing = find_folder(drive_service, operation.destination_name, q["hub_id"])
                if existing:
                    q["new_parent_id"] = existing
                else:
                    if q.get("destination_create_started"):
                        raise RuntimeError("Criação de pasta destino anterior não reconciliada.")
                    if current.get("parents") != [q["old_parent_id"]]:
                        raise RuntimeError("O notebook mudou de pasta fora do plano.")
                    q["destination_create_started"] = True
                    session.commit()
                    try:
                        create_drive_folder(drive_service, operation.destination_name, q["hub_id"])
                    except Exception:
                        pass
                    existing = find_folder(drive_service, operation.destination_name, q["hub_id"])
                    if not existing:
                        raise RuntimeError("Pasta destino não confirmada.")
                    q["new_parent_id"] = existing
                    session.commit()

            target = drive_item(drive_service, q["new_parent_id"])
            if target.get("mimeType") != "application/vnd.google-apps.folder" or target.get("name") != operation.destination_name or target.get("parents") != [q["hub_id"]]:
                raise RuntimeError("Pasta Drive de destino não corresponde à disciplina de destino.")

            if q["new_parent_id"] == q["old_parent_id"]:
                raise RuntimeError("Pastas de origem e destino são idênticas.")

            if current.get("parents") == [q["new_parent_id"]]:
                q["status"] = "confirmed"
                session.commit()
            else:
                if current.get("parents") != [q["old_parent_id"]]:
                    raise RuntimeError("Pasta notebook foi movida fora do plano.")
                clash = find_folder(drive_service, q["title"], q["new_parent_id"])
                if clash and clash != q["folder_id"]:
                    raise RuntimeError("Pasta homônima detectada no destino.")
                move_drive_folder(drive_service, q["folder_id"], q["old_parent_id"], q["new_parent_id"])
                q["status"] = "confirmed"

        # Update local catalog
        notebook.collection_id = operation.destination_collection_id
        origin.notebooks.remove(notebook)
        dest.notebooks.append(notebook)

        operation.completed_at = datetime.now(timezone.utc)
        operation.status = AdminOperationStatus.COMPLETE

        op_model = session.get(AdminOperationModel, operation.id)
        op_model.status = operation.status
        op_model.nlm_destination_status = operation.nlm_destination_status
        op_model.nlm_origin_status = operation.nlm_origin_status
        op_model.drive = operation.drive
        op_model.completed_at = operation.completed_at
        session.commit()

        return operation


def find_subject_folder(drive_service, collection: CollectionModel, old_title: str) -> Optional[str]:
    """Find subject folder in Drive."""
    candidates = set()
    if collection.drive_folder_id:
        candidates.add(collection.drive_folder_id)
    for notebook in collection.notebooks:
        if notebook.drive_folder_id:
            folder = drive_item(drive_service, notebook.drive_folder_id)
            parents = folder.get("parents", [])
            if folder.get("mimeType") == "application/vnd.google-apps.folder" and len(parents) == 1:
                candidates.add(parents[0])
    if len(candidates) > 1:
        raise RuntimeError("Disciplina ligada a múltiplas pastas no Drive; não será renomeada.")
    if candidates:
        folder = drive_item(drive_service, next(iter(candidates)))
        hub = find_folder(drive_service, "Central de Estudos", "root")
        if folder.get("mimeType") != "application/vnd.google-apps.folder" or not hub or hub not in folder.get("parents", []):
            raise RuntimeError("Pasta de disciplina fora da hierarquia esperada no Drive.")
        if folder.get("name") != old_title:
            raise RuntimeError("O nome da pasta da disciplina diverge do nome NotebookLM.")
        return folder["id"]
    hub = find_folder(drive_service, "Central de Estudos", "root")
    return find_folder(drive_service, old_title, hub) if hub else None


def find_notebook_folder(drive_service, collection: CollectionModel, notebook: NotebookModel, old_title: str) -> Optional[str]:
    """Find notebook folder in Drive."""
    if notebook.drive_folder_id:
        folder = drive_item(drive_service, notebook.drive_folder_id)
        subject = find_subject_folder(drive_service, collection, collection.name)
        if folder.get("mimeType") != "application/vnd.google-apps.folder" or not subject or subject not in folder.get("parents", []):
            raise RuntimeError("Pasta de notebook fora da disciplina esperada no Drive.")
        return folder["id"]
    subject = find_subject_folder(drive_service, collection, collection.name)
    return find_folder(drive_service, old_title, subject) if subject else None


# --- Archive/Restore ---

def archive_item(kind: ItemKind, collection_id: UUID, notebook_id: Optional[UUID], item_id: Optional[str]) -> dict:
    """Archive an item."""
    with session_scope() as session:
        if kind == ItemKind.DISCIPLINA:
            collection = session.get(CollectionModel, collection_id)
            if not collection:
                raise RuntimeError("Disciplina não encontrada.")
            archive_collection(collection_id)
            collection.archived = True
            session.commit()
            return {"status": "archived", "id": str(collection_id)}
        elif kind == ItemKind.NOTEBOOK:
            notebook = session.get(NotebookModel, notebook_id)
            if not notebook:
                raise RuntimeError("Notebook não encontrado.")
            archive_notebook(str(notebook_id))
            notebook.archived = True
            session.commit()
            return {"status": "archived", "id": str(notebook_id)}
        else:
            raise ValueError("Apenas disciplina e notebook podem ser arquivados.")


def restore_item(kind: ItemKind, collection_id: UUID, notebook_id: Optional[UUID], item_id: Optional[str]) -> dict:
    """Restore an archived item."""
    with session_scope() as session:
        if kind == ItemKind.DISCIPLINA:
            collection = session.get(CollectionModel, collection_id)
            if not collection:
                raise RuntimeError("Disciplina não encontrada.")
            restore_collection(collection_id)
            collection.archived = False
            session.commit()
            return {"status": "restored", "id": str(collection_id)}
        elif kind == ItemKind.NOTEBOOK:
            notebook = session.get(NotebookModel, notebook_id)
            if not notebook:
                raise RuntimeError("Notebook não encontrado.")
            restore_notebook(str(notebook_id))
            notebook.archived = False
            session.commit()
            return {"status": "restored", "id": str(notebook_id)}
        else:
            raise ValueError("Apenas disciplina e notebook podem ser restaurados.")


# --- Delete ---

def delete_preview_engine(kind: ItemKind, collection_id: UUID, notebook_id: Optional[UUID], item_id: Optional[str]) -> dict:
    """Get delete preview."""
    return delete_preview(kind.value, collection_id, notebook_id, item_id)


def delete_confirm_engine(kind: ItemKind, collection_id: UUID, notebook_id: Optional[UUID], item_id: Optional[str], code: str) -> dict:
    """Confirm deletion."""
    return delete_confirm(kind.value, collection_id, notebook_id, item_id, code)


# --- Job execution ---

def run_job(job_id: UUID, operation: str, args: list[str]) -> dict:
    """Run a job operation."""
    # This will be called by the queue worker
    # Map operation to engine function
    pass