import {CLIENT_ID} from './api'
type Credential = {credential: string}
type GIS = {accounts:{id:{initialize(o:{client_id:string;callback:(r:Credential)=>void;ux_mode:'popup';auto_select:boolean}):void;renderButton(el:HTMLElement,o:{type:'standard';theme:'outline';size:'large';text:'signin_with';width:number;locale:string}):void;disableAutoSelect():void}}}
let loading:Promise<GIS>|undefined
export function loadGoogle():Promise<GIS>{
  const current=(window as Window & {google?:GIS}).google
  if(current)return Promise.resolve(current)
  if(!loading)loading=new Promise<GIS>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.async=true
    script.onload=()=>{const g=(window as Window & {google?:GIS}).google;g?resolve(g):reject(new Error('Google indisponível'))}
    script.onerror=()=>{script.remove();loading=undefined;reject(new Error('Google indisponível'))}
    document.head.append(script)
  })
  return loading
}
export function renderGoogle(g:GIS,el:HTMLElement,callback:(credential:string)=>void){
  g.accounts.id.initialize({client_id:CLIENT_ID,callback:r=>callback(r.credential),ux_mode:'popup',auto_select:false})
  el.replaceChildren()
  g.accounts.id.renderButton(el,{type:'standard',theme:'outline',size:'large',text:'signin_with',width:Math.min(320,Math.max(200,el.clientWidth)),locale:'pt-BR'})
}
export function disableAutoSelect(){(window as Window & {google?:GIS}).google?.accounts.id.disableAutoSelect()}
