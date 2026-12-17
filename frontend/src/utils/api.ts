import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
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
} from '../types';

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
  private client: AxiosInstance;
  private sessionToken: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: getApiBase(),
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
      if (this.sessionToken) {
        config.headers.Authorization = `Bearer ${this.sessionToken}`;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          this.clearSession();
          // Don't redirect automatically - let the auth store handle it
        }
        return Promise.reject(error);
      }
    );
  }

  setSessionToken(token: string) {
    this.sessionToken = token;
    localStorage.setItem('central_session_token', token);
  }

  getSessionToken(): string | null {
    if (!this.sessionToken) {
      this.sessionToken = localStorage.getItem('central_session_token');
    }
    return this.sessionToken;
  }

  clearSession() {
    this.sessionToken = null;
    localStorage.removeItem('central_session_token');
  }

  isAuthenticated(): boolean {
    return !!this.getSessionToken();
  }

  // Auth - Google OAuth
  async loginWithGoogle(credential: string): Promise<{ authenticated: boolean; email: string; session_token: string; expires_in: number; mode: string }> {
    const { data } = await this.client.post<{ authenticated: boolean; email: string; session_token: string; expires_in: number; mode: string }>(
      '/auth/session',
      credential,
      { headers: { 'Content-Type': 'text/plain' } }
    );
    this.setSessionToken(data.session_token);
    return data;
  }

  async getCurrentUser(): Promise<{ authenticated: boolean; email: string; mode: string }> {
    const { data } = await this.client.get<{ authenticated: boolean; email: string; mode: string }>('/auth/me');
    return data;
  }

  async logout(): Promise<void> {
    await this.client.post('/auth/logout');
    this.clearSession();
  }

  // Health
  async health(): Promise<HealthResponse> {
    const { data } = await this.client.get<HealthResponse>('/health');
    return data;
  }

  // Catalog
  async getCatalog(includeInactive = false): Promise<CatalogProjection> {
    const { data } = await this.client.get<CatalogProjection>('/catalogo', {
      params: { incluir_inativos: includeInactive },
    });
    return data;
  }

  // Operations
  async getOperations(): Promise<OperationsResponse> {
    const { data } = await this.client.get<OperationsResponse>('/operacoes');
    return data;
  }

  // Jobs
  async getJobs(): Promise<JobResponse[]> {
    const { data } = await this.client.get<JobResponse[]>('/jobs');
    return data;
  }

  async getJob(jobId: string): Promise<JobResponse> {
    const { data } = await this.client.get<JobResponse>(`/jobs/${jobId}`);
    return data;
  }

  async acknowledgeJob(jobId: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(`/jobs/${jobId}/reconhecer-interrupcao`, {
      confirm: true,
    });
    return data;
  }

  // Disciplinas
  async createCollection(name: string, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/disciplinas',
      { name },
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async getCollection(collectionId: string): Promise<Collection> {
    const { data } = await this.client.get<Collection>(`/disciplinas/${collectionId}`);
    return data;
  }

  // Notebooks
  async createNotebook(collectionId: string, name: string, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      `/disciplinas/${collectionId}/notebooks`,
      { name },
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  // Fontes
  async refreshSources(collectionId: string, notebookId: string, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      `/disciplinas/${collectionId}/notebooks/${notebookId}/fontes/consultar`,
      {},
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  // Artefatos
  async refreshArtifacts(collectionId: string, notebookId: string, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      `/disciplinas/${collectionId}/notebooks/${notebookId}/artefatos/consultar`,
      {},
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  // Upload
  async uploadPdf(
    collectionId: string,
    notebookId: string,
    file: File,
    titulo?: string,
    idempotencyKey?: string
  ): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append('arquivo', file);
    if (titulo) {
      formData.append('titulo', titulo);
    }

    const { data } = await this.client.post<UploadResponse>(
      `/disciplinas/${collectionId}/notebooks/${notebookId}/upload`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
      }
    );
    return data;
  }

  // Geração
  async generate(
    collectionId: string,
    notebookId: string,
    tipos: GenerationRequest['tipos'],
    fontes: GenerationRequest['fontes'],
    idempotencyKey?: string
  ): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      `/disciplinas/${collectionId}/notebooks/${notebookId}/gerar`,
      { tipos, fontes },
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  // Conteúdo
  async getContent(
    collectionId: string,
    notebookId: string,
    generationId: string,
    kind: 'quiz' | 'flashcards' | 'report'
  ): Promise<Blob> {
    const { data } = await this.client.get(
      `/conteudo/${collectionId}/${notebookId}/${generationId}/${kind}`,
      { responseType: 'blob' }
    );
    return data;
  }

  // Gerenciamento
  async rename(body: RenameRequest, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/renomear',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async move(body: MoveRequest, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/mover',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async archive(body: { tipo: string; collection_id: string; notebook_id?: string; item_id?: string }, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/arquivar',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async restore(body: { tipo: string; collection_id: string; notebook_id?: string; item_id?: string }, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/restaurar',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async deletePreview(body: DeletePreviewRequest, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/exclusoes/previa',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  async deleteConfirm(body: DeleteConfirmRequest, idempotencyKey?: string): Promise<JobResponse> {
    const { data } = await this.client.post<JobResponse>(
      '/exclusoes/confirmar',
      body,
      { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined }
    );
    return data;
  }

  // Integrações
  async getIntegrations(): Promise<{ drive: string; notebooklm: string; ready: boolean }> {
    const { data } = await this.client.get<{ drive: string; notebooklm: string; ready: boolean }>('/integracoes');
    return data;
  }
}

export const api = new ApiClient();