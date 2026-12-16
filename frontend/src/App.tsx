import {useCallback,useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,BookOpen,CalendarDays,ChevronLeft,ChevronRight,ClipboardList,FileText,FolderOpen,GraduationCap,Home,Layers3,LogOut,RefreshCw,Search,ShieldCheck,X,LibraryBig,NotebookPen} from 'lucide-react'
import {Session,errorMessage} from './api'
import {LabSession,labUrl,realMode} from './lab'
import {Management} from './Management'
import {loadGoogle,renderGoogle,disableAutoSelect} from './google'
import {kindLabel,materialsOf,matches,type Catalog,type Collection,type Notebook,type Material,type Kind} from './catalog'
import {demoCatalog,demoContent} from './demo'
import {QuizStudy,CardStudy} from './Study'
import {parseQuiz,parseCards} from './study'

const demo=import.meta.env.DEV && new URLSearchParams(location.search).get('demo')==='1'
const nav=[{id:'home',label:'Início',icon:Home},{id:'disciplines',label:'Disciplinas',icon:LibraryBig},{id:'materials',label:'Materiais',icon:FolderOpen}] as const
type Page=typeof nav[number]['id']
const icons={quiz:ClipboardList,flashcards:Layers3,report:FileText}
const labSession=labUrl?new LabSession(labUrl,undefined,realMode?'real-study-cloud':'synthetic-write-lab'):null
const session=labSession??new Session()
const today=new Date()
const dateLabel=today.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})
const count=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural)

function Brand(){return <div className="brand"><div className="brand-icon"><GraduationCap size={26}/></div><div>Central<span> de Estudos</span></div></div>}
function GoogleButton({onCredential}:{onCredential:(c:string)=>void}){
 const el=useRef<HTMLDivElement>(null);const [error,setError]=useState(false)
 useEffect(()=>{let active=true;loadGoogle().then(g=>{if(active&&el.current)renderGoogle(g,el.current,onCredential)}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[onCredential])
 return <><div className="google-button" ref={el} />{error&&<p className="error" role="alert">Não foi possível carregar o login. Atualize a página.</p>}</>
}
function Calendar(){
 const [month,setMonth]=useState(new Date(today.getFullYear(),today.getMonth(),1))
 const start=(month.getDay()+6)%7,days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
 const current=month.getMonth()===today.getMonth()&&month.getFullYear()===today.getFullYear()
 return <section className="calendar"><div className="section-head"><h2>Calendário</h2><CalendarDays size={19}/></div><div className="month"><button className="icon-btn" aria-label="Mês anterior" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={18}/></button><strong>{month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</strong><button className="icon-btn" aria-label="Próximo mês" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={18}/></button></div><div className="calendar-grid" aria-label={month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}>{['S','T','Q','Q','S','S','D'].map((v,i)=><span className="weekday" key={'w'+i}>{v}</span>)}{Array.from({length:start},(_,i)=><span key={'b'+i}/>)}{Array.from({length:days},(_,i)=><span key={i} className={current&&i+1===today.getDate()?'today':''} aria-current={current&&i+1===today.getDate()?'date':undefined}>{i+1}</span>)}</div></section>
}
function Empty({children}:{children:React.ReactNode}){return <div className="empty"><BookOpen size={24}/><p>{children}</p></div>}
function MaterialRow({m,open}:{m:Material;open:(m:Material)=>void}){
 const Icon=icons[m.kind]
 return <button className="material-row" onClick={()=>open(m)}><span className={'format-icon '+m.kind}><Icon size={20}/></span><span className="material-title"><strong>{m.output.title||kindLabel[m.kind]}</strong><span>{m.notebook.title} · {m.collection.name}</span></span><span className="material-kind">{kindLabel[m.kind]}</span><ChevronRight size={18}/></button>
}
function DisciplineCard({c,index,open}:{c:Collection;index:number;open:(c:Collection)=>void}){
 const total=materialsOf([c]).length
 return <button className={'discipline-card tone-'+index%3} onClick={()=>open(c)}><span className="discipline-icon"><BookOpen size={25}/></span><span className="discipline-name">{c.name}</span><span className="discipline-meta">{count(c.notebooks.length,'notebook','notebooks')} · {count(total,'material','materiais')}</span><span className="discipline-arrow" aria-hidden="true"><ArrowRight size={21}/></span></button>
}
function TextContent({data,kind}:{data:unknown,kind:Kind}){
 if(kind==='report'&&typeof data==='string')return <article className="report-text">{data}</article>
 const quiz=kind==='quiz'?parseQuiz(data):null
 const cards=kind==='flashcards'?parseCards(data):null
 if(quiz)return <QuizStudy questions={quiz}/>
 if(cards)return <CardStudy cards={cards}/>
 const obj=data && typeof data==='object'?data as Record<string,unknown>:null
 if(kind==='quiz'&&Array.isArray(obj?.questions))return <div className="question-list"><p className="study-muted">Modo de leitura: o gabarito não está completo ou este formato não é compatível com o simulado interativo.</p>{obj.questions.map((q,i)=>{const v=q as {question?:unknown;answerOptions?:unknown};return <article className="question" key={i}><h3>{i+1}. {typeof v?.question==='string'?v.question:'Questão sem texto'}</h3>{Array.isArray(v?.answerOptions)&&<ul>{v.answerOptions.map((o,j)=><li key={j}>{typeof o?.text==='string'?o.text:'Alternativa sem texto'}</li>)}</ul>}</article>})}</div>
 if(kind==='flashcards'&&Array.isArray(obj?.cards))return <div className="question-list"><p className="study-muted">Modo de leitura: formato de cartão não compatível com a revisão interativa.</p>{obj.cards.map((c,i)=>{const v=c as {front?:unknown;back?:unknown};const read=(s:unknown)=>{
   if(typeof s==='string')return s
   if(s&&typeof s==='object'&&'flashcardContentBlock' in s&&Array.isArray(s.flashcardContentBlock)) return s.flashcardContentBlock.map(b=>typeof b?.content==='string'?b.content:'').filter(Boolean).join(' ')
   return JSON.stringify(s,null,2)||''
 };return <details className="question" key={i}><summary>Cartão {i+1}: {read(v?.front)}</summary><p>{read(v?.back)}</p></details>})}</div>
 return <pre className="report-text">{JSON.stringify(data,null,2)}</pre>
}
export function App(){
 const [user,setUser]=useState(demo?{email:'demo@example.invalid'}:null)
 const [catalog,setCatalog]=useState<Catalog|null>(demo?demoCatalog:null)
 const [page,setPage]=useState<Page>('home'),[collection,setCollection]=useState<Collection|null>(null),[notebook,setNotebook]=useState<Notebook|null>(null)
 const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [material,setMaterial]=useState<Material|null>(null),[content,setContent]=useState<unknown>(null),[reading,setReading]=useState(false),[readerError,setReaderError]=useState('')
 const [filter,setFilter]=useState<Kind|'all'>('all')
 const epoch=useRef(0);const request=useRef<AbortController|null>(null)
 const clear=useCallback(()=>{epoch.current++;request.current?.abort();session.logout();disableAutoSelect();setUser(null);setCatalog(null);setMaterial(null);setContent(null);setCollection(null);setNotebook(null);setQuery('');setPage('home');setBusy(false);setReading(false);setError('')},[])
 const login=useCallback(async(credential:string)=>{
   const n=++epoch.current;setBusy(true);setError('')
   try{const identity=await session.login(credential);if(n!==epoch.current)return;setUser({email:identity.email});const received=await session.catalog();if(n===epoch.current)setCatalog(received)}
   catch(e){if(n===epoch.current){if(!session.signedIn){setUser(null);setCatalog(null)}setError(errorMessage(e))}}
   finally{if(n===epoch.current)setBusy(false)}
 },[])
 const reload=async()=>{if(demo)return;const n=epoch.current;setBusy(true);setError('');try{const received=await session.catalog();if(n===epoch.current){setCatalog(received);setCollection(null);setNotebook(null)}}catch(e){if(n===epoch.current){if(!session.signedIn){clear();setError(errorMessage(e))}else setError(errorMessage(e))}}finally{if(n===epoch.current)setBusy(false)}}
 const navigate=(p:Page)=>{request.current?.abort();setMaterial(null);setContent(null);setCollection(null);setNotebook(null);setQuery('');setPage(p);setFilter('all')}
 const openCollection=(c:Collection)=>{navigate('disciplines');setCollection(c)}
 const openMaterial=async(m:Material)=>{
   request.current?.abort();const ctrl=new AbortController();request.current=ctrl;const n=epoch.current
   setMaterial(m);setContent(null);setReaderError('');setReading(true)
   try{if(demo){setContent(demoContent[m.kind]);return}
     const result=await session.content(m,ctrl.signal);if(!ctrl.signal.aborted&&n===epoch.current)setContent(result)}
   catch(e){if(!ctrl.signal.aborted&&n===epoch.current){if(!session.signedIn){clear();setError(errorMessage(e))}else setReaderError(errorMessage(e))}}
   finally{if(!ctrl.signal.aborted&&n===epoch.current)setReading(false)}
 }
 const closeReader=()=>{request.current?.abort();setMaterial(null);setContent(null);setReading(false)}
 const all=catalog?.collections??[],materials=materialsOf(all),notebooks=all.flatMap(c=>c.notebooks)
 const collections=all.filter(c=>matches(query,c.name,...c.notebooks.flatMap(n=>[n.title,...n.sources.map(s=>s.title),...n.generations.flatMap(g=>Object.values(g.outputs).map(o=>o?.title??''))])))
 const filteredMaterials=materials.filter(m=>(filter==='all'||filter===m.kind)&&matches(query,m.collection.name,m.notebook.title,kindLabel[m.kind],m.output.title??''))
 const visibleMaterials=collection?filteredMaterials.filter(m=>m.collection.id===collection.id&&(!notebook||m.notebook.id===notebook.id)):filteredMaterials
 if(!user)return <main className="login-page"><section className="login-art"><Brand/><div className="login-pitch"><div className="login-graphic"><BookOpen size={56}/></div><h1>Seu estudo,<br/> no seu ritmo.</h1><p>Disciplinas, materiais e revisões em um só lugar.</p></div><span>Central de Estudos · Biblioteca pessoal</span></section><section className="login-side"><div className="login-box"><Brand/><h1>Bem-vinda! </h1><p>Entre com sua conta Google de estudos para acessar a biblioteca.</p><GoogleButton onCredential={login}/>{busy&&<p aria-live="polite">Verificando sua conta…</p>}{error&&<p role="alert" className="error">{error}</p>}<div className="login-note"><ShieldCheck size={19}/><span>{realMode?'Acesso privado à biblioteca de estudos.':labSession?'Laboratório de escrita com dados fictícios.':'Prévia segura: somente leitura, sem materiais reais.'}</span></div></div></section></main>
 return <div className="shell"><aside className="sidebar"><Brand/><nav aria-label="Navegação principal">{nav.map(({id,label,icon:Icon})=><button key={id} aria-label={label} aria-current={page===id?'page':undefined} className={page===id?'nav active':'nav'} onClick={()=>navigate(id)}><Icon size={21}/><span>{label}</span></button>)}</nav><div className="side-bottom"><div className="preview-note"><ShieldCheck size={18}/><span>{demo?'Demonstração local':realMode?'Biblioteca privada':labSession?'Laboratório sintético':'Prévia de leitura'}</span></div><button className="nav logout" aria-label="Sair" onClick={clear}><LogOut size={21}/><span>Sair</span></button></div></aside>
 <main className="main"><header className="topbar"><div className="search"><Search size={20}/><input value={query} onChange={e=>{setQuery(e.target.value);if(page==='home')setPage('disciplines');setCollection(null);setNotebook(null);closeReader()}} placeholder="Buscar disciplinas e materiais" aria-label="Buscar disciplinas e materiais"/>{query&&<button className="icon-btn" aria-label="Limpar busca" onClick={()=>setQuery('')}><X size={17}/></button>}</div><div className="top-actions"><button className="icon-btn reload" title="Atualizar catálogo" aria-label="Atualizar catálogo" onClick={reload} disabled={busy||demo}><RefreshCw size={20}/></button><button className="mobile-logout icon-btn" title="Sair" aria-label="Sair" onClick={clear}><LogOut size={20}/></button></div></header>
 {error&&<div className="alert" role="alert"><span>{error}</span><button className="secondary-btn" onClick={reload}>Tentar novamente</button></div>}
 {!catalog&&!error&&<div className="skeleton" role="status">Carregando sua biblioteca…</div>}
 {catalog&&<>{labSession&&!demo&&<Management session={labSession} collections={all} collection={collection} notebook={notebook} materials={materials} refresh={reload}/>} {page==='home'&&<><div className="welcome"><div><div className="date">{dateLabel}</div><h1>Olá, Júlia!</h1><p>Que tal retomar os estudos?</p></div></div><section className="hero"><div><h2>Sua biblioteca de estudos</h2><p>Encontre os materiais organizados por disciplina e continue de onde preferir.</p><button className="hero-btn" onClick={()=>navigate('disciplines')}>Explorar disciplinas <ArrowRight size={18}/></button></div><div className="hero-art" aria-hidden="true"><BookOpen size={100} strokeWidth={1.1}/><div className="hero-dot"/></div></section><div className="summary-strip"><div><LibraryBig size={22}/><span><strong>{all.length}</strong> {count(all.length,'disciplina','disciplinas').replace(/^\d+ /,'')}</span></div><div><NotebookPen size={22}/><span><strong>{notebooks.length}</strong> {count(notebooks.length,'notebook','notebooks').replace(/^\d+ /,'')}</span></div><div><FileText size={22}/><span><strong>{materials.length}</strong> {count(materials.length,'material','materiais').replace(/^\d+ /,'')}</span></div></div></>}
 {page!=='materials'&& !collection&&<section className="library-section"><div className="section-head"><h2>{page==='home'?'Minhas disciplinas':'Disciplinas'}</h2>{page==='home'&&<button className="text-btn" onClick={()=>navigate('disciplines')}>Ver todas <ChevronRight size={16}/></button>}</div>{collections.length?<div className="discipline-grid">{collections.map((c,i)=><DisciplineCard key={c.id} c={c} index={i} open={openCollection}/>)}</div>:<Empty>{query?'Nenhuma disciplina encontrada para sua busca.':'Nenhuma disciplina disponível.'}</Empty>}</section>}
 {collection&&<section className="collection-section"><button className="back text-btn" onClick={()=>notebook?setNotebook(null):navigate('disciplines')}><ArrowLeft size={18}/>{notebook?collection.name:'Todas as disciplinas'}</button><h1>{notebook?notebook.title:collection.name}</h1>{!notebook?<><h2 className="subheading">Notebooks</h2>{collection.notebooks.length?<div className="list">{collection.notebooks.map(n=><button className="material-row" key={n.id} onClick={()=>setNotebook(n)}><span className="format-icon"><NotebookPen size={20}/></span><span className="material-title"><strong>{n.title}</strong><span>{count(n.sources.length,'fonte','fontes')} · {count(materialsOf([{...collection,notebooks:[n]}]).length,'material','materiais')}</span></span><ChevronRight size={19}/></button>)}</div>:<Empty>Nenhum notebook nesta disciplina.</Empty>}</>:<><h2 className="subheading">Fontes</h2>{notebook.sources.length?<div className="list">{notebook.sources.map(s=><div className="source-row" key={s.id}><FileText size={19}/><span>{s.title}</span><small>{s.status==='ready'?'Disponível':s.status||'Fonte registrada'}</small></div>)}</div>:<Empty>Nenhuma fonte listada.</Empty>}</>}</section>}
 <section className="library-section"><div className="section-head"><h2>{page==='home'?'Materiais disponíveis':'Materiais'}</h2>{page==='home'&&<button className="text-btn" onClick={()=>navigate('materials')}>Ver todos <ChevronRight size={16}/></button>}</div>{page!=='home'&&<div className="filters" aria-label="Filtrar por tipo">{(['all','quiz','flashcards','report'] as const).map(k=><button key={k} className={filter===k?'filter selected':'filter'} onClick={()=>setFilter(k)} aria-pressed={filter===k}>{k==='all'?'Todos':kindLabel[k]}</button>)}</div>}{visibleMaterials.length?<div className="list">{(page==='home'?visibleMaterials.slice(0,5):visibleMaterials).map(m=><MaterialRow key={m.collection.id+m.notebook.id+m.generation.id+m.kind} m={m} open={openMaterial}/>)}</div>:<Empty>{query?'Nenhum material corresponde à busca.':'Ainda não há materiais disponíveis neste recorte.'}</Empty>}</section></>}
 </main><aside className="right-panel"><div className="profile"><div className="avatar">{demo?'D':'J'}</div><div><strong>{demo?'Demonstração':'Estudos Júlia'}</strong><small>{demo?'Dados fictícios':'Conta Google autorizada'}</small></div></div><Calendar/><div className="right-status"><h2>Lembretes</h2><p>Não há agenda ou lembretes sincronizados nesta prévia.</p></div><div className="right-status safe"><ShieldCheck size={20}/><div><strong>{realMode?'Central de Estudos':labSession?'Laboratório de escrita':'Modo de leitura'}</strong><p>{realMode?'Os materiais são privados; as integrações exigem autorização.':labSession?'Operações fictícias, sem Drive ou NotebookLM.':demo?'Dados ilustrativos, sem conexão ao Neon.':'Biblioteca sintética. Nenhum dado real ou operação de escrita.'}</p></div></div></aside>
 {material&&<Reader material={material} content={content} reading={reading} error={readerError} close={closeReader} retry={()=>openMaterial(material)}/>}
 </div>
}
function Reader({material,content,reading,error,close,retry}:{material:Material;content:unknown;reading:boolean;error:string;close:()=>void;retry:()=>void}){
 const dlg=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=dlg.current;d?.showModal();return()=>{d?.close()}},[])
 return <dialog ref={dlg} className="reader" onCancel={e=>{e.preventDefault();close()}}><header><div><small>{material.notebook.title}</small><h2>{kindLabel[material.kind]}</h2></div><button className="icon-btn" aria-label="Fechar material" onClick={close}><X size={24}/></button></header><div className="reader-content"><p className="notice">{realMode?'Validação científica pendente. Confira o conteúdo nas fontes.':labSession?'Material fictício de homologação.':'Leitura de homologação. Validação científica pendente.'}</p>{reading?<p role="status">Abrindo material…</p>:error?<div role="alert">{error} <button className="secondary-btn" onClick={retry}>Tentar novamente</button></div>:content!==null?<TextContent key={material.collection.id+material.notebook.id+material.generation.id+material.kind} data={content} kind={material.kind}/>:null}</div></dialog>
}

