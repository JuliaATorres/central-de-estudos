import {useEffect,useRef,useState} from 'react'
import type {Collection,Notebook,Kind,Material} from './catalog'
import {LabSession,type Job,type IntegrationStatus} from './api'
import {errorMessage} from './api'

type Props={session:LabSession;collections:Collection[];collection:Collection|null;notebook:Notebook|null;materials:Material[];refresh:()=>Promise<void>}
export function Management({session,collections,collection,notebook,materials,refresh}:Props){
 const real=session.mode==='real-study-cloud';const [integrations,setIntegrations]=useState<IntegrationStatus|null>(null),[checking,setChecking]=useState(false)
 const check=async()=>{setChecking(true);setError('');try{setIntegrations(await session.integrationStatus())}catch(e){setIntegrations(null);setError(errorMessage(e))}finally{setChecking(false)}}
 const [action,setAction]=useState('create'),[name,setName]=useState(''),[pdf,setPdf]=useState<File|null>(null),[kinds,setKinds]=useState<Kind[]>(['quiz']),[sources,setSources]=useState<string[]>([]),[item,setItem]=useState(''),[dest,setDest]=useState(''),[job,setJob]=useState<Job|null>(null),[error,setError]=useState(''),[pending,setPending]=useState(false)
 const [archived,setArchived]=useState<{label:string;body:Record<string,unknown>}[]>([]);const [restoreIndex,setRestoreIndex]=useState('');
 const loadArchived=async()=>{try{const data=await session.inactiveCatalog();const rows:{label:string;body:Record<string,unknown>}[]=[];for(const c of data.collections){const cb={collection_id:c.id};const ca=c as Collection&{archived?:boolean;deleted?:boolean};if(ca.archived&&!ca.deleted)rows.push({label:c.name,body:{tipo:'disciplina',...cb}});for(const n of c.notebooks){const nb={...cb,notebook_id:n.id};const na=n as Notebook&{archived?:boolean;deleted?:boolean};if(na.archived&&!na.deleted)rows.push({label:n.title,body:{tipo:'notebook',...nb}});for(const src of n.sources){const a=src as typeof src&{archived?:boolean;deleted?:boolean};if(a.archived&&!a.deleted)rows.push({label:src.title,body:{tipo:'pdf',...nb,item_id:src.id}})}for(const g of n.generations)for(const o of Object.values(g.outputs)){const a=o as typeof o&{archived?:boolean;deleted?:boolean};if(a?.archived&&!a.deleted&&a.artifact_id)rows.push({label:a.title||'Material',body:{tipo:'artefato',...nb,item_id:a.artifact_id}})}}};setArchived(rows);setRestoreIndex('')}catch(e){setError(errorMessage(e))}}
 const [preview,setPreview]=useState<{body:Record<string,unknown>;code:string;impact:unknown}|null>(null);const alive=useRef(true);const key=useRef<string|null>(null);const lastSubmission=useRef<{path:string;body:Record<string,unknown>|FormData}|null>(null)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 useEffect(()=>{setAction(notebook?'upload':'create');setName('');setPdf(null);setSources([]);setItem('');setDest('');setPreview(null)},[collection?.id,notebook?.id])
 const base=collection?`/disciplinas/${collection.id}`:'';const nb=notebook?`${base}/notebooks/${notebook.id}`:''
 const selection=()=>{
  const body:Record<string,unknown>={tipo:notebook?'notebook':'disciplina',collection_id:collection?.id};if(notebook)body.notebook_id=notebook.id
  if(item&&notebook){const [kind,id]=item.split(':');body.tipo=kind;body.item_id=id}return body
 }
 const run=async(path:string,body:Record<string,unknown>|FormData,repeat=false)=>{
  if(pending)return;setPending(true);setError('');setJob(null);if(!repeat){key.current=crypto.randomUUID();lastSubmission.current={path,body}}
  try{let j=await session.submit(path,body,key.current!);if(!alive.current)return;setJob(j)
   for(let i=0;i<150&&['queued','running'].includes(j.status);i++){await new Promise(r=>setTimeout(r,2000));if(!alive.current||!session.signedIn)return;j=await session.job(j.id);setJob(j)}
   if(j.status==='completed'){key.current=null;lastSubmission.current=null;if(path==='/exclusoes/previa'&&typeof j.result?.codigo_confirmacao==='string')setPreview({body:body as Record<string,unknown>,code:j.result.codigo_confirmacao,impact:j.result.impact});else{setPreview(null);await refresh()}}
   else if(j.status==='interrupted'||j.status==='failed'){key.current=null;lastSubmission.current=null;setError('Operação interrompida. Não repita antes de conferir o estado.')}
   else setError('A operação pode continuar no servidor. Consulte o mesmo job, sem criar outro.')
  }catch(e){if(alive.current)setError(errorMessage(e)+' Confira o estado antes de repetir.')}finally{if(alive.current)setPending(false)}
 }
 const submit=()=>{
  if(action==='create')return run(collection?`${base}/notebooks`:'/disciplinas',{name})
  if(action==='upload'&&pdf){const f=new FormData();f.append('arquivo',pdf);if(name.trim())f.append('titulo',name);return run(`${nb}/upload`,f)}
  if(action==='generate')return run(`${nb}/gerar`,{tipos:kinds,fontes:sources})
  if(action==='move'&&dest)return run('/mover',{collection_id:collection?.id,notebook_id:notebook?.id,destino_collection_id:dest})
  if(action==='rename')return run('/renomear',{...selection(),novo_nome:name})
  if(action==='archive')return run('/arquivar',selection())
  if(action==='delete')return run('/exclusoes/previa',selection())
 }
 const connection=real&&<div><button className="secondary-btn" onClick={()=>void check()} disabled={checking||pending}>{checking?'Verificando integrações…':'Verificar conexão com NotebookLM e Drive'}</button>{integrations&&<p role="status">Drive: {integrations.drive==='connected'?'conectado':'requer autorização'} · NotebookLM: {integrations.notebooklm==='connected'?'conectado':'requer autorização'}</p>}</div>
 if(real&&!integrations?.ready)return <section className="question"><h2>Conectar serviços</h2>{connection}{error&&<p role="alert">{error}</p>}</section>
 return <section className="question" aria-label="Gerenciamento"><h2>{real?'Gerenciamento':'Gerenciamento de teste'}</h2>{real?connection:<p>Somente dados fictícios. Não envia PDFs ao Drive ou ao NotebookLM.</p>}
 <form onSubmit={e=>{e.preventDefault();void submit()}}><label>Operação <select value={action} disabled={pending} onChange={e=>{setAction(e.target.value);setPreview(null);setItem('')}}><option value="create">{collection?'Criar notebook':'Criar disciplina'}</option>{notebook&&<><option value="upload">{real?'Adicionar PDF':'Adicionar PDF fictício'}</option><option value="generate">{real?'Gerar materiais':'Gerar materiais fictícios'}</option><option value="move">Mover notebook</option></>}{collection&&<><option value="rename">Renomear</option><option value="archive">Arquivar</option><option value="delete">Prévia da exclusão</option></>}</select></label>
 {notebook&&['rename','archive','delete'].includes(action)&&<label>Item <select value={item} onChange={e=>setItem(e.target.value)}><option value="">Notebook atual</option>{notebook.sources.map(src=><option key={src.id} value={'pdf:'+src.id}>{src.title}</option>)}{materials.filter(m=>m.notebook.id===notebook.id&&m.output.artifact_id).map(m=><option key={m.output.artifact_id} value={'artefato:'+m.output.artifact_id}>{m.output.title||m.kind}</option>)}</select></label>}
 {['create','rename','upload'].includes(action)&&<label>{action==='upload'?'Nome opcional':'Nome'} <input value={name} maxLength={180} required={action!=='upload'} onChange={e=>setName(e.target.value)}/></label>}
 {action==='upload'&&<label>{real?'PDF':'PDF de teste'} <input type="file" accept="application/pdf,.pdf" required onChange={e=>setPdf(e.target.files?.[0]??null)}/></label>}
 {action==='generate'&&<fieldset><legend>Recursos</legend>{(['quiz','flashcards','report'] as Kind[]).map(k=><label key={k}><input type="checkbox" checked={kinds.includes(k)} onChange={e=>setKinds(e.target.checked?[...kinds,k]:kinds.filter(x=>x!==k))}/>{{quiz:'Questões',flashcards:'Flashcards',report:'Resumo'}[k]}</label>)}<legend>Fontes (vazio = todas)</legend>{notebook?.sources.map(s=><label key={s.id}><input type="checkbox" checked={sources.includes(s.id)} onChange={e=>setSources(e.target.checked?[...sources,s.id]:sources.filter(x=>x!==s.id))}/>{s.title}</label>)}</fieldset>}
 {action==='move'&&<label>Destino <select required value={dest} onChange={e=>setDest(e.target.value)}><option value="">Selecione…</option>{collections.filter(c=>c.id!==collection?.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
 <button className="secondary-btn" disabled={pending||(action==='generate'&&!kinds.length)||!!lastSubmission.current}>{real?'Executar':'Executar teste'}</button></form>
 {job&&<p role="status">Operação: {job.status} · {job.id.slice(0,8)}</p>}{error&&<p role="alert">{error}</p>}{lastSubmission.current&&!pending&&<button className="secondary-btn" onClick={()=>{const last=lastSubmission.current;if(last)void run(last.path,last.body,true)}}>Consultar/repetir mesma chave</button>}
 <div><button className="secondary-btn" disabled={pending} onClick={()=>void loadArchived()}>Consultar arquivados</button>{archived.length>0&&<><label>Restaurar <select value={restoreIndex} onChange={e=>setRestoreIndex(e.target.value)}><option value="">Selecione…</option>{archived.map((a,i)=><option key={i} value={String(i)}>{a.label}</option>)}</select></label><button className="secondary-btn" disabled={pending||restoreIndex===''} onClick={()=>{const a=archived[Number(restoreIndex)];if(a){void run('/restaurar',a.body);setArchived([]);setRestoreIndex('')}}}>{real?'Restaurar item':'Restaurar item fictício'}</button></>}</div>
 {preview&&<div><p>Prévia de impacto: {JSON.stringify(preview.impact)}</p><button className="secondary-btn" disabled={pending} onClick={()=>{if(window.confirm(real?'Confirmar exclusão real? Confira o impacto acima.':'Confirmar exclusão somente deste item fictício?'))void run('/exclusoes/confirmar',{...preview.body,codigo_confirmacao:preview.code})}}>{real?'Confirmar exclusão':'Confirmar exclusão do teste'}</button></div>}
 </section>
}

