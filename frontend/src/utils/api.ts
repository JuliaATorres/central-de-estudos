import { Session, ApiError } from '@/api';
import type {
  CatalogProjection,
  Collection,
  JobResponse,
  HealthResponse,
  OperationsResponse,
  UploadResponse,
  RenameRequest,
  MoveRequest,
  DeleteConfirmRequest,
  DeletePreviewRequest,
  GenerationRequest,
} from '@/types';

// Support both relative path (for proxy in dev) and absolute URL (for production/GitHub Pages)
const getApiBase = () => {
  // Check if we're in a browser environment
  if (typeof window !== 'undefined') {
    // Check for explicit API URL in localStorage or env
    const stored = localStorage.getItem('central_api_base');
    if (stored) return stored;
    // Check if we're on GitHub Pages (production)
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      // In production, use the API URL from environment or default
      return `${window.location.origin}/api`;
    }
    // Default to relative path for proxy in development
    return '/api';
  }
  return '/api';
};

class ApiClient {
  private client = new Session();
  private sessionToken: string | null = null;

  constructor() {
    // Initialize session from memory
  }

  setSessionToken(token: string) {
    this.sessionToken = token;
    this.client = new Session();
    // The session will be used with the token passed in each request
  }

  getSessionToken(): string | null {
    return this.sessionToken;
  }

  clearSession() {
    this.sessionToken = null;
    this.client.logout();
  }

  isAuthenticated(): boolean {
    return !!this.sessionToken && this.client.signedIn;
  }

  // Auth - Google OAuth
  async loginWithGoogle(credential: string): Promise<{ authenticated: boolean; email: string; session_token: string; expires_in: number; mode: string }> {
    try {
      const identity = await this.client.login(credential);
      this.sessionToken = credential;
      return { authenticated: true, email: identity.email, session_token: credential, expires_in: 3600, mode: 'neon' };
    } catch (error) {
      if (error instanceof ApiError) {
        throw new Error(errorMessage(error));
      }
      throw error;
    }
  }

  async getCurrentUser(): Promise<{ authenticated: boolean; email: string; mode: string }> {
    if (!this.sessionToken) {
      return { authenticated: false, email: '', mode: 'unknown' };
    }
    try {
      // Use the session's catalog method to verify token works
      await this.client.catalog();
      return { authenticated: true, email: '', mode: 'neon' };
    } catch {
      this.clearSession();
      return { authenticated: false, email: '', mode: 'unknown' };
    }
  }

  async logout(): Promise<void> {
    this.clearSession();
  }

  // Health
  async health(): Promise<HealthResponse> {
    // Use a simple fetch since health doesn't require auth
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/health`);
    if (!response.ok) throw new Error('Health check failed');
    return response.json();
  }

  // Catalog
  async getCatalog(includeInactive = false): Promise<CatalogProjection> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/catalogo?incluir_inativos=${includeInactive}`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) {
      if (response.status === 401) {
        this.clearSession();
        throw new Error('Sessão expirada');
      }
      throw new Error('Erro ao carregar catálogo');
    }
    return response.json();
  }

  // Operations
  async getOperations(): Promise<OperationsResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/operacoes`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) throw new Error('Erro ao carregar operações');
    return response.json();
  }

  // Jobs
  async getJobs(): Promise<JobResponse[]> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/jobs`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) throw new Error('Erro ao carregar jobs');
    return response.json();
  }

  async getJob(jobId: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/jobs/${jobId}`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) throw new Error('Erro ao carregar job');
    return response.json();
  }

  async acknowledgeJob(jobId: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/jobs/${jobId}/reconhecer-interrupcao`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
      },
      body: JSON.stringify({ confirm: true }),
    });
    if (!response.ok) throw new Error('Erro ao reconhecer interrupção');
    return response.json();
  }

  // Disciplinas
  async createCollection(name: string, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) throw new Error('Erro ao criar disciplina');
    return response.json();
  }

  async getCollection(collectionId: string): Promise<Collection> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) throw new Error('Erro ao carregar disciplina');
    return response.json();
  }

  // Notebooks
  async createNotebook(collectionId: string, name: string, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}/notebooks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) throw new Error('Erro ao criar notebook');
    return response.json();
  }

  // Fontes
  async refreshSources(collectionId: string, notebookId: string, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}/notebooks/${notebookId}/fontes/consultar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
    });
    if (!response.ok) throw new Error('Erro ao consultar fontes');
    return response.json();
  }

  // Artefatos
  async refreshArtifacts(collectionId: string, notebookId: string, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}/notebooks/${notebookId}/artefatos/consultar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
    });
    if (!response.ok) throw new Error('Erro ao consultar artefatos');
    return response.json();
  }

  // Upload
  async uploadPdf(
    collectionId: string,
    notebookId: string,
    file: File,
    titulo?: string,
    idempotencyKey?: string
  ): Promise<UploadResponse> {
    const baseUrl = getApiBase();
    const formData = new FormData();
    formData.append('arquivo', file);
    if (titulo) {
      formData.append('titulo', titulo);
    }

    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}/notebooks/${notebookId}/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: formData,
    });
    if (!response.ok) throw new Error('Erro no upload');
    return response.json();
  }

  // Geração
  async generate(
    collectionId: string,
    notebookId: string,
    tipos: GenerationRequest['tipos'],
    fontes: GenerationRequest['fontes'],
    idempotencyKey?: string
  ): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/disciplinas/${collectionId}/notebooks/${notebookId}/gerar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify({ tipos, fontes }),
    });
    if (!response.ok) throw new Error('Erro ao gerar materiais');
    return response.json();
  }

  // Conteúdo
  async getContent(
    collectionId: string,
    notebookId: string,
    generationId: string,
    kind: 'quiz' | 'flashcards' | 'report'
  ): Promise<Blob> {
    const baseUrl = getApiBase();
    const response = await fetch(
      `${baseUrl}/conteudo/${collectionId}/${notebookId}/${generationId}/${kind}`,
      {
        headers: {
          Authorization: `Bearer ${this.sessionToken}`,
        },
      }
    );
    if (!response.ok) throw new Error('Erro ao carregar conteúdo');
    return response.blob();
  }

  // Gerenciamento
  async rename(body: RenameRequest, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/renomear`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro ao renomear');
    return response.json();
  }

  async move(body: MoveRequest, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/mover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro ao mover');
    return response.json();
  }

  async archive(body: { tipo: string; collection_id: string; notebook_id?: string; item_id?: string }, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/arquivar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro ao arquivar');
    return response.json();
  }

  async restore(body: { tipo: string; collection_id: string; notebook_id?: string; item_id?: string }, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/restaurar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro ao restaurar');
    return response.json();
  }

  async deletePreview(body: DeletePreviewRequest, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/exclusoes/previa`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro na prévia de exclusão');
    return response.json();
  }

  async deleteConfirm(body: DeleteConfirmRequest, idempotencyKey?: string): Promise<JobResponse> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/exclusoes/confirmar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Erro ao confirmar exclusão');
    return response.json();
  }

  // Integrações
  async getIntegrations(): Promise<{ drive: string; notebooklm: string; ready: boolean }> {
    const baseUrl = getApiBase();
    const response = await fetch(`${baseUrl}/integracoes`, {
      headers: {
        Authorization: `Bearer ${this.sessionToken}`,
      },
    });
    if (!response.ok) throw new Error('Erro ao verificar integrações');
    return response.json();
  }
}

export const api = new ApiClient();

// Helper function to get error message
function errorMessage(e: unknown): string {
  if (e instanceof ApiError && e.status === 401) return 'Sua identificação expirou ou foi rejeitada. Entre novamente.'
  if (e instanceof ApiError && e.status === 403) return 'Esta conta ou origem não está autorizada.'
  if (e instanceof ApiError && e.status === 503) return 'Serviço temporariamente indisponível. Tente novamente.'
  if (e instanceof ApiError && e.status === 404) return 'Material não encontrado.'
  return 'Não foi possível conectar ou ler os dados. Confira a conexão e tente novamente.'
}

// Re-export ApiError for error handling
export { ApiError } from '@/api';