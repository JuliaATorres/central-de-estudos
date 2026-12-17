import { useCallback, useEffect, useRef, useState } from 'react'
import { 
  ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChevronLeft, ChevronRight, 
  ClipboardList, FileText, FolderOpen, GraduationCap, Home, Layers3, LogOut, 
  RefreshCw, Search, ShieldCheck, X, LibraryBig, NotebookPen 
} from 'lucide-react'
import { Session, errorMessage, LabSession, labUrl, realMode } from './api'
import { Management } from './Management'
import { loadGoogle, renderGoogle, disableAutoSelect } from './google'
import { kindLabel, materialsOf, matches, type Catalog, type Collection, type Notebook, type Material, type Kind } from './catalog'
import { demoCatalog, demoContent } from './demo'
import { QuizStudy, CardStudy } from './pages/StudyComponents'
import { parseQuiz, parseCards } from './study'

const demo = import.meta.env.DEV && new URLSearchParams(location.search).get('demo') === '1'
const nav = [{ id: 'home', label: 'Início', icon: Home }, { id: 'disciplines', label: 'Disciplinas', icon: LibraryBig }, { id: 'materials', label: 'Materiais', icon: FolderOpen }] as const
type Page = typeof nav[number]['id']
const icons = { quiz: ClipboardList, flashcards: Layers3, report: FileText }
const labSession = labUrl ? new LabSession(labUrl, undefined, realMode ? 'real-study-cloud' : 'synthetic-write-lab') : null
const session = labSession ?? new Session()
const today = new Date()
const dateLabel = today.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const count = (n: number, singular: string, plural: string) => n + ' ' + (n === 1 ? singular : plural)

// Pink theme design tokens
const theme = {
  primary: '#A63870',
  primaryHover: '#852857',
  rosaAntigo: '#DBA0BD',
  rosaSuave: '#F2D2E1',
  background: '#FAF3F7',
  surface: '#FFFDFE',
  text: '#382A34',
}

function Brand() {
  return (
    <div className="brand" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <div className="brand-icon" style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.75rem', background: theme.primary, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <GraduationCap size={26} style={{ color: 'white' }} />
      </div>
      <div>
        <div style={{ fontWeight: '700', fontSize: '1.25rem', color: theme.text }}>Central</div>
        <div style={{ fontWeight: '700', fontSize: '1.25rem', color: theme.primary }}>de Estudos</div>
      </div>
    </div>
  )
}

function GoogleButton({ onCredential }: { onCredential: (c: string) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    loadGoogle().then(g => { if (active && el.current) renderGoogle(g, el.current, onCredential) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [onCredential])
  return (
    <>
      <div className="google-button" ref={el} />
      {error && <p className="error" role="alert" style={{ color: '#C0392B', fontSize: '0.875rem', marginTop: '0.5rem' }}>Não foi possível carregar o login. Atualize a página.</p>}
    </>
  )
}

function Calendar() {
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const start = (month.getDay() + 6) % 7
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const current = month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear()
  return (
    <section className="calendar" style={{ background: theme.surface, borderRadius: '1rem', padding: '1.5rem', border: `1px solid ${theme.rosaSuave}` }}>
      <div className="section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: '600', color: theme.text }}>Calendário</h2>
        <CalendarDays size={19} style={{ color: theme.primary }} />
      </div>
      <div className="month" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <button className="icon-btn" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem' }}>
          <ChevronLeft size={18} style={{ color: theme.text }} />
        </button>
        <strong style={{ color: theme.text }}>{month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</strong>
        <button className="icon-btn" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem' }}>
          <ChevronRight size={18} style={{ color: theme.text }} />
        </button>
      </div>
      <div className="calendar-grid" aria-label={month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.25rem' }}>
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((v, i) => (
          <span key={'w' + i} className="weekday" style={{ textAlign: 'center', fontSize: '0.75rem', fontWeight: '600', color: theme.rosaAntigo }}>{v}</span>
        ))}
        {Array.from({ length: start }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: days }, (_, i) => (
          <span key={i} className={current && i + 1 === today.getDate() ? 'today' : ''} aria-current={current && i + 1 === today.getDate() ? 'date' : undefined} style={{ 
            textAlign: 'center', 
            padding: '0.5rem', 
            borderRadius: '0.5rem',
            background: current && i + 1 === today.getDate() ? theme.primary : 'transparent',
            color: current && i + 1 === today.getDate() ? 'white' : theme.text,
            fontWeight: current && i + 1 === today.getDate() ? '600' : '400'
          }}>{i + 1}</span>
        ))}
      </div>
    </section>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty" style={{ textAlign: 'center', padding: '3rem', color: '#9CA3AF' }}>
      <BookOpen size={24} style={{ margin: '0 auto 1rem', color: theme.rosaAntigo }} />
      <p>{children}</p>
    </div>
  )
}

function MaterialRow({ m, open }: { m: Material; open: (m: Material) => void }) {
  const Icon = icons[m.kind]
  const kindColors = { quiz: 'bg-blue-100', flashcards: 'bg-purple-100', report: 'bg-green-100' }
  return (
    <button className="material-row" onClick={() => open(m)} style={{ 
      display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem', 
      background: theme.surface, border: `1px solid ${theme.rosaSuave}`, borderRadius: '1rem',
      width: '100%', textAlign: 'left', cursor: 'pointer',
      transition: 'all 0.2s'
    }} onMouseOver={e => e.currentTarget.style.borderColor = theme.primary} onMouseOut={e => e.currentTarget.style.borderColor = theme.rosaSuave}>
      <span className={'format-icon ' + m.kind} style={{ 
        width: '2.5rem', height: '2.5rem', borderRadius: '0.75rem', 
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: kindColors[m.kind as keyof typeof kindColors]
      }}>
        <Icon size={20} style={{ color: m.kind === 'quiz' ? '#3B82F6' : m.kind === 'flashcards' ? '#A855F7' : '#22C55E' }} />
      </span>
      <span className="material-title" style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ color: theme.text, display: 'block' }}>{m.output.title || kindLabel[m.kind]}</strong>
        <span style={{ fontSize: '0.875rem', color: '#9CA3AF', display: 'block' }}>{m.notebook.title} · {m.collection.name}</span>
      </span>
      <span className="material-kind" style={{ 
        fontSize: '0.75rem', fontWeight: '500', padding: '0.25rem 0.75rem', 
        borderRadius: '9999px', background: theme.rosaSuave, color: theme.primary 
      }}>{kindLabel[m.kind]}</span>
      <ChevronRight size={18} style={{ color: '#9CA3AF' }} />
    </button>
  )
}

function DisciplineCard({ c, index, open }: { c: Collection; index: number; open: (c: Collection) => void }) {
  const total = materialsOf([c]).length
  const tones = [
    { bg: '#FDF2F8', border: '#FCE7F3' }, // pink tone 1
    { bg: '#FEF3C7', border: '#FDE68A' }, // amber tone 2  
    { bg: '#E0F2FE', border: '#BAE6FD' }, // blue tone 3
  ]
  const tone = tones[index % 3]
  return (
    <button className={'discipline-card tone-' + index % 3} onClick={() => open(c)} style={{ 
      display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem', 
      background: tone.bg, border: `1px solid ${tone.border}`, borderRadius: '1rem',
      width: '100%', textAlign: 'left', cursor: 'pointer',
      transition: 'all 0.2s'
    }} onMouseOver={e => { e.currentTarget.style.borderColor = theme.primary; e.currentTarget.style.boxShadow = `0 8px 24px rgba(166, 56, 112, 0.12)` }} onMouseOut={e => { e.currentTarget.style.borderColor = tone.border; e.currentTarget.style.boxShadow = 'none' }}>
      <span className="discipline-icon" style={{ width: '3rem', height: '3rem', borderRadius: '0.75rem', background: theme.rosaSuave, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <BookOpen size={25} style={{ color: theme.primary }} />
      </span>
      <span className="discipline-name" style={{ fontSize: '1.125rem', fontWeight: '600', color: theme.text }}>{c.name}</span>
      <span className="discipline-meta" style={{ fontSize: '0.875rem', color: '#9CA3AF' }}>{count(c.notebooks.length, 'notebook', 'notebooks')} · {count(total, 'material', 'materiais')}</span>
      <span className="discipline-arrow" aria-hidden="true" style={{ marginLeft: 'auto', color: theme.primary }}>
        <ArrowRight size={21} />
      </span>
    </button>
  )
}

function TextContent({ data, kind }: { data: unknown; kind: Kind }) {
  if (kind === 'report' && typeof data === 'string') return <article className="report-text" style={{ whiteSpace: 'pre-wrap', color: theme.text }}>{data}</article>
  const quiz = kind === 'quiz' ? parseQuiz(data) : null
  const cards = kind === 'flashcards' ? parseCards(data) : null
  if (quiz) return <QuizStudy questions={quiz} />
  if (cards) return <CardStudy cards={cards} />
  const obj = data && typeof data === 'object' ? data as Record<string, unknown> : null
  if (kind === 'quiz' && Array.isArray(obj?.questions)) return (
    <div className="question-list" style={{ color: theme.text }}>
      <p className="study-muted" style={{ color: '#9CA3AF', marginBottom: '1rem' }}>Modo de leitura: o gabarito não está completo ou este formato não é compatível com o simulado interativo.</p>
      {obj.questions.map((q, i) => {
        const v = q as { question?: unknown; answerOptions?: unknown }
        return (
          <article key={i} className="question" style={{ padding: '1rem', border: `1px solid ${theme.rosaSuave}`, borderRadius: '0.75rem', marginBottom: '1rem' }}>
            <h3 style={{ color: theme.text }}>{i + 1}. {typeof v?.question === 'string' ? v.question : 'Questão sem texto'}</h3>
            {Array.isArray(v?.answerOptions) && (
              <ul style={{ marginTop: '0.75rem', paddingLeft: '1.5rem' }}>
                {v.answerOptions.map((o, j) => {
                  const ov = o as { text?: unknown; isCorrect?: unknown }
                  return <li key={j} style={{ marginBottom: '0.5rem' }}>{typeof ov?.text === 'string' ? ov.text : 'Alternativa sem texto'}{ov.isCorrect === true && <span style={{ color: '#22C55E', marginLeft: '0.5rem' }}>✓</span>}</li>
                })}
              </ul>
            )}
          </article>
        )
      })}
    </div>
  )
  if (kind === 'flashcards' && Array.isArray(obj?.cards)) return (
    <div className="question-list" style={{ color: theme.text }}>
      <p className="study-muted" style={{ color: '#9CA3AF', marginBottom: '1rem' }}>Modo de leitura: formato de cartão não compatível com a revisão interativa.</p>
      {obj.cards.map((c, i) => {
        const v = c as { front?: unknown; back?: unknown }
        const read = (s: unknown) => {
          if (typeof s === 'string') return s
          if (s && typeof s === 'object' && 'flashcardContentBlock' in s && Array.isArray((s as any).flashcardContentBlock)) 
            return (s as any).flashcardContentBlock.map((b: any) => typeof b?.content === 'string' ? b.content : '').filter(Boolean).join(' ')
          return JSON.stringify(s, null, 2) || ''
        }
        return (
          <details key={i} className="question" style={{ padding: '1rem', border: `1px solid ${theme.rosaSuave}`, borderRadius: '0.75rem', marginBottom: '1rem' }}>
            <summary style={{ cursor: 'pointer', fontWeight: '600', color: theme.text }}>Cartão {i + 1}: {read(v?.front)}</summary>
            <p style={{ marginTop: '0.75rem', color: '#6B7280' }}>{read(v?.back)}</p>
          </details>
        )
      })}
    </div>
  )
  return <pre className="report-text" style={{ whiteSpace: 'pre-wrap', color: theme.text, background: theme.rosaSuave, padding: '1rem', borderRadius: '0.75rem' }}>{JSON.stringify(data, null, 2)}</pre>
}

export function App() {
  const [user, setUser] = useState(demo ? { email: 'demo@example.invalid' } : null)
  const [catalog, setCatalog] = useState<Catalog | null>(demo ? demoCatalog : null)
  const [page, setPage] = useState<Page>('home')
  const [collection, setCollection] = useState<Collection | null>(null)
  const [notebook, setNotebook] = useState<Notebook | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [material, setMaterial] = useState<Material | null>(null)
  const [content, setContent] = useState<unknown>(null)
  const [reading, setReading] = useState(false)
  const [readerError, setReaderError] = useState('')
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const epoch = useRef(0)
  const request = useRef<AbortController | null>(null)

  const clear = useCallback(() => {
    epoch.current++
    request.current?.abort()
    session.logout()
    disableAutoSelect()
    setUser(null)
    setCatalog(null)
    setMaterial(null)
    setContent(null)
    setCollection(null)
    setNotebook(null)
    setQuery('')
    setPage('home')
    setBusy(false)
    setReading(false)
    setError('')
  }, [])

  const login = useCallback(async (credential: string) => {
    const n = ++epoch.current
    setBusy(true)
    setError('')
    try {
      const identity = await session.login(credential)
      if (n !== epoch.current) return
      setUser({ email: identity.email })
      const received = await session.catalog()
      if (n === epoch.current) setCatalog(received)
    } catch (e) {
      if (n === epoch.current) {
        if (!session.signedIn) { setUser(null); setCatalog(null) }
        setError(errorMessage(e))
      }
    } finally {
      if (n === epoch.current) setBusy(false)
    }
  }, [])

  const reload = async () => {
    if (demo) return
    const n = epoch.current
    setBusy(true)
    setError('')
    try {
      const received = await session.catalog()
      if (n === epoch.current) { setCatalog(received); setCollection(null); setNotebook(null) }
    } catch (e) {
      if (n === epoch.current) {
        if (!session.signedIn) { clear(); setError(errorMessage(e)) } else setError(errorMessage(e))
      }
    } finally {
      if (n === epoch.current) setBusy(false)
    }
  }

  const navigate = (p: Page) => {
    request.current?.abort()
    setMaterial(null)
    setContent(null)
    setCollection(null)
    setNotebook(null)
    setQuery('')
    setPage(p)
    setFilter('all')
  }

  const openCollection = (c: Collection) => { navigate('disciplines'); setCollection(c) }

  const openMaterial = async (m: Material) => {
    request.current?.abort()
    const ctrl = new AbortController()
    request.current = ctrl
    const n = epoch.current
    setMaterial(m)
    setContent(null)
    setReaderError('')
    setReading(true)
    try {
      if (demo) { setContent(demoContent[m.kind]); return }
      const result = await session.content(m, ctrl.signal)
      // Parse content through study parsers before setting
      if (!ctrl.signal.aborted && n === epoch.current) {
        let parsed: unknown = result
        if (m.kind === 'quiz') parsed = parseQuiz(result)
        else if (m.kind === 'flashcards') parsed = parseCards(result)
        setContent(parsed)
      }
    } catch (e) {
      if (!ctrl.signal.aborted && n === epoch.current) {
        if (!session.signedIn) { clear(); setError(errorMessage(e)) } else setReaderError(errorMessage(e))
      }
    } finally {
      if (!ctrl.signal.aborted && n === epoch.current) setReading(false)
    }
  }

  const closeReader = () => { request.current?.abort(); setMaterial(null); setContent(null); setReading(false) }

  const all = catalog?.collections ?? []
  const materials = materialsOf(all)
  const notebooks = all.flatMap(c => c.notebooks)
  const collections = all.filter(c => matches(query, c.name, ...c.notebooks.flatMap(n => [n.title, ...n.sources.map(s => s.title), ...n.generations.flatMap(g => Object.values(g.outputs).map(o => o?.title ?? ''))])))
  const filteredMaterials = materials.filter(m => (filter === 'all' || filter === m.kind) && matches(query, m.collection.name, m.notebook.title, kindLabel[m.kind], m.output.title ?? ''))
  const visibleMaterials = collection ? filteredMaterials.filter(m => m.collection.id === collection.id && (!notebook || m.notebook.id === notebook.id)) : filteredMaterials

  if (!user) return (
    <main className="login-page" style={{ minHeight: '100vh', display: 'flex', background: theme.background }}>
      <section className="login-art" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', background: 'linear-gradient(135deg, #FDF2F8 0%, #FAF3F7 100%)' }}>
        <Brand />
        <div className="login-pitch" style={{ textAlign: 'center', marginTop: '2rem', maxWidth: '24rem' }}>
          <div className="login-graphic" style={{ marginBottom: '1.5rem' }}>
            <BookOpen size={56} style={{ color: theme.primary, strokeWidth: 1.5 }} />
          </div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '700', color: theme.text, lineHeight: 1.2 }}>Seu estudo,<br/> no seu ritmo.</h1>
          <p style={{ color: '#9CA3AF', marginTop: '1rem', fontSize: '1.125rem' }}>Disciplinas, materiais e revisões em um só lugar.</p>
        </div>
        <span style={{ marginTop: '2rem', fontSize: '0.875rem', color: '#9CA3AF' }}>Central de Estudos · Biblioteca pessoal</span>
      </section>
      <section className="login-side" style={{ width: '100%', maxWidth: '28rem', padding: '2rem', background: theme.surface, borderLeft: `1px solid ${theme.rosaSuave}` }}>
        <div className="login-box">
          <Brand />
          <h1 style={{ fontSize: '1.5rem', fontWeight: '700', color: theme.text, marginTop: '1.5rem', marginBottom: '0.5rem' }}>Bem-vinda! </h1>
          <p style={{ color: '#9CA3AF', marginBottom: '1.5rem' }}>Entre com sua conta Google de estudos para acessar a biblioteca.</p>
          <GoogleButton onCredential={login} />
          {busy && <p aria-live="polite" style={{ color: theme.primary, marginTop: '1rem' }}>Verificando sua conta…</p>}
          {error && <p role="alert" className="error" style={{ color: '#C0392B', marginTop: '1rem' }}>{error}</p>}
          <div className="login-note" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.5rem', padding: '1rem', background: theme.rosaSuave, borderRadius: '0.75rem', fontSize: '0.875rem', color: theme.text }}>
            <ShieldCheck size={19} style={{ color: theme.primary }} />
            <span>{realMode ? 'Acesso privado à biblioteca de estudos.' : labSession ? 'Laboratório de escrita com dados fictícios.' : 'Prévia segura: somente leitura, sem materiais reais.'}</span>
          </div>
        </div>
      </section>
    </main>
  )

  return (
    <div className="shell" style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: '16rem 1fr 16rem', background: theme.background }}>
      <aside className="sidebar" style={{ borderRight: `1px solid ${theme.rosaSuave}`, background: theme.surface, display: 'flex', flexDirection: 'column', height: '100vh', position: 'sticky', top: 0 }}>
        <div style={{ padding: '1.5rem', borderBottom: `1px solid ${theme.rosaSuave}` }}>
          <Brand />
        </div>
        <nav aria-label="Navegação principal" style={{ flex: 1, padding: '1rem', overflowY: 'auto' }}>
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-label={label} aria-current={page === id ? 'page' : undefined} className={page === id ? 'nav active' : 'nav'} onClick={() => navigate(id)} style={{
              display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%', padding: '0.75rem 1rem',
              borderRadius: '0.75rem', fontSize: '0.875rem', fontWeight: '500', color: theme.text,
              background: page === id ? theme.rosaSuave : 'transparent', border: 'none', cursor: 'pointer',
              textAlign: 'left', transition: 'all 0.2s'
            }}>
              <Icon size={21} style={{ color: page === id ? theme.primary : '#9CA3AF' }} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="side-bottom" style={{ padding: '1rem', borderTop: `1px solid ${theme.rosaSuave}` }}>
          <div className="preview-note" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', padding: '0.75rem', background: theme.rosaSuave, borderRadius: '0.75rem', fontSize: '0.75rem', color: theme.text }}>
            <ShieldCheck size={18} style={{ color: theme.primary }} />
            <span>{demo ? 'Demonstração local' : realMode ? 'Biblioteca privada' : labSession ? 'Laboratório sintético' : 'Prévia de leitura'}</span>
          </div>
          <button className="nav logout" aria-label="Sair" onClick={clear} style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%', padding: '0.75rem 1rem',
            borderRadius: '0.75rem', fontSize: '0.875rem', fontWeight: '500', color: '#9CA3AF',
            background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left',
            transition: 'all 0.2s'
          }} onMouseOver={e => { e.currentTarget.style.color = theme.text; e.currentTarget.style.background = theme.rosaSuave }} onMouseOut={e => { e.currentTarget.style.color = '#9CA3AF'; e.currentTarget.style.background = 'transparent' }}>
            <LogOut size={21} />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      <main className="main" style={{ padding: '1.5rem', overflowY: 'auto' }}>
        <header className="topbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: `1px solid ${theme.rosaSuave}` }}>
          <div className="search" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, maxWidth: '32rem' }}>
            <Search size={20} style={{ color: '#9CA3AF' }} />
            <input value={query} onChange={e => { setQuery(e.target.value); if (page === 'home') setPage('disciplines'); setCollection(null); setNotebook(null); closeReader() }} placeholder="Buscar disciplinas e materiais" aria-label="Buscar disciplinas e materiais" style={{ flex: 1, padding: '0.75rem 1rem', borderRadius: '1rem', border: `1px solid ${theme.rosaSuave}`, background: theme.surface, color: theme.text, fontSize: '0.875rem', outline: 'none' }} />
            {query && <button className="icon-btn" aria-label="Limpar busca" onClick={() => setQuery('')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem' }}><X size={17} style={{ color: '#9CA3AF' }} /></button>}
          </div>
          <div className="top-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button className="icon-btn reload" title="Atualizar catálogo" aria-label="Atualizar catálogo" onClick={reload} disabled={busy || demo} style={{ background: 'none', border: 'none', cursor: busy || demo ? 'not-allowed' : 'pointer', padding: '0.5rem', opacity: busy || demo ? 0.5 : 1, borderRadius: '0.5rem', transition: 'all 0.2s' }} onMouseOver={e => { if (!e.currentTarget.disabled) e.currentTarget.style.background = theme.rosaSuave }} onMouseOut={e => { if (!e.currentTarget.disabled) e.currentTarget.style.background = 'transparent' }}>
              <RefreshCw size={20} style={{ color: theme.text, animation: busy ? 'spin 1s linear infinite' : 'none' }} />
            </button>
            <button className="mobile-logout icon-btn" title="Sair" aria-label="Sair" onClick={clear} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', borderRadius: '0.5rem', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.background = theme.rosaSuave} onMouseOut={e => e.currentTarget.style.background = 'transparent'}>
              <LogOut size={20} style={{ color: theme.text }} />
            </button>
          </div>
        </header>

        {error && <div className="alert" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '1rem', color: '#C0392B', marginBottom: '1.5rem' }}><span>{error}</span><button className="secondary-btn" onClick={reload} style={{ padding: '0.5rem 1rem', background: 'white', border: '1px solid #FECACA', borderRadius: '0.75rem', color: '#C0392B', fontWeight: '500', cursor: 'pointer' }}>Tentar novamente</button></div>}

        {!catalog && !error && <div className="skeleton" role="status" style={{ padding: '3rem', textAlign: 'center', color: '#9CA3AF' }}>Carregando sua biblioteca…</div>}

        {catalog && (
          <>
            {labSession && !demo && <Management session={labSession} collections={all} collection={collection} notebook={notebook} materials={materials} refresh={reload} />}
            {page === 'home' && (
              <>
                <div className="welcome" style={{ marginBottom: '2rem' }}>
                  <div>
                    <div className="date" style={{ fontSize: '1.125rem', color: theme.primary, marginBottom: '0.5rem' }}>{dateLabel}</div>
                    <h1 style={{ fontSize: '2rem', fontWeight: '700', color: theme.text }}>Olá, Júlia!</h1>
                    <p style={{ color: '#9CA3AF', marginTop: '0.5rem' }}>Que tal retomar os estudos?</p>
                  </div>
                </div>
                <section className="hero" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', alignItems: 'center', marginBottom: '2rem' }}>
                  <div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: theme.text, marginBottom: '1rem' }}>Sua biblioteca de estudos</h2>
                    <p style={{ color: '#9CA3AF', marginBottom: '1.5rem' }}>Encontre os materiais organizados por disciplina e continue de onde preferir.</p>
                    <button className="hero-btn" onClick={() => navigate('disciplines')} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.875rem 1.5rem', background: theme.primary, color: 'white', border: 'none', borderRadius: '1rem', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.background = theme.primaryHover}>
                      Explorar disciplinas <ArrowRight size={18} />
                    </button>
                  </div>
                  <div className="hero-art" aria-hidden="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <BookOpen size={100} strokeWidth={1.1} style={{ color: theme.primary, opacity: 0.1 }} />
                    <div className="hero-dot" style={{ width: '4rem', height: '4rem', borderRadius: '50%', background: theme.primary, opacity: 0.1 }} />
                  </div>
                </section>
                <div className="summary-strip" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '2rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem', background: theme.surface, border: `1px solid ${theme.rosaSuave}`, borderRadius: '1rem' }}><LibraryBig size={22} style={{ color: theme.primary }} /><span><strong style={{ color: theme.text }}>{all.length}</strong> {count(all.length, 'disciplina', 'disciplinas').replace(/^\d+ /, '')}</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem', background: theme.surface, border: `1px solid ${theme.rosaSuave}`, borderRadius: '1rem' }}><NotebookPen size={22} style={{ color: theme.primary }} /><span><strong style={{ color: theme.text }}>{notebooks.length}</strong> {count(notebooks.length, 'notebook', 'notebooks').replace(/^\d+ /, '')}</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem', background: theme.surface, border: `1px solid ${theme.rosaSuave}`, borderRadius: '1rem' }}><FileText size={22} style={{ color: theme.primary }} /><span><strong style={{ color: theme.text }}>{materials.length}</strong> {count(materials.length, 'material', 'materiais').replace(/^\d+ /, '')}</span></div>
                </div>
              </>
            )}

            {page !== 'materials' && !collection && (
              <section className="library-section" style={{ marginBottom: '2rem' }}>
                <div className="section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: '700', color: theme.text }}>{page === 'home' ? 'Minhas disciplinas' : 'Disciplinas'}</h2>
                  {page === 'home' && <button className="text-btn" onClick={() => navigate('disciplines')} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', color: theme.primary, fontWeight: '500', cursor: 'pointer', fontSize: '0.875rem' }}>Ver todas <ChevronRight size={16} /></button>}
                </div>
                {collections.length ? (
                  <div className="discipline-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                    {collections.map((c, i) => <DisciplineCard key={c.id} c={c} index={i} open={openCollection} />)}
                  </div>
                ) : (
                  <Empty>{query ? 'Nenhuma disciplina encontrada para sua busca.' : 'Nenhuma disciplina disponível.'}</Empty>
                )}
              </section>
            )}

            {collection && (
              <section className="collection-section" style={{ marginBottom: '2rem' }}>
                <button className="back text-btn" onClick={() => notebook ? setNotebook(null) : navigate('disciplines')} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', color: theme.text, fontWeight: '500', cursor: 'pointer', marginBottom: '1rem' }}><ArrowLeft size={18} />{notebook ? collection.name : 'Todas as disciplinas'}</button>
                <h1 style={{ fontSize: '1.5rem', fontWeight: '700', color: theme.text, marginBottom: '1rem' }}>{notebook ? notebook.title : collection.name}</h1>
                {!notebook ? (
                  <>
                    <h2 className="subheading" style={{ fontSize: '1rem', fontWeight: '600', color: '#9CA3AF', marginBottom: '1rem' }}>Notebooks</h2>
                    {collection.notebooks.length ? (
                      <div className="list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {collection.notebooks.map(n => (
                          <button key={n.id} onClick={() => setNotebook(n)} className="material-row" style={{ width: '100%', textAlign: 'left' }}>
                            <span className="format-icon" style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.75rem', background: theme.rosaSuave, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><NotebookPen size={20} style={{ color: theme.primary }} /></span>
                            <span className="material-title"><strong style={{ color: theme.text }}>{n.title}</strong><span style={{ display: 'block', fontSize: '0.875rem', color: '#9CA3AF' }}>{count(n.sources.length, 'fonte', 'fontes')} · {count(materialsOf([{ ...collection, notebooks: [n] }]).length, 'material', 'materiais')}</span></span>
                            <ChevronRight size={19} style={{ color: '#9CA3AF' }} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Empty>Nenhum notebook nesta disciplina.</Empty>
                    )}
                  </>
                ) : (
                  <>
                    <h2 className="subheading" style={{ fontSize: '1rem', fontWeight: '600', color: '#9CA3AF', marginBottom: '1rem' }}>Fontes</h2>
                    {notebook.sources.length ? (
                      <div className="list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {notebook.sources.map(s => (
                          <div key={s.id} className="source-row" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', background: theme.surface, border: `1px solid ${theme.rosaSuave}`, borderRadius: '0.75rem' }}>
                            <FileText size={19} style={{ color: theme.primary }} />
                            <span style={{ color: theme.text }}>{s.title}</span>
                            <small style={{ color: '#9CA3AF' }}>{s.status === 'ready' ? 'Disponível' : s.status || 'Fonte registrada'}</small>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Empty>Nenhuma fonte listada.</Empty>
                    )}
                  </>
                )}
              </section>
            )}

            <section className="library-section" style={{ marginBottom: '2rem' }}>
              <div className="section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '700', color: theme.text }}>{page === 'home' ? 'Materiais disponíveis' : 'Materiais'}</h2>
                {page === 'home' && <button className="text-btn" onClick={() => navigate('materials')} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', color: theme.primary, fontWeight: '500', cursor: 'pointer', fontSize: '0.875rem' }}>Ver todos <ChevronRight size={16} /></button>}
              </div>
              {page !== 'home' && (
                <div className="filters" aria-label="Filtrar por tipo" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                  {(['all', 'quiz', 'flashcards', 'report'] as const).map(k => (
                    <button key={k} className={filter === k ? 'filter selected' : 'filter'} onClick={() => setFilter(k)} aria-pressed={filter === k} style={{
                      padding: '0.5rem 1rem', borderRadius: '9999px', fontSize: '0.875rem', fontWeight: '500',
                      background: filter === k ? theme.primary : theme.rosaSuave,
                      color: filter === k ? 'white' : theme.text,
                      border: 'none', cursor: 'pointer', transition: 'all 0.2s'
                    }}>{k === 'all' ? 'Todos' : kindLabel[k]}</button>
                  ))}
                </div>
              )}
              {visibleMaterials.length ? (
                <div className="list" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(page === 'home' ? visibleMaterials.slice(0, 5) : visibleMaterials).map(m => (
                    <MaterialRow key={m.id} m={m} open={openMaterial} />
                  ))}
                </div>
              ) : (
                <Empty>{query ? 'Nenhum material corresponde à busca.' : 'Ainda não há materiais disponíveis neste recorte.'}</Empty>
              )}
            </section>
          </>
        )}

      </main>

      <aside className="right-panel" style={{ borderLeft: `1px solid ${theme.rosaSuave}`, background: theme.surface, padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', height: '100vh', position: 'sticky', top: 0, overflowY: 'auto' }}>
        <div className="profile" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingBottom: '1rem', borderBottom: `1px solid ${theme.rosaSuave}` }}>
          <div className="avatar" style={{ width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: theme.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: '700' }}>{demo ? 'D' : 'J'}</div>
          <div><strong style={{ color: theme.text }}>{demo ? 'Demonstração' : 'Estudos Júlia'}</strong><small style={{ display: 'block', color: '#9CA3AF', fontSize: '0.75rem' }}>{demo ? 'Dados fictícios' : 'Conta Google autorizada'}</small></div>
        </div>
        <Calendar />
        <div className="right-status" style={{ color: '#9CA3AF' }}><h2 style={{ color: theme.text, fontSize: '1rem', fontWeight: '600', marginBottom: '0.5rem' }}>Lembretes</h2><p style={{ fontSize: '0.875rem' }}>Não há agenda ou lembretes sincronizados nesta prévia.</p></div>
        <div className="right-status safe" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '1rem', background: theme.rosaSuave, borderRadius: '1rem' }}>
          <ShieldCheck size={20} style={{ color: theme.primary, flexShrink: 0 }} />
          <div><strong style={{ color: theme.text }}>{realMode ? 'Central de Estudos' : labSession ? 'Laboratório de escrita' : 'Modo de leitura'}</strong><p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>{realMode ? 'Os materiais são privados; as integrações exigem autorização.' : labSession ? 'Operações fictícias, sem Drive ou NotebookLM.' : demo ? 'Dados ilustrativos, sem conexão ao Neon.' : 'Biblioteca sintética. Nenhum dado real ou operação de escrita.'}</p></div>
        </div>
      </aside>

      {material && (
        <Reader material={material} content={content} reading={reading} error={readerError} close={closeReader} retry={() => openMaterial(material)} />
      )}
    </div>
  )
}

function Reader({ material, content, reading, error, close, retry }: { material: Material; content: unknown; reading: boolean; error: string; close: () => void; retry: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = dlg.current; d?.showModal(); return () => { d?.close() } }, [])
  return (
    <dialog ref={dlg} className="reader" onCancel={e => { e.preventDefault(); close() }} style={{ border: 'none', borderRadius: '1.5rem', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', maxWidth: '56rem', width: '100%', maxHeight: '90vh', background: theme.surface, overflow: 'hidden' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.5rem', borderBottom: `1px solid ${theme.rosaSuave}` }}>
        <div>
          <small style={{ color: '#9CA3AF', display: 'block', marginBottom: '0.25rem' }}>{material.notebook.title}</small>
          <h2 style={{ fontSize: '1.25rem', fontWeight: '600', color: theme.text }}>{kindLabel[material.kind]}</h2>
        </div>
        <button className="icon-btn" aria-label="Fechar material" onClick={close} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', borderRadius: '0.75rem', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.background = theme.rosaSuave} onMouseOut={e => e.currentTarget.style.background = 'transparent'}><X size={24} style={{ color: theme.text }} /></button>
      </header>
      <div className="reader-content" style={{ padding: '1.5rem', overflowY: 'auto', maxHeight: '60vh' }}>
        <p className="notice" style={{ padding: '1rem', borderRadius: '1rem', marginBottom: '1.5rem', fontSize: '0.875rem', background: '#FEF9C3', border: '1px solid #FDE047', color: '#854D0E' }}>
          {realMode ? 'Validação científica pendente. Confira o conteúdo nas fontes.' : labSession ? 'Material fictício de homologação.' : 'Leitura de homologação. Validação científica pendente.'}
        </p>
        {reading ? <p role="status" style={{ color: '#9CA3AF' }}>Abrindo material…</p> : error ? (
          <div role="alert" style={{ padding: '1rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '1rem', color: '#C0392B' }}>
            {error} <button className="secondary-btn" onClick={retry} style={{ marginLeft: '1rem', padding: '0.5rem 1rem', background: 'white', border: '1px solid #FECACA', borderRadius: '0.75rem', color: '#C0392B', fontWeight: '500', cursor: 'pointer' }}>Tentar novamente</button>
          </div>
        ) : content !== null ? (
          <TextContent key={material.collection.id + material.notebook.id + material.generation.id + material.kind} data={content} kind={material.kind} />
        ) : null}
      </div>
    </dialog>
  )
}

export default App