import {isCatalog, type Material} from './catalog.ts'
export const CLIENT_ID = '762156893514-1qkphqrnk6ia3o6q4lf8ea89fglc59ub.apps.googleusercontent.com'
const DEFAULT_API = 'https://central-estudos-preview.onrender.com'
const API = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || DEFAULT_API
type Identity = {authenticated: true; email: string; subject: string}
export class ApiError extends Error {readonly status?:number;constructor(message:string,status?:number){super(message);this.status=status}}
export function errorMessage(e:unknown) {
  if (e instanceof ApiError && e.status===401) return 'Sua identificação expirou ou foi rejeitada. Entre novamente.'
  if (e instanceof ApiError && e.status===403) return 'Esta conta ou origem não está autorizada.'
  if (e instanceof ApiError && e.status===503) return 'Serviço temporariamente indisponível. Tente novamente.'
  if (e instanceof ApiError && e.status===404) return 'Material não encontrado.'
  return 'Não foi possível conectar ou ler os dados. Confira a conexão e tente novamente.'
}
export class Session {
  #token:string|null=null
  #epoch=0
  #fetch: typeof fetch
  #api: string
  constructor(fetcher=globalThis.fetch.bind(globalThis), apiBase?: string){this.#fetch=fetcher; this.#api=apiBase || API}
  get signedIn(){return this.#token!==null}
  logout(){this.#epoch++;this.#token=null}
  async #request(path:string,credential:string,signal?:AbortSignal) {
    const fetcher=this.#fetch
    const r=await fetcher(this.#api+path,{method:'GET',headers:{Authorization:'Bearer '+credential},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal})
    if(!r.ok) throw new ApiError('Falha na API',r.status)
    return r
  }
  async login(credential:string) {
    this.logout()
    const epoch=this.#epoch
    if(typeof credential!=='string'||credential.length>8192||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(credential)) throw new ApiError('Identificação inválida',401)
    const r=await this.#request('/auth/me',credential)
    const identity=await r.json() as Identity
    if(epoch!==this.#epoch||identity.authenticated!==true||typeof identity.email!=='string') throw new ApiError('Identificação inválida',401)
    this.#token=credential
    return identity
  }
  async #read(path:string,signal?:AbortSignal){
    if(!this.#token) throw new ApiError('Sessão indisponível',401)
    const epoch=this.#epoch
    try{
      const r=await this.#request(path,this.#token,signal)
      const data=await (path.endsWith('/report')?r.text():r.json())
      if(epoch!==this.#epoch)throw new ApiError('Sessão encerrada',401)
      return data as unknown
    }catch(e){
      if(epoch===this.#epoch&&e instanceof ApiError&&(e.status===401||e.status===403))this.logout()
      throw e
    }
  }
  async catalog(signal?:AbortSignal){const v=await this.#read('/catalogo',signal);if(!isCatalog(v))throw new ApiError('Catálogo inválido');return v}
  async content(m:Material,signal?:AbortSignal){
    const components=[m.collection.id,m.notebook.id,m.generation.id,m.kind]
    if(components.some(v=>!v||!/^[A-Za-z0-9_-]+$/.test(v))||!['quiz','flashcards','report'].includes(m.kind))throw new ApiError('Material inválido')
    return this.#read('/conteudo/'+components.map(encodeURIComponent).join('/'),signal)
  }
}