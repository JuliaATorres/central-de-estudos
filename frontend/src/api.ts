import { isCatalog, type Material } from './catalog.ts'
export const CLIENT_ID = '762156893514-1qkphqrnk6ia3o6q4lf8ea89fglc59ub.apps.googleusercontent.com'
const DEFAULT_API = 'https://central-estudos-preview.onrender.com'
const API = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || DEFAULT_API
type Identity = { authenticated: true; email: string; subject: string }
export class ApiError extends Error { readonly status?: number; constructor(message: string, status?: number) { super(message); this.status = status } }
export function errorMessage(e: unknown) {
  if (e instanceof ApiError && e.status === 401) return 'Sua identificação expirou ou foi rejeitada. Entre novamente.'
  if (e instanceof ApiError && e.status === 403) return 'Esta conta ou origem não está autorizada.'
  if (e instanceof ApiError && e.status === 503) return 'Serviço temporariamente indisponível. Tente novamente.'
  if (e instanceof ApiError && e.status === 404) return 'Material não encontrado.'
  return 'Não foi possível conectar ou ler os dados. Confira a conexão e tente novamente.'
}
export class Session {
  #token: string | null = null
  #epoch = 0
  #fetch: typeof fetch
  #api: string
  constructor(fetcher = globalThis.fetch.bind(globalThis), apiBase?: string) { this.#fetch = fetcher; this.#api = apiBase || API }
  get signedIn() { return this.#token !== null }
  logout() { this.#epoch++; this.#token = null }
  async #request(path: string, credential: string, signal?: AbortSignal) {
    const fetcher = this.#fetch
    const r = await fetcher(this.#api + path, { method: 'GET', headers: { Authorization: 'Bearer ' + credential }, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal })
    if (!r.ok) throw new ApiError('Falha na API', r.status)
    return r
  }
  async login(credential: string) {
    this.logout()
    const epoch = this.#epoch
    if (typeof credential !== 'string' || credential.length > 8192 || !/^[-\w]+\.[-\w]+\.[-\w]+$/.test(credential)) throw new ApiError('Identificação inválida', 401)
    const r = await this.#request('/auth/me', credential)
    const identity = await r.json() as Identity
    if (epoch !== this.#epoch || identity.authenticated !== true || typeof identity.email !== 'string') throw new ApiError('Identificação inválida', 401)
    this.#token = credential
    return identity
  }
  async #read(path: string, signal?: AbortSignal) {
    if (!this.#token) throw new ApiError('Sessão indisponível', 401)
    const epoch = this.#epoch
    try {
      const r = await this.#request(path, this.#token, signal)
      const data = await (path.endsWith('/report') ? r.text() : r.json())
      if (epoch !== this.#epoch) throw new ApiError('Sessão encerrada', 401)
      return data as unknown
    } catch (e) {
      if (epoch === this.#epoch && e instanceof ApiError && (e.status === 401 || e.status === 403)) this.logout()
      throw e
    }
  }
  async catalog(signal?: AbortSignal) { const v = await this.#read('/catalogo', signal); if (!isCatalog(v)) throw new ApiError('Catálogo inválido'); return v }
  async content(m: Material, signal?: AbortSignal) {
    const components = [m.collection.id, m.notebook.id, m.generation.id, m.kind]
    if (components.some(v => !v || !/^[A-Za-z0-9_-]+$/.test(v)) || !['quiz', 'flashcards', 'report'].includes(m.kind)) throw new ApiError('Material inválido')
    return this.#read('/conteudo/' + components.map(encodeURIComponent).join('/'), signal)
  }
}

// LabSession for cloud backend with POST /auth/session flow
export const labUrl = import.meta.env?.VITE_CLOUD_LAB_URL as string | undefined
export const realMode = import.meta.env?.VITE_CENTRAL_REAL_MODE === '1'

export type IntegrationStatus = { drive: string; notebooklm: string; ready: boolean }
export type Job = { id: string; status: 'queued' | 'running' | 'completed' | 'interrupted' | 'failed'; result?: Record<string, unknown>; error?: { code?: string } }

export class LabSession {
  #token: string | null = null
  #epoch = 0
  #fetch: typeof fetch
  readonly base: string
  readonly mode: 'synthetic-write-lab' | 'real-study-cloud'
  constructor(base: string, fetcher = globalThis.fetch.bind(globalThis), mode: 'synthetic-write-lab' | 'real-study-cloud' = 'synthetic-write-lab') {
    const url = new URL(base); if (url.protocol !== 'https:' || url.origin !== base || !url.hostname.endsWith('.onrender.com')) throw new Error('Origem de laboratório inválida.')
    this.base = base; this.#fetch = fetcher; this.mode = mode
  }
  get signedIn() { return this.#token !== null }
  async #request(path: string, token: string, opts: RequestInit = {}) {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('..')) throw new Error('Caminho inválido')
    const headers = new Headers(opts.headers); headers.set('Authorization', 'Bearer ' + token)
    const r = await this.#fetch(this.base + path, { ...opts, headers, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' })
    if (!r.ok) throw new ApiError('Falha no laboratório', r.status); return r
  }
  async login(credential: string) {
    this.logout(); const n = this.#epoch
    if (!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(credential) || credential.length > 8192) throw new ApiError('Identificação inválida', 401)
    const r = await this.#request('/auth/session', credential, { method: 'POST', body: '' }); const v = await r.json()
    if (n !== this.#epoch || v.authenticated !== true || v.mode !== this.mode || typeof v.email !== 'string' || typeof v.session_token !== 'string') throw new ApiError('Identificação inválida', 401)
    this.#token = v.session_token; return { authenticated: true, email: v.email, subject: '' } as const
  }
  logout() { const token = this.#token; this.#epoch++; this.#token = null; if (token) void this.#request('/auth/logout', token, { method: 'POST', body: '' }).catch(() => {}) }
  async #protected(path: string, opts?: RequestInit) {
    if (!this.#token) throw new ApiError('Sessão indisponível', 401); const n = this.#epoch
    try { const r = await this.#request(path, this.#token, opts); const v = path.endsWith('/report') ? await r.text() : await r.json(); if (n !== this.#epoch) throw new ApiError('Sessão encerrada', 401); return v }
    catch (e) { if (n === this.#epoch && e instanceof ApiError && (e.status === 401 || e.status === 403)) this.logout(); throw e }
  }
  async catalog(signal?: AbortSignal) { const v = await this.#protected('/catalogo', { signal }); if (!isCatalog(v)) throw new ApiError('Catálogo inválido'); return v }
  async integrationStatus() { return this.#protected('/integracoes') as Promise<IntegrationStatus> }
  async inactiveCatalog() { const v = await this.#protected('/catalogo?incluir_inativos=true'); if (!isCatalog(v)) throw new ApiError('Catálogo inválido'); return v }
  async content(m: Material, signal?: AbortSignal) { const parts = [m.collection.id, m.notebook.id, m.generation.id, m.kind]; if (parts.some(x => !/^[-\w]+$/.test(x))) throw new Error('Material inválido'); return this.#protected('/conteudo/' + parts.join('/'), { signal }) }
  async submit(path: string, body: Record<string, unknown> | FormData, key: string) { const headers: Record<string, string> = { 'Idempotency-Key': key }; if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json'; const result = await this.#protected(path, { method: 'POST', headers, body: body instanceof FormData ? body : JSON.stringify(body) }); if (typeof result?.id !== 'string') throw new ApiError('Operação não confirmada'); return result as Job }
  async job(id: string) { if (!/^[a-fA-F0-9-]{36}$/.test(id)) throw new Error('Job inválido'); return this.#protected('/jobs/' + id) as Promise<Job> }
}

// Shared session instance (LabSession if labUrl configured, otherwise Session)
const labSession = labUrl ? new LabSession(labUrl, undefined, realMode ? 'real-study-cloud' : 'synthetic-write-lab') : null
export const session = labSession ?? new Session()