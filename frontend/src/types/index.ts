/** Type definitions matching the backend API schemas (Neon v0.2) */

export type UUID = string;

// Re-export helper functions from types
export function formatShortDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Data inválida';
  }
}

export function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'agora mesmo';
    if (diffMins < 60) return `há ${diffMins} minuto${diffMins !== 1 ? 's' : ''}`;
    if (diffHours < 24) return `há ${diffHours} hora${diffHours !== 1 ? 's' : ''}`;
    return `há ${diffDays} dia${diffDays !== 1 ? 's' : ''}`;
  } catch {
    return 'Data inválida';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function generateIdempotencyKey(operation: string, data: Record<string, unknown>): string {
  const str = JSON.stringify({ operation, ...data }, Object.keys(data).sort());
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

export type GenerationKind = 'quiz' | 'flashcards' | 'report';
export type ItemKind = 'disciplina' | 'notebook' | 'pdf' | 'artefato';
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'interrupted';
export type SourceStatus = 'ready' | 'processing' | 'failed' | 'unknown' | 'deleted' | 'archived';
export type DocumentStatus = 'started' | 'drive_ready' | 'drive_upload_pending' | 'notebooklm_pending' | 'complete' | 'deleted' | 'failed';
export type AdminOperationKind =
  | 'rename_disciplina'
  | 'rename_notebook'
  | 'rename_pdf'
  | 'rename_artefato'
  | 'move_notebook'
  | 'archive'
  | 'restore'
  | 'delete_preview'
  | 'delete_confirm';
export type AdminOperationStatus = 'pending' | 'drive_confirmed' | 'nlm_confirmed' | 'complete' | 'failed';

export interface Collection {
  id: UUID;
  name: string;
  archived: boolean;
  deleted: boolean;
  drive_folder_id: string | null;
  notebooks: Notebook[];
  created_at: string;
}

export interface Notebook {
  id: UUID;
  title: string;
  archived: boolean;
  deleted: boolean;
  drive_folder_id: string | null;
  sources: Source[];
  generations: Generation[];
  documents: Record<string, Document>;
  artifact_titles: Record<string, string>;
  artifact_states: Record<string, unknown>;
  pending_uploads: Record<string, unknown>;
  created_at: string;
}

export interface Source {
  id: string;
  title: string;
  status: SourceStatus;
  available: boolean;
  sha256: string | null;
  deleted: boolean;
  archived: boolean;
  original_filename: string | null;
  drive_file_id: string | null;
  drive_folder_id: string | null;
  drive_web_view_link: string | null;
}

export interface GenerationOutput {
  kind: GenerationKind;
  file: string;
  artifact_id: string;
  display_title: string | null;
  questions?: number;
  cards?: number;
  words?: number;
}

export interface Generation {
  id: UUID;
  collection_id: UUID;
  collection_name: string;
  notebook_id: UUID;
  notebook_title: string;
  source_ids: string[];
  requested: GenerationKind[];
  language: string;
  status: string;
  scientific_validation: string;
  outputs: Record<GenerationKind, GenerationOutput>;
  tasks: Record<string, unknown>;
  manifest: string;
  created_at: string;
}

export interface Document {
  sha256: string;
  filename: string;
  bytes: number;
  status: DocumentStatus;
  original_filename: string | null;
  drive: {
    id: string;
    folder_id: string;
    web_view_link: string | null;
    sha256: string;
    name: string;
    verified_by: string;
    verified_at: string;
  } | null;
  notebooklm_source_id: string | null;
  drive_upload_pending: boolean;
  verified_at: string | null;
  verified_by: string | null;
}

export interface AdminOperation {
  id: UUID;
  kind: AdminOperationKind;
  collection_id: UUID;
  notebook_id: UUID | null;
  item_id: string | null;
  old_title: string | null;
  new_title: string | null;
  nlm_status: string;
  drive: {
    id: string;
    old_name: string;
    parent_id: string;
    status: string;
  } | null;
  drive_skipped_reason: string | null;
  document_sha256: string | null;
  document_bytes: number | null;
  status: AdminOperationStatus;
  destination_collection_id: UUID | null;
  origin_name: string | null;
  destination_name: string | null;
  notebook_title: string | null;
  nlm_destination_status: string;
  nlm_origin_status: string;
  confirmation_token: string | null;
  created_at: string;
  updated_at: string | null;
  completed_at: string | null;
}

export interface JobError {
  code: string;
  message: string;
  exit_code?: number;
}

export interface Job {
  id: UUID;
  operation: string;
  status: JobStatus;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: JobError | null;
  result: Record<string, unknown> | null;
  acknowledged_at: string | null;
}

export interface JobResponse {
  id: UUID;
  operation: string;
  status: JobStatus;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: JobError | null;
  result: Record<string, unknown> | null;
}

export interface CatalogProjection {
  schema_version: number;
  collections: Collection[];
  operation_pending: boolean;
}

export interface HealthResponse {
  status: string;
  mode: string;
  api_version: string;
  engine: string;
  remote_health: string;
}

export interface OperationsResponse {
  pendente: AdminOperation | null;
  historico: AdminOperation[];
}

export interface UploadResponse {
  job: JobResponse;
  sha256: string;
  filename: string;
}

export interface ContentResponse {
  kind: GenerationKind;
  file: string;
  artifact_id: string;
  display_title: string | null;
  questions?: number;
  cards?: number;
  words?: number;
}

// Request types
export interface NameRequest {
  name: string;
}

export interface RenameRequest {
  tipo: ItemKind;
  collection_id: UUID;
  notebook_id?: UUID;
  item_id?: UUID;
  novo_nome: string;
}

export interface MoveRequest {
  collection_id: UUID;
  destino_collection_id: UUID;
  notebook_id: UUID;
}

export interface DeleteConfirmRequest {
  tipo: ItemKind;
  collection_id: UUID;
  notebook_id?: UUID;
  item_id?: UUID;
  codigo_confirmacao: string;
}

export interface DeletePreviewRequest {
  tipo: ItemKind;
  collection_id: UUID;
  notebook_id?: UUID;
  item_id?: UUID;
}

export interface GenerationRequest {
  tipos: GenerationKind[];
  fontes: UUID[];
}

// Utility types
export type GenerationKindLabel = {
  quiz: 'Quiz';
  flashcards: 'Flashcards';
  report: 'Resumo';
};

export const GENERATION_KIND_LABELS: GenerationKindLabel = {
  quiz: 'Quiz',
  flashcards: 'Flashcards',
  report: 'Resumo',
};

export type ItemKindLabel = {
  disciplina: 'Disciplina';
  notebook: 'Notebook/Aula';
  pdf: 'PDF/Fonte';
  artefato: 'Artefato';
};

export const ITEM_KIND_LABELS: ItemKindLabel = {
  disciplina: 'Disciplina',
  notebook: 'Notebook/Aula',
  pdf: 'PDF/Fonte',
  artefato: 'Artefato',
};

export type JobStatusLabel = {
  queued: 'Na fila';
  running: 'Executando';
  completed: 'Concluído';
  failed: 'Falhou';
  interrupted: 'Interrompido';
};

export const JOB_STATUS_LABELS: JobStatusLabel = {
  queued: 'Na fila',
  running: 'Executando',
  completed: 'Concluído',
  failed: 'Falhou',
  interrupted: 'Interrompido',
};

export type SourceStatusLabel = {
  ready: 'Pronto';
  processing: 'Processando';
  failed: 'Falhou';
  unknown: 'Desconhecido';
  deleted: 'Excluído';
  archived: 'Arquivado';
};

export const SOURCE_STATUS_LABELS: SourceStatusLabel = {
  ready: 'Pronto',
  processing: 'Processando',
  failed: 'Falhou',
  unknown: 'Desconhecido',
  deleted: 'Excluído',
  archived: 'Arquivado',
};

export type AdminOperationStatusLabel = {
  pending: 'Pendente';
  drive_confirmed: 'Drive confirmado';
  nlm_confirmed: 'NotebookLM confirmado';
  complete: 'Concluído';
  failed: 'Falhou';
};

export const ADMIN_OPERATION_STATUS_LABELS: AdminOperationStatusLabel = {
  pending: 'Pendente',
  drive_confirmed: 'Drive confirmado',
  nlm_confirmed: 'NotebookLM confirmado',
  complete: 'Concluído',
  failed: 'Falhou',
};