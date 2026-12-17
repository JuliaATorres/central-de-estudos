import {lazy, Suspense} from 'react';
import { realMode } from './remote/api';
import { RemoteGate, type RemoteData } from './remote/RemoteGate';
import { Management } from './remote/Management';
import { materialsOf } from './remote/catalog';
import { CheckCircle2 } from 'lucide-react';
import { StudyProvider, useStudy } from './context/StudyContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { RightPanel } from './components/layout/RightPanel';
import { GlobalSearchResults } from './components/layout/GlobalSearchResults';
import { Modal } from './components/ui/Modal';
import { DashboardView } from './views/DashboardView';
const SubjectsView = lazy(() => import('./views/SubjectsView').then(module => ({default:module.SubjectsView})));
const StudyView = lazy(() => import('./views/StudyView').then(module => ({default:module.StudyView})));
const ScheduleView = lazy(() => import('./views/ScheduleView').then(module => ({default:module.ScheduleView})));
const LibraryView = lazy(() => import('./views/LibraryView').then(module => ({default:module.LibraryView})));
const PerformanceView = lazy(() => import('./views/PerformanceView').then(module => ({default:module.PerformanceView})));
const SettingsView = lazy(() => import('./views/SettingsView').then(module => ({default:module.SettingsView})));
import { formatDateDots } from './utils/date';

function AppShell({remoteData}: {remoteData?: RemoteData}) {
  const {
    state,
    selectedSubjectId, selectedTopicId, historyStatus, retryHistory, workspaceStatus,retryWorkspace,reloadWorkspace,
    activeRoute,calendarSync,
    activeMaterial,
    setActiveMaterial,
    toggleMaterialCompleted,
    focusMode,
  } = useStudy();

  const isConcentrationMode = focusMode && (activeRoute === 'study' || activeRoute === 'library');

  const renderView = () => {
    switch (activeRoute) {
      case 'subjects':
        return <SubjectsView />;
      case 'study':
        return <StudyView />;
      case 'agenda':
        return <ScheduleView />;
      case 'library':
        return <LibraryView />;
      case 'performance':
        return <PerformanceView />;
      case 'settings':
        return <SettingsView remoteData={remoteData} />;
      case 'dashboard':
      default:
        return <DashboardView />;
    }
  };

  const activeMaterialSubject = activeMaterial
    ? state.subjects.find((s) => s.id === activeMaterial.subjectId)
    : null;

  return (
    <div className="min-h-dvh w-full">
      {isConcentrationMode ? (
        <main className="min-h-dvh w-full bg-[#ECECF0] px-4 py-6 sm:px-8 sm:py-8">
          <div className="max-w-[960px] mx-auto"><Suspense fallback={<p role="status">Carregando…</p>}>{renderView()}</Suspense></div>
        </main>
      ) : (
        <div className="lt-shell">
          <Sidebar />

          <main className="lt-main">
            <TopBar />
            <GlobalSearchResults />
            {remoteData && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 text-xs text-[#526074]">
              <span>Catálogo real conectado.</span>
              <span role="status" className={calendarSync.status==='error'?'text-[#A52F48]':''}>{calendarSync.busy?'Sincronizando Google Agenda…':calendarSync.status==='connected'?'Google Agenda sincronizado':calendarSync.status==='checking'?'Verificando Google Agenda…':'Google Agenda não conectado'}</span>
              {calendarSync.message&&<p role="status" className="w-full text-[#A52F48]">{calendarSync.message}</p>}
              <span role="status" className={historyStatus==='error'?'text-[#A52F48]':''}>{historyStatus==='saved'?'Histórico sincronizado':historyStatus==='pending'?'Salvando histórico…':historyStatus==='error'?'Histórico não confirmado pelo servidor.':'Histórico apenas nesta sessão.'}</span>
              {historyStatus==='error'&&<button type="button" className="lt-btn lt-btn--subtle" onClick={retryHistory}>Repetir gravação</button>}
              <span role="status" className={workspaceStatus==='error'||workspaceStatus==='conflict'?'text-[#A52F48]':''}>{workspaceStatus==='saved'?'Agenda e preferências sincronizadas':workspaceStatus==='pending'?'Salvando agenda e preferências…':workspaceStatus==='conflict'?'Alteração em outro dispositivo; mudanças locais não enviadas.':workspaceStatus==='error'?'Agenda e preferências não confirmadas pelo servidor.':'Agenda e preferências apenas nesta sessão.'}</span>
              {workspaceStatus==='error'&&<button type="button" className="lt-btn lt-btn--subtle" onClick={retryWorkspace}>Repetir gravação da agenda</button>}
              {workspaceStatus==='conflict'&&<button type="button" className="lt-btn lt-btn--subtle" onClick={()=>{if(window.confirm('Carregar versão remota e descartar mudanças de agenda/perfil/preferências não salvas deste dispositivo?'))void reloadWorkspace()}}>Carregar versão remota</button>}
              <button type="button" className="lt-btn lt-btn--subtle" onClick={()=>{if((historyStatus==='pending'||historyStatus==='error'||workspaceStatus==='pending'||workspaceStatus==='error'||workspaceStatus==='conflict')&&!window.confirm('Registros não confirmados podem ser perdidos. Sair?'))return;remoteData.logout()}}>Sair</button>
              {remoteData.warnings.length>0&&<p role="status" className="w-full text-[#A52F48]">{remoteData.warnings.length} material(is) não puderam ser lidos e não serão substituídos por exemplos.</p>}
            </div>}
            {remoteData && activeRoute==='subjects' && <div className="flex justify-end mb-3"><button className="lt-btn lt-btn--primary" onClick={()=>document.getElementById('gerenciamento-disciplinas')?.scrollIntoView({behavior:'smooth',block:'start'})}>Gerenciar disciplinas e materiais</button></div>}
            <Suspense fallback={<p role="status">Carregando…</p>}>{renderView()}</Suspense>
            {remoteData && <div id="gerenciamento-disciplinas" className="remote-management mt-6" hidden={activeRoute !== 'subjects'}>
              <Management session={remoteData.session} collections={remoteData.catalog.collections}
                collection={remoteData.catalog.collections.find(c=>c.id===selectedSubjectId)??null}
                notebook={remoteData.catalog.collections.find(c=>c.id===selectedSubjectId)?.notebooks.find(n=>n.id===selectedTopicId)??null}
                materials={materialsOf(remoteData.catalog.collections)} refresh={remoteData.refresh} />
            </div>}
          </main>

          <RightPanel />
        </div>
      )}

      {/* Modal de anotações de material complementar */}
      <Modal
        open={Boolean(activeMaterial)}
        onClose={() => setActiveMaterial(null)}
        title={activeMaterial?.title ?? 'Material de Estudo'}
        footer={
          activeMaterial && (
            <>
              <button
                type="button"
                onClick={() => {
                  toggleMaterialCompleted(activeMaterial.id);
                  setActiveMaterial({
                    ...activeMaterial,
                    completed: !activeMaterial.completed,
                  });
                }}
                className="lt-btn lt-btn--secondary !min-h-[40px] !px-5 text-[13px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{activeMaterial.completed ? 'Marcar como não lido' : 'Concluir leitura'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMaterial(null)}
                className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
              >
                Fechar
              </button>
            </>
          )
        }
      >
        {activeMaterial && (
          <div className="space-y-4">
            <div className="text-[12.5px] font-semibold text-[#526074]">
              {activeMaterialSubject?.name ?? 'Estudos'} · {activeMaterial.type} ·{' '}
              {activeMaterial.durationOrSize} · Atualizado em {formatDateDots(activeMaterial.updatedAt)}
            </div>
            <p className="text-[14px] text-[#344052] leading-6">{activeMaterial.description}</p>
            {activeMaterial.type === 'Vídeo' && (
              <div className="rounded-[10px] bg-[#EAF0F5] p-3.5 text-[12.5px] text-[#25354F] leading-5">
                Formato complementar sem player de vídeo integrado nesta versão local.
              </div>
            )}
            <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70">
              <p className="text-[12px] font-bold text-[#3B599A] mb-1.5">Anotações pessoais</p>
              <p className="text-[13.5px] text-[#344052] leading-6 whitespace-pre-line">
                {activeMaterial.contentSnippet}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function App() {
  if (realMode) return <RemoteGate>{data=><StudyProvider remoteState={data.state} historyClient={data.historyAvailable?data.session:undefined} workspaceClient={data.workspacePage?data.session:undefined} workspacePage={data.workspacePage}><AppShell remoteData={data}/></StudyProvider>}</RemoteGate>;
  return (
    <StudyProvider>
      <AppShell />
    </StudyProvider>
  );
}
