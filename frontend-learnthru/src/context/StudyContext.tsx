import {useCalendarSync} from '../remote/useCalendarSync';
import {useWorkspace} from '../remote/useWorkspace';
import {applyMarks,marksOf,type WorkspacePage,type WorkspaceStatus} from '../remote/workspace';
import {mergeHistory,recordsOf,type HistoryStatus,type HistoryRecord} from '../remote/history';
import type {LabSession} from '../remote/api';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { academicWorkspaceService } from '../services/academicWorkspaceService';
import {
  CalendarIntegrationConfig,
  DEFAULT_GOOGLE_CALENDAR_CONFIG,
  googleCalendarService,
} from '../services/calendarIntegration';
import { studyRepository } from '../services/storage';
import {
  AppointmentCategory,
  AppointmentReminderConfig,
  CardVariant,
  MaterialType,
  NavRoute,
  QuestionAttemptRecord,
  Reminder,
  StudentProfile,
  StudyAppState,
  StudyMaterial,
  StudyModality,
  StudyPreferences,
  StudySessionLog,
  StudyTask,
  Subject,
  TopicSource,
  TopicStudyMaterial,
} from '../types/study';
import { getTodayInSaoPauloISO, SAO_PAULO_TIMEZONE } from '../utils/date';

const ROUTE_TO_HASH: Record<NavRoute, string> = {
  dashboard: '#/painel',
  subjects: '#/disciplinas',
  study: '#/estudar',
  agenda: '#/agenda',
  library: '#/biblioteca',
  performance: '#/desempenho',
  settings: '#/configuracoes',
};

const HASH_TO_ROUTE: Record<string, NavRoute> = {
  '#/painel': 'dashboard',
  '#/disciplinas': 'subjects',
  '#/estudar': 'study',
  '#/agenda': 'agenda',
  '#/biblioteca': 'library',
  '#/desempenho': 'performance',
  '#/configuracoes': 'settings',
};

function getInitialRoute(): NavRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const currentHash = window.location.hash.toLowerCase();
  return HASH_TO_ROUTE[currentHash] ?? 'dashboard';
}

function mapCategoryToTaskType(cat?: AppointmentCategory): StudyTask['type'] {
  switch (cat) {
    case 'Aula':
      return 'Aula';
    case 'Prova':
      return 'Questões';
    case 'Trabalho':
      return 'Prática';
    case 'Sessão de estudo':
    case 'Compromisso pessoal':
    default:
      return 'Leitura';
  }
}

function mapReminderCatToAppointmentCat(cat: Reminder['category']): AppointmentCategory {
  switch (cat) {
    case 'Prova':
      return 'Prova';
    case 'Entrega':
      return 'Trabalho';
    case 'Aula':
      return 'Aula';
    case 'Estudo':
    default:
      return 'Sessão de estudo';
  }
}

function computeDurationMinutes(
  dateISO: string,
  endDateISO: string,
  time: string,
  endTime: string,
  allDay?: boolean
): number {
  if (allDay) return 60;
  if (dateISO !== endDateISO) return 120;
  const [sh, sm] = time.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 60;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 60;
}

export interface AddTaskPayload {
  subjectId: string;
  title: string;
  description?: string;
  dateISO: string;
  endDateISO?: string;
  time: string;
  endTime?: string;
  allDay?: boolean;
  durationMinutes?: number;
  materialLabel?: string;
  category?: AppointmentCategory;
  type?: StudyTask['type'];
  reminders?: AppointmentReminderConfig[];
}

export type UpdateTaskPayload = Partial<Omit<StudyTask, 'id'>>;

interface StudyContextValue {
  state: StudyAppState;
  remote: boolean;
  historyStatus: HistoryStatus;
  retryHistory: () => void;
  workspaceStatus: WorkspaceStatus;
  retryWorkspace: () => void;
  reloadWorkspace: () => Promise<void>;
  activeRoute: NavRoute;
  setActiveRoute: (route: NavRoute) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedDateISO: string;
  setSelectedDateISO: (iso: string) => void;
  selectedSubjectId: string | null;
  setSelectedSubjectId: (id: string | null) => void;
  selectedTopicId: string | null;
  setSelectedTopicId: (id: string | null) => void;
  activeMaterial: StudyMaterial | null;
  setActiveMaterial: (mat: StudyMaterial | null) => void;
  focusMode: boolean;
  setFocusMode: (enabled: boolean) => void;

  // Configuração preparada do Google Agenda
  calendarConfig: CalendarIntegrationConfig;
  calendarSync: ReturnType<typeof useCalendarSync>;
  updateCalendarConfig: (patch: Partial<CalendarIntegrationConfig>) => void;
  resetCalendarConfig: () => void;

  // Ações de perfil e preferências
  updateProfile: (patch: Partial<StudentProfile>) => void;
  updatePreferences: (patch: Partial<StudyPreferences>) => void;

  // Ações de disciplinas
  addSubject: (payload: {
    code: string;
    name: string;
    unit: string;
    subtitle: string;
    variant: CardVariant;
  }) => void;
  renameSubject: (
    subjectId: string,
    payload: { code: string; name: string; unit: string; subtitle: string }
  ) => void;
  toggleArchiveSubject: (subjectId: string) => void;
  deleteSubject: (subjectId: string) => void;

  // Ações de tópicos
  toggleTopic: (subjectId: string, topicId: string) => void;
  addTopic: (subjectId: string, title: string, notes: string) => void;
  renameTopic: (subjectId: string, topicId: string, title: string, notes: string) => void;
  moveTopic: (fromSubjectId: string, topicId: string, toSubjectId: string) => void;
  toggleArchiveTopic: (subjectId: string, topicId: string) => void;

  // Ações de fontes originais (PDFs)
  addTopicSources: (subjectId: string, topicId: string, sources: TopicSource[]) => void;
  renameTopicSource: (subjectId: string, topicId: string, sourceId: string, newTitle: string) => void;
  deleteTopicSource: (subjectId: string, topicId: string, sourceId: string) => void;
  toggleTopicSourceFavorite: (subjectId: string, topicId: string, sourceId: string) => void;
  toggleTopicSourceCompleted: (subjectId: string, topicId: string, sourceId: string) => void;

  // Ações de materiais de estudo do tópico (Resumos, Questões, Flashcards)
  addTopicMaterial: (subjectId: string, topicId: string, material: TopicStudyMaterial) => void;
  deleteTopicMaterial: (subjectId: string, topicId: string, materialId: string) => void;
  toggleTopicMaterialFavorite: (subjectId: string, topicId: string, materialId: string) => void;
  toggleTopicMaterialCompleted: (subjectId: string, topicId: string, materialId: string) => void;

  // Ações de formatos opcionais na Biblioteca (Vídeo, Lista, Mapa Mental)
  addMaterial: (payload: {
    subjectId: string;
    topicId?: string;
    title: string;
    type: MaterialType;
    durationOrSize: string;
    description: string;
    contentSnippet: string;
    externalUrl?: string;
  }) => void;
  toggleMaterialFavorite: (materialId: string) => void;
  toggleMaterialCompleted: (materialId: string) => void;

  // Ações unificadas de compromissos e lembretes (Agenda, Painel e Painel lateral)
  addTask: (payload: AddTaskPayload) => void;
  updateTask: (taskId: string, patch: UpdateTaskPayload) => void;
  toggleTaskStatus: (taskId: string) => void;
  deleteTask: (taskId: string) => void;

  // Compatibilidade com lembretes rápidos
  addReminder: (payload: {
    title: string;
    dateISO: string;
    time: string;
    subjectId: string;
    category: Reminder['category'];
  }) => void;
  toggleReminder: (reminderId: string) => void;
  deleteReminder: (reminderId: string) => void;

  // Registro livre de sessão de estudo e sessões concluídas
  logStudySession: (subjectId: string, minutes: number, accuracy?: number) => void;
  recordCompletedStudySession: (payload: {
    subjectId: string;
    topicId?: string;
    materialIds?: string[];
    quizTitle?: string;
    modality: StudyModality;
    minutes: number;
    startedAtISO?: string;
    totalQuestions?: number;
    correctAnswers?: number;
    wrongAnswers?: number;
    accuracy?: number;
    cardsReviewed?: number;
    selfAssessedKnown?: number;
    selfAssessedReview?: number;
    questionAttempts?: Array<{
      questionId: string;
      topicId?: string;
      materialId?: string;
      isCorrect: boolean;
    }>;
  }) => void;

  // Reset
  resetDemoData: () => void;
}

const StudyContext = createContext<StudyContextValue | null>(null);

export function StudyProvider({ children, remoteState, historyClient, workspaceClient, workspacePage }: { children: React.ReactNode; remoteState?: StudyAppState; historyClient?: LabSession; workspaceClient?:LabSession; workspacePage?:WorkspacePage }) {
  const remote = Boolean(remoteState);
  const [state, setState] = useState<StudyAppState>(() => remoteState ?? studyRepository.load());
  // Initial revision belongs to this login; catalog refresh must not replace unsaved workspace.
  const initialWorkspace=useRef(workspacePage);
  const {workspaceStatus,retryWorkspace,reloadWorkspace}=useWorkspace(state,setState,workspaceClient,initialWorkspace.current);
  const [historyStatus,setHistoryStatus]=useState<HistoryStatus>(historyClient?'saved':'unavailable');
  const [retryVersion,setRetryVersion]=useState(0);
  const savedIds=useRef(new Set((remoteState?.sessions||[]).map(s=>s.id)));
  const retryHistory=useCallback(()=>setRetryVersion(v=>v+1),[]);
  const [activeRoute, setActiveRouteState] = useState<NavRoute>(getInitialRoute);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateISO, setSelectedDateISO] = useState(() => getTodayInSaoPauloISO());
  const [selectedSubjectId, setSelectedSubjectIdState] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<StudyMaterial | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [calendarConfig, setCalendarConfig] = useState<CalendarIntegrationConfig>(() =>
    remote ? {...DEFAULT_GOOGLE_CALENDAR_CONFIG, defaultReminderMinutes:state.preferences.defaultReminderMinutes,mobilePushNotifications:state.preferences.notificationsEnabled} : googleCalendarService.getConfig()
  );

  const calendarSync=useCalendarSync(workspaceClient,state,setState,selectedDateISO,workspaceStatus);
  const visibleState=useMemo(()=>remote?{...state,tasks:[...state.tasks.filter(t=>!calendarSync.linked.has(t.id)),...calendarSync.tasks]}:state,[state,remote,calendarSync.tasks,calendarSync.linked]);
  const displayedCalendarConfig=remote?{...calendarConfig,status:calendarSync.status==='connected'?'connected' as const:calendarSync.status==='checking'?'oauth_pending' as const:'disconnected' as const,accountEmail:calendarSync.status==='connected'?state.profile.email:undefined,syncEnabled:calendarSync.status==='connected'}:calendarConfig;
  useEffect(()=>{if(remote)setCalendarConfig(prev=>({...prev,defaultReminderMinutes:state.preferences.defaultReminderMinutes,mobilePushNotifications:state.preferences.notificationsEnabled}))},[remote,state.preferences.defaultReminderMinutes,state.preferences.notificationsEnabled]);

  const setSelectedSubjectId = useCallback((id: string | null) => {
    setSelectedSubjectIdState(id);
    setSelectedTopicId(null);
  }, []);

  const setActiveRoute = useCallback((route: NavRoute) => {
    setActiveRouteState(route);
    if (route !== 'study' && route !== 'library') {
      setFocusMode(false);
    }
    const targetHash = ROUTE_TO_HASH[route];
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = HASH_TO_ROUTE[window.location.hash.toLowerCase()];
      if (next) {
        setActiveRouteState(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!remote) studyRepository.save(state);
  }, [state, remote]);

  useEffect(() => {
    if (remoteState) {
      for(const s of remoteState.sessions)savedIds.current.add(s.id);
      setState(prev => ({...prev, subjects: applyMarks(remoteState.subjects,marksOf(prev)), materialMarks:marksOf(prev), materials: remoteState.materials,...mergeHistory(recordsOf(prev.sessions,prev.questionAttempts),recordsOf(remoteState.sessions,remoteState.questionAttempts))}));
    }
  }, [remoteState]);

  const inFlight=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
  const frozenRecords=useRef(new Map<string,HistoryRecord>());
  useEffect(()=>{
    if(!historyClient){setHistoryStatus('unavailable');return;}
    if(inFlight.current)return;
    const pending=recordsOf(state.sessions,state.questionAttempts).filter(r=>!savedIds.current.has(r.session.id));
    if(!pending.length){setHistoryStatus('saved');return;}
    inFlight.current=true;setHistoryStatus('pending');
    void (async()=>{
      try {
        for(const candidate of pending){
          const body=frozenRecords.current.get(candidate.session.id)??candidate;
          frozenRecords.current.set(candidate.session.id,body);
          await historyClient.saveHistory(body);
          savedIds.current.add(candidate.session.id);frozenRecords.current.delete(candidate.session.id);
        }
        if(mounted.current){setHistoryStatus('saved');setRetryVersion(v=>v+1);}
      }catch{if(mounted.current)setHistoryStatus('error');}
      finally {inFlight.current=false;}
    })();
  },[historyClient,state.sessions,state.questionAttempts,retryVersion]);

  const value = useMemo<StudyContextValue>(() => {
    const updateCalendarConfig = (patch: Partial<CalendarIntegrationConfig>) => {
      if (remote) { setCalendarConfig(prev => ({...prev, ...patch, accountEmail: undefined, status: "disconnected", syncEnabled:false})); return; }
      const next = googleCalendarService.saveConfig(patch);
      setCalendarConfig(next);
    };

    const resetCalendarConfig = () => {
      if (remote) { setCalendarConfig(DEFAULT_GOOGLE_CALENDAR_CONFIG); return; }
      const next = googleCalendarService.resetConfig();
      setCalendarConfig(next);
    };

    const updateProfile = (patch: Partial<StudentProfile>) => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch, email: remote ? prev.profile.email : (patch.email ?? prev.profile.email) },
        preferences:
          typeof patch.notificationsEnabled === 'boolean'
            ? { ...prev.preferences, notificationsEnabled: patch.notificationsEnabled }
            : prev.preferences,
      }));
    };

    const updatePreferences = (patch: Partial<StudyPreferences>) => {
      setState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
        profile:
          typeof patch.notificationsEnabled === 'boolean'
            ? { ...prev.profile, notificationsEnabled: patch.notificationsEnabled }
            : prev.profile,
      }));
      if (!remote && (
        typeof patch.defaultReminderMinutes === 'number' ||
        typeof patch.notificationsEnabled === 'boolean'
      )) {
        const nextCal = googleCalendarService.saveConfig({
          ...(typeof patch.defaultReminderMinutes === 'number'
            ? { defaultReminderMinutes: patch.defaultReminderMinutes }
            : {}),
          ...(typeof patch.notificationsEnabled === 'boolean'
            ? { mobilePushNotifications: patch.notificationsEnabled }
            : {}),
        });
        setCalendarConfig(nextCal);
      }
    };

    const addSubject: StudyContextValue['addSubject'] = (payload) => {
      if (remote) return;
      const id = `sub-${Date.now()}`;
      const newSub: Subject = {
        id,
        code: payload.code.toUpperCase().slice(0, 6),
        name: payload.name,
        unit: payload.unit,
        subtitle: payload.subtitle,
        variant: payload.variant,
        studiedHours: 0,
        archived: false,
        notebookCollectionId: `nlm-col-${Date.now()}`,
        topics: [],
      };
      setState((prev) => ({ ...prev, subjects: [...prev.subjects, newSub] }));
    };

    const renameSubject: StudyContextValue['renameSubject'] = (subjectId, payload) => {
      if (remote) return;
      setState((prev) => {
        const cleanCode = payload.code.toUpperCase().slice(0, 6);
        return {
          ...prev,
          subjects: prev.subjects.map((sub) =>
            sub.id === subjectId
              ? {
                  ...sub,
                  code: cleanCode || sub.code,
                  name: payload.name.trim() || sub.name,
                  unit: payload.unit.trim() || sub.unit,
                  subtitle: payload.subtitle.trim() || sub.subtitle,
                }
              : sub
          ),
          tasks: prev.tasks.map((task) =>
            task.subjectId === subjectId && cleanCode
              ? { ...task, subjectCode: cleanCode }
              : task
          ),
        };
      });
    };

    const toggleArchiveSubject = (subjectId: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId ? { ...sub, archived: !sub.archived } : sub
        ),
      }));
    };

    const deleteSubject = (subjectId: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.id !== subjectId),
        materials: prev.materials.filter((m) => m.subjectId !== subjectId),
        tasks: prev.tasks.filter((t) => t.subjectId !== subjectId),
        reminders: prev.reminders.filter((r) => r.subjectId !== subjectId),
      }));
    };

    const toggleTopic = (subjectId: string, topicId: string) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId ? { ...top, completed: !top.completed } : top
                ),
              }
            : sub
        ),
      }));
    };

    const addTopic = (subjectId: string, title: string, notes: string) => {
      if (remote) return;
      const topicId = `top-${Date.now()}`;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: [
                  ...sub.topics,
                  {
                    id: topicId,
                    title,
                    completed: false,
                    notes,
                    archived: false,
                    notebookId: `nlm-nb-${Date.now()}`,
                    sources: [],
                    generatedMaterials: [],
                  },
                ],
              }
            : sub
        ),
      }));
    };

    const renameTopic = (subjectId: string, topicId: string, title: string, notes: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        title: title.trim() || top.title,
                        notes: notes.trim(),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const moveTopic = (fromSubjectId: string, topicId: string, toSubjectId: string) => {
      if (remote) return;
      if (fromSubjectId === toSubjectId) return;
      setState((prev) => {
        const sourceSub = prev.subjects.find((s) => s.id === fromSubjectId);
        const topicToMove = sourceSub?.topics.find((t) => t.id === topicId);
        if (!topicToMove) return prev;

        return {
          ...prev,
          subjects: prev.subjects.map((sub) => {
            if (sub.id === fromSubjectId) {
              return {
                ...sub,
                topics: sub.topics.filter((t) => t.id !== topicId),
              };
            }
            if (sub.id === toSubjectId) {
              return {
                ...sub,
                topics: [...sub.topics, topicToMove],
              };
            }
            return sub;
          }),
        };
      });
    };

    const toggleArchiveTopic = (subjectId: string, topicId: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId ? { ...top, archived: !top.archived } : top
                ),
              }
            : sub
        ),
      }));
    };

    const addTopicSources = (subjectId: string, topicId: string, sources: TopicSource[]) => {
      if (remote) return;
      if (sources.length === 0) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        sources: [...sources, ...(top.sources ?? [])],
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const renameTopicSource = (
      subjectId: string,
      topicId: string,
      sourceId: string,
      newTitle: string
    ) => {
      if (remote) return;
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        sources: (top.sources ?? []).map((src) =>
                          src.id === sourceId ? { ...src, title: trimmed } : src
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const deleteTopicSource = (subjectId: string, topicId: string, sourceId: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        sources: (top.sources ?? []).filter((src) => src.id !== sourceId),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const toggleTopicSourceFavorite = (subjectId: string, topicId: string, sourceId: string) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        sources: (top.sources ?? []).map((src) =>
                          src.id === sourceId ? { ...src, favorite: !src.favorite } : src
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const toggleTopicSourceCompleted = (subjectId: string, topicId: string, sourceId: string) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        sources: (top.sources ?? []).map((src) =>
                          src.id === sourceId ? { ...src, completed: !src.completed } : src
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const addTopicMaterial = (
      subjectId: string,
      topicId: string,
      material: TopicStudyMaterial
    ) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        generatedMaterials: [material, ...(top.generatedMaterials ?? [])],
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const deleteTopicMaterial = (subjectId: string, topicId: string, materialId: string) => {
      if (remote) return;
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        generatedMaterials: (top.generatedMaterials ?? []).filter(
                          (m) => m.id !== materialId
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const toggleTopicMaterialFavorite = (
      subjectId: string,
      topicId: string,
      materialId: string
    ) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        generatedMaterials: (top.generatedMaterials ?? []).map((mat) =>
                          mat.id === materialId ? { ...mat, favorite: !mat.favorite } : mat
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const toggleTopicMaterialCompleted = (
      subjectId: string,
      topicId: string,
      materialId: string
    ) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                topics: sub.topics.map((top) =>
                  top.id === topicId
                    ? {
                        ...top,
                        generatedMaterials: (top.generatedMaterials ?? []).map((mat) =>
                          mat.id === materialId ? { ...mat, completed: !mat.completed } : mat
                        ),
                      }
                    : top
                ),
              }
            : sub
        ),
      }));
    };

    const addMaterial: StudyContextValue['addMaterial'] = (payload) => {
      if (remote) return;
      const newMat: StudyMaterial = {
        id: `mat-${Date.now()}`,
        subjectId: payload.subjectId,
        topicId: payload.topicId,
        title: payload.title,
        type: payload.type,
        durationOrSize: payload.durationOrSize,
        updatedAt: getTodayInSaoPauloISO(),
        favorite: false,
        completed: false,
        description: payload.description,
        contentSnippet: payload.contentSnippet,
        externalUrl: payload.externalUrl,
        isDemo: false,
      };
      setState((prev) => ({ ...prev, materials: [newMat, ...prev.materials] }));
    };

    const toggleMaterialFavorite = (materialId: string) => {
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === materialId ? { ...m, favorite: !m.favorite } : m
        ),
      }));
    };

    const toggleMaterialCompleted = (materialId: string) => {
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === materialId ? { ...m, completed: !m.completed } : m
        ),
      }));
    };

    const addTask: StudyContextValue['addTask'] = (payload) => {
      const subject = state.subjects.find((s) => s.id === payload.subjectId);
      const category: AppointmentCategory =
        payload.category ??
        (payload.subjectId ? 'Sessão de estudo' : 'Compromisso pessoal');
      const endDateISO = payload.endDateISO || payload.dateISO;
      const startTime = payload.allDay ? '00:00' : payload.time || '09:00';
      const endTime = payload.allDay ? '23:59' : payload.endTime || startTime;

      const newTask: StudyTask = {
        id: `tsk-${crypto.randomUUID()}`,
        subjectId: payload.subjectId,
        subjectCode: subject?.code ?? (category === 'Compromisso pessoal' ? 'Pessoal' : 'Geral'),
        title: payload.title,
        description: payload.description?.trim() || undefined,
        dateISO: payload.dateISO,
        endDateISO,
        time: startTime,
        endTime,
        allDay: Boolean(payload.allDay),
        durationMinutes:
          payload.durationMinutes ??
          computeDurationMinutes(payload.dateISO, endDateISO, startTime, endTime, payload.allDay),
        materialLabel: payload.materialLabel || 'Agenda',
        status: 'pending',
        category,
        type: payload.type ?? mapCategoryToTaskType(category),
        timezone: SAO_PAULO_TIMEZONE,
        reminders:
          payload.reminders ?? [
            {
              id: `rem-cfg-${Date.now()}`,
              minutesBefore: calendarConfig.defaultReminderMinutes,
              method: 'notification',
            },
          ],
      };
      setState((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    };

    const updateTask: StudyContextValue['updateTask'] = (taskId, patch) => {
      if(taskId.startsWith('google:')){void calendarSync.mutate(taskId,patch);return;}
      if(remote&&calendarSync.busy){window.alert('Aguarde a sincronização da agenda.');return;}
      setState((prev) => {
        const subjectsMap = new Map(prev.subjects.map((s) => [s.id, s]));
        return {
          ...prev,
          tasks: prev.tasks.map((task) => {
            if (task.id !== taskId) return task;
            const nextSubjectId =
              patch.subjectId !== undefined ? patch.subjectId : task.subjectId;
            const sub = nextSubjectId ? subjectsMap.get(nextSubjectId) : undefined;
            const nextCategory = patch.category ?? task.category ?? 'Sessão de estudo';
            const nextDateISO = patch.dateISO ?? task.dateISO;
            const nextEndDateISO = patch.endDateISO ?? task.endDateISO ?? nextDateISO;
            const nextAllDay = patch.allDay ?? task.allDay;
            const nextTime = nextAllDay ? '00:00' : (patch.time ?? task.time);
            const nextEndTime = nextAllDay ? '23:59' : (patch.endTime ?? task.endTime ?? nextTime);

            return {
              ...task,
              ...patch,
              subjectId: nextSubjectId,
              subjectCode:
                sub?.code ??
                patch.subjectCode ??
                (nextCategory === 'Compromisso pessoal' ? 'Pessoal' : 'Geral'),
              category: nextCategory,
              type: patch.type ?? mapCategoryToTaskType(nextCategory),
              dateISO: nextDateISO,
              endDateISO: nextEndDateISO,
              time: nextTime,
              endTime: nextEndTime,
              allDay: nextAllDay,
              durationMinutes:
                patch.durationMinutes ??
                computeDurationMinutes(
                  nextDateISO,
                  nextEndDateISO,
                  nextTime,
                  nextEndTime,
                  nextAllDay
                ),
              timezone: SAO_PAULO_TIMEZONE,
            };
          }),
        };
      });
    };

    const toggleTaskStatus = (taskId: string) => {
      if(taskId.startsWith('google:')){const current=calendarSync.tasks.find(t=>t.id===taskId);if(current)void calendarSync.mutate(taskId,{status:current.status==='done'?'pending':'done'});return;}
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, status: t.status === 'done' ? 'pending' : 'done' } : t
        ),
      }));
    };

    const deleteTask = (taskId: string) => {
      if(taskId.startsWith('google:')){if(window.confirm('Excluir também este compromisso da agenda Google?'))void calendarSync.mutate(taskId,null);return;}
      if(remote&&calendarSync.busy){window.alert('Aguarde a sincronização da agenda.');return;}
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
    };

    // Lembretes rápidos delegam diretamente para a fonte única de compromissos (state.tasks)
    const addReminder: StudyContextValue['addReminder'] = (payload) => {
      const category = mapReminderCatToAppointmentCat(payload.category);
      addTask({
        subjectId: payload.subjectId,
        title: payload.title,
        dateISO: payload.dateISO,
        endDateISO: payload.dateISO,
        time: payload.time || '09:00',
        endTime: payload.time || '10:00',
        allDay: false,
        category,
        reminders: [
          {
            id: `rem-cfg-${Date.now()}`,
            minutesBefore: calendarConfig.defaultReminderMinutes,
            method: 'notification',
          },
        ],
      });
    };

    const toggleReminder = (reminderId: string) => {
      toggleTaskStatus(reminderId);
    };

    const deleteReminder = (reminderId: string) => {
      deleteTask(reminderId);
    };

    const logStudySession = (subjectId: string, minutes: number, accuracy?: number) => {
      const newSession: StudySessionLog = {
        id: `ses-${Date.now()}`,
        subjectId,
        modality: 'Livre',
        dateISO: getTodayInSaoPauloISO(),
        minutes,
        accuracy,
      };
      setState((prev) => ({
        ...prev,
        sessions: [...prev.sessions, newSession],
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? { ...sub, studiedHours: Number((sub.studiedHours + minutes / 60).toFixed(1)) }
            : sub
        ),
      }));
      void academicWorkspaceService.saveStudySession(newSession);
    };

    const recordCompletedStudySession: StudyContextValue['recordCompletedStudySession'] = (
      payload
    ) => {
      const minutes = Math.max(1, Math.round(payload.minutes));
      const sessionId = `ses-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const todayISO = getTodayInSaoPauloISO();
      const nowISO = new Date().toISOString();

      setState((prev) => {
        // Considerar apenas tentativas reais prévias para classificar 1ª tentativa vs repetição
        const priorCounts = new Map<string, number>();
        for (const attempt of prev.questionAttempts ?? []) {
          if (attempt.isDemo) continue;
          priorCounts.set(attempt.questionId, (priorCounts.get(attempt.questionId) ?? 0) + 1);
        }

        const createdAttempts: QuestionAttemptRecord[] = (payload.questionAttempts ?? []).map(
          (item, idx) => {
            const prevCount = priorCounts.get(item.questionId) ?? 0;
            const nextCount = prevCount + 1;
            priorCounts.set(item.questionId, nextCount);
            return {
              id: `qa-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
              sessionId,
              questionId: item.questionId,
              subjectId: payload.subjectId,
              topicId: item.topicId ?? payload.topicId,
              materialId: item.materialId,
              dateISO: todayISO,
              answeredAtISO: nowISO,
              isCorrect: item.isCorrect,
              isFirstAttempt: prevCount === 0,
              attemptNumber: nextCount,
              isDemo: false,
            };
          }
        );

        const firstAttempts = createdAttempts.filter((a) => a.isFirstAttempt);
        const repeatedAttempts = createdAttempts.filter((a) => !a.isFirstAttempt);

        const newSession: StudySessionLog = {
          id: sessionId,
          subjectId: payload.subjectId,
          topicId: payload.topicId,
          materialIds: payload.materialIds,
          quizTitle: payload.quizTitle,
          modality: payload.modality,
          dateISO: todayISO,
          startedAtISO: payload.startedAtISO,
          completedAtISO: nowISO,
          minutes,
          totalQuestions: payload.totalQuestions,
          correctAnswers: payload.correctAnswers,
          wrongAnswers: payload.wrongAnswers,
          firstAttemptQuestions:
            createdAttempts.length > 0 ? firstAttempts.length : undefined,
          firstAttemptCorrect:
            createdAttempts.length > 0
              ? firstAttempts.filter((a) => a.isCorrect).length
              : undefined,
          repeatedQuestions:
            createdAttempts.length > 0 ? repeatedAttempts.length : undefined,
          repeatedCorrect:
            createdAttempts.length > 0
              ? repeatedAttempts.filter((a) => a.isCorrect).length
              : undefined,
          accuracy: payload.accuracy,
          cardsReviewed: payload.cardsReviewed,
          selfAssessedKnown: payload.selfAssessedKnown,
          selfAssessedReview: payload.selfAssessedReview,
          isDemo: false,
        };

        void academicWorkspaceService.saveStudySession(newSession);
        if (createdAttempts.length > 0) {
          void academicWorkspaceService.saveQuestionAttempts(createdAttempts);
        }

        return {
          ...prev,
          sessions: [...prev.sessions, newSession],
          questionAttempts: [...(prev.questionAttempts ?? []), ...createdAttempts],
          subjects: prev.subjects.map((sub) =>
            sub.id === payload.subjectId
              ? { ...sub, studiedHours: Number((sub.studiedHours + minutes / 60).toFixed(1)) }
              : sub
          ),
        };
      });
    };

    const resetDemoData = () => {
      if (remote) return;
      const fresh = studyRepository.reset();
      setState(fresh);
      setSelectedSubjectId(null);
      setFocusMode(false);
    };

    return {
      state:visibleState,
      remote,
      historyStatus, workspaceStatus,retryWorkspace,reloadWorkspace,
      retryHistory,
      activeRoute,
      setActiveRoute,
      searchQuery,
      setSearchQuery,
      selectedDateISO,
      setSelectedDateISO,
      selectedSubjectId,
      setSelectedSubjectId,
      selectedTopicId,
      setSelectedTopicId,
      activeMaterial,
      setActiveMaterial,
      focusMode,
      setFocusMode,
      calendarConfig:displayedCalendarConfig,
      calendarSync,
      updateCalendarConfig,
      resetCalendarConfig,
      updateProfile,
      updatePreferences,
      addSubject,
      renameSubject,
      toggleArchiveSubject,
      deleteSubject,
      toggleTopic,
      addTopic,
      renameTopic,
      moveTopic,
      toggleArchiveTopic,
      addTopicSources,
      renameTopicSource,
      deleteTopicSource,
      toggleTopicSourceFavorite,
      toggleTopicSourceCompleted,
      addTopicMaterial,
      deleteTopicMaterial,
      toggleTopicMaterialFavorite,
      toggleTopicMaterialCompleted,
      addMaterial,
      toggleMaterialFavorite,
      toggleMaterialCompleted,
      addTask,
      updateTask,
      toggleTaskStatus,
      deleteTask,
      addReminder,
      toggleReminder,
      deleteReminder,
      logStudySession,
      recordCompletedStudySession,
      resetDemoData,
    };
  }, [
    state,
    remote,
    historyStatus, workspaceStatus,retryWorkspace,reloadWorkspace,
    retryHistory,
    activeRoute,
    setActiveRoute,
    searchQuery,
    selectedDateISO,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedTopicId,
    activeMaterial,
    focusMode,
    calendarConfig,visibleState,displayedCalendarConfig,calendarSync,
  ]);

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy deve ser usado dentro de StudyProvider');
  return ctx;
}
