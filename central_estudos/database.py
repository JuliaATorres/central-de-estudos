"""Database layer for Central de Estudos using SQLAlchemy."""
from __future__ import annotations

import json
import uuid
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Generator, Optional
from uuid import UUID

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    create_engine,
    event,
    select,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.dialects.sqlite import JSON as SQLiteJSON
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
    relationship,
    sessionmaker,
)

from .config import get_settings
from .schemas import (
    AdminOperationKind,
    AdminOperationStatus,
    DocumentStatus,
    GenerationKind,
    ItemKind,
    JobStatus,
    SourceStatus,
)


class Base(DeclarativeBase):
    """Base class for all models."""

    type_annotation_map = {
        dict[str, Any]: JSON().with_variant(SQLiteJSON(), "sqlite"),
        list[Any]: JSON().with_variant(SQLiteJSON(), "sqlite"),
        UUID: PG_UUID(as_uuid=True).with_variant(String(36), "sqlite"),
        uuid.UUID: PG_UUID(as_uuid=True).with_variant(String(36), "sqlite"),
    }

    # Ensure UUID is stored as string in both SQLite and PostgreSQL
    # SQLite stores UUID as TEXT, PostgreSQL uses native UUID type


def get_engine():
    """Create database engine."""
    s = get_settings()
    url = s.database_url
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    engine = create_engine(
        url,
        echo=s.database_echo,
        connect_args=connect_args,
        pool_pre_ping=True,
    )
    return engine


def get_session_factory(engine=None):
    """Create session factory."""
    if engine is None:
        engine = get_engine()
    return sessionmaker(bind=engine, expire_on_commit=False)


# Global engine and session factory (initialized on first use)
_engine = None
_session_factory = None


def init_db():
    """Initialize database - create all tables."""
    global _engine, _session_factory
    _engine = get_engine()
    _session_factory = get_session_factory(_engine)
    Base.metadata.create_all(_engine)
    return _engine


def get_session() -> Generator:
    """Get database session (for dependency injection)."""
    global _session_factory
    if _session_factory is None:
        init_db()
    session = _session_factory()
    try:
        yield session
    finally:
        session.close()


@contextmanager
def session_scope():
    """Provide a transactional scope around a series of operations."""
    global _session_factory
    if _session_factory is None:
        init_db()
    session = _session_factory()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


# Models
class CollectionModel(Base):
    """Collection/Disciplina model."""

    __tablename__ = "collections"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    drive_folder_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    notebooks: Mapped[list["NotebookModel"]] = relationship(
        back_populates="collection", cascade="all, delete-orphan"
    )
    admin_operations: Mapped[list["AdminOperationModel"]] = relationship(
        back_populates="collection",
        cascade="all, delete-orphan",
        foreign_keys="AdminOperationModel.collection_id"
    )

    __table_args__ = (
        Index("ix_collections_name", "name"),
        Index("ix_collections_archived_deleted", "archived", "deleted"),
    )


class NotebookModel(Base):
    """Notebook/Aula model."""

    __tablename__ = "notebooks"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    collection_id: Mapped[UUID] = mapped_column(ForeignKey("collections.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    drive_folder_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    artifact_titles: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    artifact_states: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    pending_uploads: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    collection: Mapped["CollectionModel"] = relationship(back_populates="notebooks")
    sources: Mapped[list["SourceModel"]] = relationship(
        back_populates="notebook", cascade="all, delete-orphan"
    )
    generations: Mapped[list["GenerationModel"]] = relationship(
        back_populates="notebook", cascade="all, delete-orphan"
    )
    documents: Mapped[list["DocumentModel"]] = relationship(
        back_populates="notebook", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_notebooks_collection_id", "collection_id"),
        Index("ix_notebooks_title", "title"),
        Index("ix_notebooks_archived_deleted", "archived", "deleted"),
    )


class SourceModel(Base):
    """NotebookLM Source model."""

    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)  # NotebookLM source ID
    notebook_id: Mapped[UUID] = mapped_column(ForeignKey("notebooks.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[SourceStatus] = mapped_column(
        Enum(SourceStatus, native_enum=False), default=SourceStatus.UNKNOWN, nullable=False
    )
    available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    original_filename: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    drive_file_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    drive_folder_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    drive_web_view_link: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    notebook: Mapped["NotebookModel"] = relationship(back_populates="sources")

    __table_args__ = (
        Index("ix_sources_notebook_id", "notebook_id"),
        Index("ix_sources_sha256", "sha256"),
        Index("ix_sources_status", "status"),
    )


class GenerationModel(Base):
    """Generation model."""

    __tablename__ = "generations"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    notebook_id: Mapped[UUID] = mapped_column(ForeignKey("notebooks.id"), nullable=False)
    collection_id: Mapped[UUID] = mapped_column(ForeignKey("collections.id"), nullable=False)
    collection_name: Mapped[str] = mapped_column(String(180), nullable=False)
    notebook_title: Mapped[str] = mapped_column(String(180), nullable=False)
    source_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    requested: Mapped[list[GenerationKind]] = mapped_column(
        JSON, default=list, nullable=False
    )
    language: Mapped[str] = mapped_column(String(10), default="pt_BR", nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="in_progress", nullable=False)
    scientific_validation: Mapped[str] = mapped_column(
        String(50), default="pending", nullable=False
    )
    outputs: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    tasks: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    manifest: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    notebook: Mapped["NotebookModel"] = relationship(back_populates="generations")
    collection: Mapped["CollectionModel"] = relationship()

    __table_args__ = (
        Index("ix_generations_notebook_id", "notebook_id"),
        Index("ix_generations_status", "status"),
    )


class DocumentModel(Base):
    """Local Document model (PDF record)."""

    __tablename__ = "documents"

    sha256: Mapped[str] = mapped_column(String(64), primary_key=True)
    notebook_id: Mapped[UUID] = mapped_column(ForeignKey("notebooks.id"), nullable=False)
    filename: Mapped[str] = mapped_column(String(500), nullable=False)
    bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[DocumentStatus] = mapped_column(
        Enum(DocumentStatus, native_enum=False), default=DocumentStatus.STARTED, nullable=False
    )
    original_filename: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    drive: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    notebooklm_source_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    drive_upload_pending: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    verified_by: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    notebook: Mapped["NotebookModel"] = relationship(back_populates="documents")

    __table_args__ = (
        Index("ix_documents_notebook_id", "notebook_id"),
        Index("ix_documents_status", "status"),
        Index("ix_documents_notebooklm_source_id", "notebooklm_source_id"),
    )


class AdminOperationModel(Base):
    """Admin Operation model."""

    __tablename__ = "admin_operations"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    kind: Mapped[AdminOperationKind] = mapped_column(
        Enum(AdminOperationKind, native_enum=False), nullable=False
    )
    collection_id: Mapped[UUID] = mapped_column(ForeignKey("collections.id"), nullable=False)
    notebook_id: Mapped[Optional[UUID]] = mapped_column(ForeignKey("notebooks.id"), nullable=True)
    item_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    old_title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    new_title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    nlm_status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)
    drive: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    drive_skipped_reason: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    document_sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    document_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[AdminOperationStatus] = mapped_column(
        Enum(AdminOperationStatus, native_enum=False),
        default=AdminOperationStatus.PENDING,
        nullable=False,
    )
    destination_collection_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("collections.id"), nullable=True
    )
    origin_name: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    destination_name: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    notebook_title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    nlm_destination_status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)
    nlm_origin_status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)
    confirmation_token: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    collection: Mapped["CollectionModel"] = relationship(
        back_populates="admin_operations",
        foreign_keys="AdminOperationModel.collection_id"
    )
    notebook: Mapped[Optional["NotebookModel"]] = relationship(
        foreign_keys="AdminOperationModel.notebook_id"
    )
    destination_collection: Mapped[Optional["CollectionModel"]] = relationship(
        foreign_keys="AdminOperationModel.destination_collection_id"
    )

    __table_args__ = (
        Index("ix_admin_ops_collection_id", "collection_id"),
        Index("ix_admin_ops_notebook_id", "notebook_id"),
        Index("ix_admin_ops_status", "status"),
    )


class JobModel(Base):
    """Job model for async operations."""

    __tablename__ = "jobs"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    operation: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[JobStatus] = mapped_column(
        Enum(JobStatus, native_enum=False), default=JobStatus.QUEUED, nullable=False
    )
    key_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    fingerprint: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    args: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    identity: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    error: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    result: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_jobs_status", "status"),
        Index("ix_jobs_key_hash", "key_hash"),
        Index("ix_jobs_created_at", "created_at"),
    )


# Helper functions for migrating from JSON catalog
def migrate_from_json_catalog(json_path: Path) -> dict[str, int]:
    """Migrate data from legacy JSON catalog to database.

    Returns counts of migrated items.
    """
    if not json_path.exists():
        return {"collections": 0, "notebooks": 0, "sources": 0, "generations": 0, "documents": 0}

    with open(json_path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)

    counts = {"collections": 0, "notebooks": 0, "sources": 0, "generations": 0, "documents": 0}

    with session_scope() as session:
        for c_data in data.get("collections", []):
            # Create collection
            collection = CollectionModel(
                id=UUID(c_data["id"]),
                name=c_data["name"],
                archived=c_data.get("archived", False),
                deleted=c_data.get("deleted", False),
                drive_folder_id=c_data.get("drive_folder_id"),
            )
            session.add(collection)
            counts["collections"] += 1

            for n_data in c_data.get("notebooks", []):
                # Create notebook
                notebook = NotebookModel(
                    id=UUID(n_data["id"]),
                    collection_id=collection.id,
                    title=n_data["title"],
                    archived=n_data.get("archived", False),
                    deleted=n_data.get("deleted", False),
                    drive_folder_id=n_data.get("drive_folder_id"),
                    artifact_titles=n_data.get("artifact_titles", {}),
                    artifact_states=n_data.get("artifact_states", {}),
                    pending_uploads=n_data.get("pending_uploads", {}),
                )
                session.add(notebook)
                counts["notebooks"] += 1

                # Sources
                for s_data in n_data.get("sources", []):
                    source = SourceModel(
                        id=s_data["id"],
                        notebook_id=notebook.id,
                        title=s_data.get("title", s_data.get("name", "")),
                        status=SourceStatus(s_data.get("status", "unknown")),
                        available=s_data.get("available", True),
                        sha256=s_data.get("sha256"),
                        deleted=s_data.get("deleted", False),
                        archived=s_data.get("archived", False),
                        original_filename=s_data.get("original_filename"),
                        drive_file_id=s_data.get("drive_file_id"),
                        drive_folder_id=s_data.get("drive_folder_id"),
                        drive_web_view_link=s_data.get("drive_web_view_link"),
                    )
                    session.add(source)
                    counts["sources"] += 1

                # Documents
                for sha, d_data in n_data.get("documents", {}).items():
                    document = DocumentModel(
                        sha256=sha,
                        notebook_id=notebook.id,
                        filename=d_data.get("filename", ""),
                        bytes=d_data.get("bytes", 0),
                        status=DocumentStatus(d_data.get("status", "started")),
                        original_filename=d_data.get("original_filename"),
                        drive=d_data.get("drive"),
                        notebooklm_source_id=d_data.get("notebooklm_source_id"),
                        drive_upload_pending=d_data.get("drive_upload_pending", False),
                        verified_at=(
                            datetime.fromisoformat(d_data["verified_at"])
                            if d_data.get("verified_at")
                            else None
                        ),
                        verified_by=d_data.get("verified_by"),
                    )
                    session.add(document)
                    counts["documents"] += 1

                # Generations
                for g_data in n_data.get("generations", []):
                    generation = GenerationModel(
                        id=UUID(g_data["id"]),
                        notebook_id=notebook.id,
                        collection_id=collection.id,
                        collection_name=g_data.get("collection_name", collection.name),
                        notebook_title=g_data.get("notebook_title", notebook.title),
                        source_ids=g_data.get("source_ids", []),
                        requested=[
                            GenerationKind(k) for k in g_data.get("requested", [])
                        ],
                        language=g_data.get("language", "pt_BR"),
                        status=g_data.get("status", "in_progress"),
                        scientific_validation=g_data.get("scientific_validation", "pending"),
                        outputs=g_data.get("outputs", {}),
                        tasks=g_data.get("tasks", {}),
                        manifest=g_data.get("manifest", ""),
                    )
                    session.add(generation)
                    counts["generations"] += 1

        # Admin operations
        pending = data.get("pending_admin_operation")
        if pending:
            op = AdminOperationModel(
                id=UUID(pending["id"]),
                kind=AdminOperationKind(pending["kind"]),
                collection_id=UUID(pending["collection_id"]),
                notebook_id=(
                    UUID(pending["notebook_id"]) if pending.get("notebook_id") else None
                ),
                item_id=pending.get("item_id"),
                old_title=pending.get("old_title"),
                new_title=pending.get("new_title"),
                nlm_status=pending.get("nlm_status", "pending"),
                drive=pending.get("drive"),
                drive_skipped_reason=pending.get("drive_skipped_reason"),
                document_sha256=pending.get("document_sha256"),
                document_bytes=pending.get("document_bytes"),
                status=AdminOperationStatus(pending.get("status", "pending")),
                destination_collection_id=(
                    UUID(pending["destination_collection_id"])
                    if pending.get("destination_collection_id")
                    else None
                ),
                origin_name=pending.get("origin_name"),
                destination_name=pending.get("destination_name"),
                notebook_title=pending.get("notebook_title"),
                nlm_destination_status=pending.get("nlm_destination_status", "pending"),
                nlm_origin_status=pending.get("nlm_origin_status", "pending"),
                confirmation_token=pending.get("confirmation_token"),
                created_at=datetime.fromisoformat(pending["created_at"]),
            )
            session.add(op)

        for h_data in data.get("admin_history", []):
            op = AdminOperationModel(
                id=UUID(h_data["id"]),
                kind=AdminOperationKind(h_data["kind"]),
                collection_id=UUID(h_data["collection_id"]),
                notebook_id=(
                    UUID(h_data["notebook_id"]) if h_data.get("notebook_id") else None
                ),
                item_id=h_data.get("item_id"),
                old_title=h_data.get("old_title"),
                new_title=h_data.get("new_title"),
                nlm_status=h_data.get("nlm_status", "pending"),
                drive=h_data.get("drive"),
                drive_skipped_reason=h_data.get("drive_skipped_reason"),
                document_sha256=h_data.get("document_sha256"),
                document_bytes=h_data.get("document_bytes"),
                status=AdminOperationStatus(h_data.get("status", "complete")),
                destination_collection_id=(
                    UUID(h_data["destination_collection_id"])
                    if h_data.get("destination_collection_id")
                    else None
                ),
                origin_name=h_data.get("origin_name"),
                destination_name=h_data.get("destination_name"),
                notebook_title=h_data.get("notebook_title"),
                nlm_destination_status=h_data.get("nlm_destination_status", "pending"),
                nlm_origin_status=h_data.get("nlm_origin_status", "pending"),
                confirmation_token=h_data.get("confirmation_token"),
                created_at=datetime.fromisoformat(h_data["created_at"]),
                completed_at=(
                    datetime.fromisoformat(h_data["completed_at"])
                    if h_data.get("completed_at")
                    else None
                ),
            )
            session.add(op)

        session.commit()

    return counts