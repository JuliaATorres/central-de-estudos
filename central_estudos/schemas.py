"""Pydantic schemas for Central de Estudos - shared between backend and frontend."""
from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class GenerationKind(str, Enum):
    """Types of content generation."""

    QUIZ = "quiz"
    FLASHCARDS = "flashcards"
    REPORT = "report"


class ItemKind(str, Enum):
    """Types of items that can be managed."""

    DISCIPLINA = "disciplina"
    NOTEBOOK = "notebook"
    PDF = "pdf"
    ARTEFATO = "artefato"


class JobStatus(str, Enum):
    """Job execution status."""

    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    INTERRUPTED = "interrupted"


class SourceStatus(str, Enum):
    """NotebookLM source status."""

    READY = "ready"
    PROCESSING = "processing"
    FAILED = "failed"
    UNKNOWN = "unknown"
    DELETED = "deleted"
    ARCHIVED = "archived"


class DocumentStatus(str, Enum):
    """Document sync status."""

    STARTED = "started"
    DRIVE_READY = "drive_ready"
    DRIVE_UPLOAD_PENDING = "drive_upload_pending"
    NOTEBOOKLM_PENDING = "notebooklm_pending"
    COMPLETE = "complete"
    DELETED = "deleted"
    FAILED = "failed"


class AdminOperationKind(str, Enum):
    """Admin operation types."""

    RENAME_DISCIPLINA = "rename_disciplina"
    RENAME_NOTEBOOK = "rename_notebook"
    RENAME_PDF = "rename_pdf"
    RENAME_ARTEFATO = "rename_artefato"
    MOVE_NOTEBOOK = "move_notebook"
    ARCHIVE = "archive"
    RESTORE = "restore"
    DELETE_PREVIEW = "delete_preview"
    DELETE_CONFIRM = "delete_confirm"


class AdminOperationStatus(str, Enum):
    """Admin operation status."""

    PENDING = "pending"
    DRIVE_CONFIRMED = "drive_confirmed"
    NLM_CONFIRMED = "nlm_confirmed"
    COMPLETE = "complete"
    FAILED = "failed"


# Base models
class TimestampedBase(BaseModel):
    """Base model with timestamps."""

    created_at: datetime = Field(default_factory=lambda: datetime.now())
    updated_at: Optional[datetime] = None


class IDBase(BaseModel):
    """Base model with UUID id."""

    id: UUID = Field(default_factory=uuid.uuid4)


# Catalog models
class CollectionBase(BaseModel):
    """Base collection/disciplina model."""

    name: str = Field(min_length=1, max_length=180)
    archived: bool = False
    deleted: bool = False
    drive_folder_id: Optional[str] = None


class CollectionCreate(CollectionBase):
    """Collection creation request."""

    pass


class CollectionUpdate(BaseModel):
    """Collection update request."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=180)
    archived: Optional[bool] = None
    deleted: Optional[bool] = None


class Collection(CollectionBase, IDBase, TimestampedBase):
    """Full collection model."""

    notebooks: list["Notebook"] = []


class NotebookBase(BaseModel):
    """Base notebook/aula model."""

    title: str = Field(min_length=1, max_length=180)
    archived: bool = False
    deleted: bool = False
    drive_folder_id: Optional[str] = None


class NotebookCreate(NotebookBase):
    """Notebook creation request."""

    pass


class NotebookUpdate(BaseModel):
    """Notebook update request."""

    title: Optional[str] = Field(default=None, min_length=1, max_length=180)
    archived: Optional[bool] = None
    deleted: Optional[bool] = None


class Notebook(NotebookBase, IDBase, TimestampedBase):
    """Full notebook model."""

    sources: list["Source"] = []
    generations: list["Generation"] = []
    documents: dict[str, "Document"] = {}
    artifact_titles: dict[str, str] = {}
    artifact_states: dict[str, dict] = {}
    pending_uploads: dict[str, dict] = {}


class SourceBase(BaseModel):
    """Base source model (NotebookLM source)."""

    id: str
    title: str
    status: SourceStatus = SourceStatus.UNKNOWN
    available: bool = True
    sha256: Optional[str] = None
    deleted: bool = False
    archived: bool = False
    original_filename: Optional[str] = None
    drive_file_id: Optional[str] = None
    drive_folder_id: Optional[str] = None
    drive_web_view_link: Optional[str] = None


class Source(SourceBase):
    """Full source model."""

    pass


class GenerationOutputBase(BaseModel):
    """Base generation output model."""

    kind: GenerationKind
    file: str
    artifact_id: str
    display_title: Optional[str] = None


class GenerationOutput(GenerationOutputBase):
    """Full generation output model."""

    questions: Optional[int] = None
    cards: Optional[int] = None
    words: Optional[int] = None


class GenerationBase(BaseModel):
    """Base generation model."""

    source_ids: list[str] = Field(default_factory=list)
    requested: list[GenerationKind] = Field(default_factory=list)
    language: str = "pt_BR"
    status: str = "in_progress"
    scientific_validation: str = "pending"
    outputs: dict[GenerationKind, GenerationOutput] = {}
    tasks: dict[str, dict] = {}


class Generation(GenerationBase, IDBase, TimestampedBase):
    """Full generation model."""

    collection_id: UUID
    collection_name: str
    notebook_id: UUID
    notebook_title: str
    manifest: str


class DocumentBase(BaseModel):
    """Base document model (local PDF record)."""

    sha256: str
    filename: str
    bytes: int
    status: DocumentStatus = DocumentStatus.STARTED
    original_filename: Optional[str] = None
    drive: Optional[dict] = None
    notebooklm_source_id: Optional[str] = None
    drive_upload_pending: bool = False


class Document(DocumentBase):
    """Full document model."""

    verified_at: Optional[datetime] = None
    verified_by: Optional[str] = None


class AdminOperationBase(BaseModel):
    """Base admin operation model."""

    kind: AdminOperationKind
    collection_id: UUID
    notebook_id: Optional[UUID] = None
    item_id: Optional[str] = None
    old_title: Optional[str] = None
    new_title: Optional[str] = None
    nlm_status: str = "pending"
    drive: Optional[dict] = None
    drive_skipped_reason: Optional[str] = None
    document_sha256: Optional[str] = None
    document_bytes: Optional[int] = None
    status: AdminOperationStatus = AdminOperationStatus.PENDING


class AdminOperation(AdminOperationBase, IDBase, TimestampedBase):
    """Full admin operation model."""

    destination_collection_id: Optional[UUID] = None
    origin_name: Optional[str] = None
    destination_name: Optional[str] = None
    notebook_title: Optional[str] = None
    nlm_destination_status: str = "pending"
    nlm_origin_status: str = "pending"
    completed_at: Optional[datetime] = None
    confirmation_token: Optional[str] = None


# Job models
class JobError(BaseModel):
    """Job error details."""

    code: str
    message: str
    exit_code: Optional[int] = None


class JobBase(BaseModel):
    """Base job model."""

    operation: str
    status: JobStatus = JobStatus.QUEUED
    key_hash: Optional[str] = None
    fingerprint: Optional[str] = None


class Job(JobBase, IDBase, TimestampedBase):
    """Full job model."""

    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    error: Optional[JobError] = None
    result: Optional[dict[str, Any]] = None
    acknowledged_at: Optional[datetime] = None


class JobCreate(BaseModel):
    """Job creation request."""

    operation: str
    args: list[str] = Field(default_factory=list)
    key: Optional[str] = Field(default=None, max_length=128)
    identity: Optional[dict[str, Any]] = None
    stage: Optional[str] = None


class JobResponse(BaseModel):
    """Job response (public fields only)."""

    id: UUID
    operation: str
    status: JobStatus
    created_at: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    error: Optional[JobError] = None
    result: Optional[dict[str, Any]] = None


class JobAcknowledge(BaseModel):
    """Job acknowledgment request."""

    confirm: Literal[True] = True


# API Request/Response models
class NameRequest(BaseModel):
    """Request with a name field."""

    name: str = Field(min_length=1, max_length=180)


class RenameRequest(BaseModel):
    """Rename request."""

    tipo: ItemKind
    collection_id: UUID
    notebook_id: Optional[UUID] = None
    item_id: Optional[UUID] = None
    novo_nome: str = Field(min_length=1, max_length=180)

    @model_validator(mode='after')
    def validate_scope(self) -> 'RenameRequest':
        if self.tipo == ItemKind.DISCIPLINA:
            if self.notebook_id is not None:
                raise ValueError("Disciplina não recebe notebook_id")
            if self.item_id is not None:
                raise ValueError("Disciplina não recebe item_id")
        else:
            if self.notebook_id is None:
                raise ValueError("Informe notebook_id")
            if self.tipo == ItemKind.NOTEBOOK and self.item_id is not None:
                raise ValueError("Notebook não recebe item_id")
            if self.tipo in (ItemKind.PDF, ItemKind.ARTEFATO) and self.item_id is None:
                raise ValueError("Informe item_id")
        return self


class MoveRequest(BaseModel):
    """Move notebook request."""

    collection_id: UUID
    destino_collection_id: UUID
    notebook_id: UUID

    @model_validator(mode='after')
    def validate_different_collections(self) -> 'MoveRequest':
        if self.collection_id == self.destino_collection_id:
            raise ValueError("Destino deve ser diferente da origem")
        return self


class DeleteConfirmRequest(BaseModel):
    """Delete confirmation request."""

    tipo: ItemKind
    collection_id: UUID
    notebook_id: Optional[UUID] = None
    item_id: Optional[UUID] = None
    codigo_confirmacao: str = Field(pattern=r"^[a-f0-9]{20}$")


class GenerationRequest(BaseModel):
    """Generation request."""

    tipos: list[GenerationKind] = Field(min_length=1, max_length=3)
    fontes: list[UUID] = Field(default_factory=list, max_length=300)


class CatalogProjection(BaseModel):
    """Catalog projection for API responses."""

    schema_version: int = 3
    collections: list[Collection] = []
    operation_pending: bool = False


class HealthResponse(BaseModel):
    """Health check response."""

    status: str
    mode: str
    api_version: str
    engine: str
    remote_health: str


class OperationsResponse(BaseModel):
    """Operations status response."""

    pendente: Optional[AdminOperation] = None
    historico: list[AdminOperation] = []


# File upload
class UploadResponse(BaseModel):
    """Upload initiation response."""

    job: JobResponse
    sha256: str
    filename: str


# Content retrieval
class ContentResponse(BaseModel):
    """Generated content response."""

    kind: GenerationKind
    file: str
    artifact_id: str
    display_title: Optional[str] = None
    questions: Optional[int] = None
    cards: Optional[int] = None
    words: Optional[int] = None


# Rebuild forward references
Collection.model_rebuild()
Notebook.model_rebuild()