import {validWorkspacePage,type Workspace} from './workspace';
import {validHistoryRecord,type HistoryPage,type HistoryRecord} from './history';
import { isCatalog, type Material } from './catalog.ts'
export const CLIENT_ID = '762156893514-1qkphqrnk6ia3o6q4lf8ea89fglc59ub.apps.googleusercontent.com'
export class ApiError extends Error { readonly status?: number; constructor(message: string, status?: number) { super(message); this.status = status } }
export function errorMessage(e: unknown) {
  if (e instanceof ApiError && e.status === 401) return 'Sua identificação expirou ou foi rejeitada. Entre novamente.'
  if (e instanceof ApiError && e.status === 403) return 'Esta conta ou origem não está autorizada.'
  if (e instanceof ApiError && e.status === 503) return 'Serviço temporariamente indisponível. Tente novamente.'
  if (e instanceof ApiError && e.status === 404) return 'Material não encontrado.'
  return 'Não foi possível conectar ou ler os dados. Confira a conexão e tente novamente.'
}
// LabSession for cloud backend with POST /auth/session flow
export const labUrl = 'https://central-estudos-real.onrender.com'
export const realMode = import.meta.env?.VITE_CENTRAL_REAL_MODE !== '0'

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
  async history():Promise<HistoryRecord[]> {
    const records:HistoryRecord[]=[];let after=0;
    for(let page=0;page<100;page++){
      const v=await this.#protected('/estudo/historico?limit=200&after='+after) as HistoryPage;
      if(!v||!Array.isArray(v.records)||!v.records.every(validHistoryRecord))throw new ApiError('Histórico inválido');
      records.push(...v.records);
      if(v.next===null)return records;
      if(!Number.isSafeInteger(v.next)||v.next<=after)throw new ApiError('Paginação inválida');
      after=v.next;
    }
    throw new ApiError('Histórico acima do limite de leitura');
  }
  async saveHistory(record:HistoryRecord) {
    const res=await this.#protected('/estudo/historico',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':record.session.id},body:JSON.stringify(record)});
    if(res?.saved!==true||res.id!==record.session.id)throw new ApiError('Gravação não confirmada');
  }
  async calendarToken() {return this.#protected("/calendar/token") as Promise<{status:string;access_token?:string;expires_in?:number}>}
  async calendarConnect(code:string) {return this.#protected("/calendar/connect",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({code})}) as Promise<{status:string;access_token?:string;expires_in?:number}>}
  async calendarDisconnect() {return this.#protected("/calendar/disconnect",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:""})}
  async workspace() {
    const v=await this.#protected('/estudo/espaco');
    if(!validWorkspacePage(v))throw new ApiError('Espaço de trabalho inválido');
    return v;
  }
  async saveWorkspace(revision:number,workspace:Workspace) {
    const v=await this.#protected('/estudo/espaco',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'workspace-'+revision},body:JSON.stringify({revision,workspace})});
    if(v?.revision!==revision+1)throw new ApiError('Gravação não confirmada');
    return v.revision as number;
  }
  async job(id: string) { if (!/^[a-fA-F0-9-]{36}$/.test(id)) throw new Error('Job inválido'); return this.#protected('/jobs/' + id) as Promise<Job> }
}

export const session = new LabSession(labUrl, undefined, 'real-study-cloud');
