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
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: getApiBase(),
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          this.clearToken();
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('central_token', token);
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem('central_token');
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('central_token');
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  // Auth
  async validateToken(): Promise<{ valid: boolean; message: string }> {
    const { data } = await this.client.get<{ valid: boolean; message: string }>('/auth/validate');
    return data;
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

  async deletePreview(body: RenameRequest, idempotencyKey?: string): Promise<JobResponse> {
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
}

export const api = new ApiClient();