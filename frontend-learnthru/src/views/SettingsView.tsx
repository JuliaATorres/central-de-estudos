import type { RemoteData } from '../remote/RemoteGate';
import type { IntegrationStatus } from '../remote/api';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Camera,
  Check,
  Cloud,
  Database,
  Download,
  FileText,
  Globe,
  HardDrive,
  Info,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { GoogleCalendarModal } from '../components/agenda/GoogleCalendarModal';
import { Modal } from '../components/ui/Modal';
import { useStudy } from '../context/StudyContext';
import { DEFAULT_PREFERENCES, DEFAULT_PROFILE_AVATAR, DEMO_DATA_LABEL } from '../data/initialData';
import { ACADEMIC_BACKEND_CONFIG } from '../services/academicWorkspaceService';
import {
  DefaultAgendaViewMode,
  IntegrationConnectionState,
  StudyTextSize,
} from '../types/study';
import { getTodayInSaoPauloISO } from '../utils/date';

type DestructiveActionKind =
  | 'clear_demo'
  | 'clear_history'
  | 'clear_personal_data'
  | 'sign_out';

interface IntegrationCardItem {
  id: string;
  name: string;
  purpose: string;
  status: IntegrationConnectionState;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_BADGE: Record<
  IntegrationConnectionState,
  { label: string; className: string }
> = {
  connected: {
    label: 'Conectada',
    className: 'bg-[#E7F4EC] text-[#26734D] border-[#26734D]/20',
  },
  disconnected: {
    label: 'Desconectada',
    className: 'bg-[#F6F5FA] text-[#526074] border-[#D6DDE6]',
  },
  unavailable: {
    label: 'Indisponível',
    className: 'bg-[#FCE8EC] text-[#A52F48] border-[#F08B94]/60',
  },
  awaiting_config: {
    label: 'Aguardando configuração',
    className: 'bg-[#EAF0F5] text-[#25354F] border-[#9EACC9]/70',
  },
};

async function readAndResizeProfileAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao carregar a imagem.'));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Não foi possível preparar a imagem.'));
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Imagem inválida.'));
    img.src = dataUrl;
  });
}

export function SettingsView({remoteData}: {remoteData?: RemoteData} = {}) {
  const remote = Boolean(remoteData);
  const [serviceStatus,setServiceStatus] = useState<IntegrationStatus|null>(null);
  const {
    state,
    calendarConfig,
    updateProfile,
    updatePreferences,
  } = useStudy();

  // --- Estado de Perfil Pessoal ---
  const [name, setName] = useState(state.profile.name);
  const [course, setCourse] = useState(state.profile.course);
  const [semester, setSemester] = useState(state.profile.semester);
  const [institution, setInstitution] = useState(state.profile.institution ?? '');
  const [avatar, setAvatar] = useState(state.profile.avatar);
  const [avatarError, setAvatarError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Estado de Preferências ---
  const prefs = state.preferences ?? DEFAULT_PREFERENCES;
  const [language, setLanguage] = useState<'pt-BR'>(prefs.language);
  const [timezone, setTimezone] = useState(prefs.timezone);
  const [notificationsEnabled, setNotificationsEnabled] = useState(prefs.notificationsEnabled);
  const [upcomingExamsAlerts, setUpcomingExamsAlerts] = useState(prefs.upcomingExamsAlerts);
  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState(prefs.defaultReminderMinutes);
  const [studyTextSize, setStudyTextSize] = useState<StudyTextSize>(prefs.studyTextSize);
  const [defaultAgendaView, setDefaultAgendaView] = useState<DefaultAgendaViewMode>(
    prefs.defaultAgendaView
  );

  // --- Feedback de salvamento / exportação / etapa visual ---
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'info'>('success');

  // --- Verificação real de disponibilidade do backend (sem simulação) ---
  const [backendStatus, setBackendStatus] = useState<IntegrationConnectionState>('awaiting_config');
  const [backendCheckedAt, setBackendCheckedAt] = useState<string | null>(null);
  const [isCheckingBackend, setIsCheckingBackend] = useState(false);

  // --- Modais ---
  const [isGoogleCalendarModalOpen, setIsGoogleCalendarModalOpen] = useState(false);
  const [isStorageModalOpen, setIsStorageModalOpen] = useState(false);
  const [isManageDataModalOpen, setIsManageDataModalOpen] = useState(false);
  const [destructiveAction, setDestructiveAction] = useState<DestructiveActionKind | null>(null);
  const [explicitConfirmChecked, setExplicitConfirmChecked] = useState(false);

  const configuredApiUrl = (import.meta.env.VITE_ACADEMIC_API_URL ?? '').trim();
  const hasConfiguredBackend = Boolean(configuredApiUrl);
  const hasValidSession = Boolean(remoteData?.session.signedIn);

  useEffect(() => {
    setName(state.profile.name);
    setCourse(state.profile.course);
    setSemester(state.profile.semester);
    setInstitution(state.profile.institution ?? '');
    setAvatar(state.profile.avatar);
  }, [state.profile]);

  useEffect(()=>{setLanguage(prefs.language);setTimezone(prefs.timezone);setNotificationsEnabled(prefs.notificationsEnabled);setUpcomingExamsAlerts(prefs.upcomingExamsAlerts);setDefaultReminderMinutes(prefs.defaultReminderMinutes);setStudyTextSize(prefs.studyTextSize);setDefaultAgendaView(prefs.defaultAgendaView)},[prefs]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatar]);

  const showBanner = useCallback((msg: string, tone: 'success' | 'info' = 'success') => {
    setFeedbackMessage(msg);
    setFeedbackTone(tone);
  }, []);

  const checkBackendAvailability = useCallback(
    async (manualTrigger = false) => {
      if (remoteData) {
        setIsCheckingBackend(true);
        try {setServiceStatus(await remoteData.session.integrationStatus());setBackendStatus('connected');}
        catch {setBackendStatus('unavailable');setServiceStatus(null);}
        finally {setIsCheckingBackend(false);}
        return;
      }
      if (!hasConfiguredBackend) {
        setBackendStatus('awaiting_config');
        if (manualTrigger) {
          setBackendCheckedAt(
            new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          );
          showBanner(
            'Protótipo local ainda não conectado ao servidor de produção. Nenhuma indisponibilidade de servidor foi detectada.',
            'info'
          );
        }
        return;
      }

      setIsCheckingBackend(true);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      try {
        const base = ACADEMIC_BACKEND_CONFIG.apiBaseUrl.replace(/\/$/, '');
        const res = await fetch(`${base}/health`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const contentType = res.headers.get('content-type') ?? '';
        if (res.ok && contentType.includes('application/json')) {
          setBackendStatus('connected');
        } else {
          setBackendStatus('unavailable');
        }
      } catch {
        setBackendStatus('unavailable');
      } finally {
        window.clearTimeout(timeoutId);
        setIsCheckingBackend(false);
        setBackendCheckedAt(
          new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        );
      }
    },
    [hasConfiguredBackend, showBanner, remoteData]
  );

  useEffect(() => {
    void checkBackendAvailability(false);
  }, [checkBackendAvailability]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setAvatarError('');
      const resized = await readAndResizeProfileAvatar(file);
      setAvatar(resized);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      name: name.trim() || 'Júlia',
      course: course.trim() || 'Medicina',
      semester: semester.trim(),
      institution: institution.trim(),
      avatar,
    });
    showBanner(remote?'Perfil atualizado. Confira a confirmação de sincronização no topo.':'Perfil pessoal salvo localmente.', 'success');
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      language,
      timezone,
      notificationsEnabled,
      upcomingExamsAlerts,
      defaultReminderMinutes,
      studyTextSize,
      defaultAgendaView,
    });
    showBanner(remote?'Preferências atualizadas. Confira a confirmação de sincronização no topo.':'Preferências de estudo e interface atualizadas.', 'success');
  };

  // --- Cálculos reais para Armazenamento e Prévia de Impacto ---
  const storageStats = useMemo(() => {
    let localBytes = 0;
    try {
      const serialized = remote ? '' : (window.localStorage.getItem('learnthru.study.state.v2') ?? '');
      localBytes = new Blob([serialized]).size;
    } catch {
      localBytes = new Blob([JSON.stringify(state)]).size;
    }

    const totalTopics = state.subjects.reduce((sum, s) => sum + s.topics.length, 0);
    const totalSources = state.subjects.reduce(
      (sum, s) => sum + s.topics.reduce((tSum, t) => tSum + (t.sources?.length ?? 0), 0),
      0
    );
    const totalGeneratedMaterials = state.subjects.reduce(
      (sum, s) => sum + s.topics.reduce((tSum, t) => tSum + (t.generatedMaterials?.length ?? 0), 0),
      0
    );
    const realSessionsCount = state.sessions.filter((s) => !s.isDemo).length;
    const demoSessionsCount = state.sessions.filter((s) => Boolean(s.isDemo)).length;
    const realAttemptsCount = state.questionAttempts.filter((a) => !a.isDemo).length;
    const demoAttemptsCount = state.questionAttempts.filter((a) => Boolean(a.isDemo)).length;

    return {
      kbLabel: `${Math.round(localBytes / 1024)} KB`,
      subjectsCount: state.subjects.length,
      topicsCount: totalTopics,
      sourcesCount: totalSources,
      materialsCount: totalGeneratedMaterials + state.materials.length,
      tasksCount: state.tasks.length,
      realSessionsCount,
      demoSessionsCount,
      realAttemptsCount,
      demoAttemptsCount,
    };
  }, [state]);

  const handleExportHistory = () => {
    const payload = {
      exportedAtISO: new Date().toISOString(),
      application: 'Central de Estudos',
      note: 'Exportação local sem credenciais ou tokens privados. Dados reais e demonstrativos são mantidos separados.',
      profile: {
        name: state.profile.name,
        course: state.profile.course,
        semester: state.profile.semester,
        institution: state.profile.institution || undefined,
        authenticatedEmail: state.profile.email || null,
      },
      preferences: state.preferences,
      disciplines: state.subjects,
      appointments: state.tasks,
      realStudyHistory: {
        sessions: state.sessions.filter((s) => !s.isDemo),
        questionAttempts: state.questionAttempts.filter((a) => !a.isDemo),
      },
      demonstrativeSampleData: {
        label: DEMO_DATA_LABEL,
        sessions: state.sessions.filter((s) => Boolean(s.isDemo)),
        questionAttempts: state.questionAttempts.filter((a) => Boolean(a.isDemo)),
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-estudos-${getTodayInSaoPauloISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showBanner('Histórico de estudos exportado em arquivo JSON.', 'success');
  };

  const openDestructivePreview = (kind: DestructiveActionKind) => {
    setExplicitConfirmChecked(false);
    setDestructiveAction(kind);
  };

  const handleConfirmVisualStageDestructiveAction = () => {
    if (!explicitConfirmChecked || !destructiveAction) return;
    if (destructiveAction === 'sign_out' && remoteData) {if(window.confirm('Sair? Alterações ainda não confirmadas pelo servidor poderão ser perdidas.'))remoteData.logout(); return;}
    const labels: Record<DestructiveActionKind, string> = {
      clear_demo:
        'Etapa visual: a limpeza de dados demonstrativos foi simulada após confirmação explícita, sem alterar seus registros locais.',
      clear_history:
        'Etapa visual: a exclusão do histórico de estudos foi apenas pré-visualizada nesta etapa, preservando todos os seus dados.',
      clear_personal_data:
        'Etapa visual: nenhuma exclusão real de dados pessoais foi executada nesta versão de validação.',
      sign_out:
        'Etapa visual: não há sessão autenticada ativa no servidor; seus dados locais permaneceram preservados.',
    };
    const msg = labels[destructiveAction];
    setDestructiveAction(null);
    setIsManageDataModalOpen(false);
    setExplicitConfirmChecked(false);
    showBanner(msg, 'info');
  };

  const googleAccountState: IntegrationConnectionState = hasValidSession
    ? 'connected'
    : 'disconnected';
  const googleCalendarState: IntegrationConnectionState =
    calendarConfig.status === 'connected' && hasValidSession
      ? 'connected'
      : calendarConfig.status === 'oauth_pending'
        ? 'awaiting_config'
        : 'disconnected';

  const integrationsList: IntegrationCardItem[] = [
    {
      id: 'google_account',
      name: 'Conta Google',
      purpose: 'Autenticação e identificação da estudante',
      status: googleAccountState,
      detail: hasValidSession
        ? `Conta autenticada: ${state.profile.email}`
        : 'Conta desconectada: nenhuma sessão OAuth ativa no momento. O acesso poderá ser conectado quando o fluxo de autenticação for habilitado.',
      icon: User,
    },
    {
      id: 'notebooklm',
      name: 'NotebookLM',
      purpose: 'Geração de resumos, questões e flashcards sob demanda',
      status:
        serviceStatus?.notebooklm === 'connected' && hasValidSession
          ? 'connected'
          : backendStatus === 'unavailable'
            ? 'unavailable'
            : 'awaiting_config',
      detail:
        backendStatus === 'unavailable'
          ? 'O servidor configurado não respondeu à verificação de disponibilidade.'
          : serviceStatus?.notebooklm === 'connected' ? 'Conexão verificada no servidor.' : 'Aguardando autorização e configuração do serviço.',
      icon: Sparkles,
    },
    {
      id: 'google_drive',
      name: 'Google Drive',
      purpose: 'Armazenamento dos documentos PDF originais',
      status:
        serviceStatus?.drive === 'connected' && hasValidSession
          ? 'connected'
          : backendStatus === 'unavailable'
            ? 'unavailable'
            : 'awaiting_config',
      detail:
        serviceStatus?.drive === 'connected' ? 'Conexão verificada no servidor.' : 'Aguardando autorização e configuração do Drive.',
      icon: HardDrive,
    },
    {
      id: 'google_calendar',
      name: 'Google Agenda',
      purpose: 'Compromissos acadêmicos e notificações externas',
      status: googleCalendarState,
      detail: calendarConfig.accountEmail && hasValidSession
        ? `Conta configurada: ${calendarConfig.accountEmail}`
        : remote?'Envio voluntário disponível: autorize o Google Agenda ao exportar um compromisso.':'Autorização OAuth ainda não vinculada.',
      icon: Calendar,
    },
    {
      id: 'study_backend',
      name: 'Central de Estudos',
      purpose: 'Servidor de produção e persistência remota',
      status: backendStatus,
      detail:
        backendStatus === 'connected'
          ? 'Serviço de API respondendo normalmente.'
          : backendStatus === 'unavailable'
            ? `O servidor configurado em ${configuredApiUrl} não respondeu${backendCheckedAt ? ` (verificado às ${backendCheckedAt})` : ''}.`
            : `Protótipo local ainda não conectado ao servidor de produção (aguardando configuração de ambiente)${backendCheckedAt ? ` · verificado às ${backendCheckedAt}` : ''}.`,
      icon: Server,
    },
  ];

  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const shouldShowFallbackAvatar = avatarFailed || !avatar;

  const destructivePreviewContent = useMemo(() => {
    switch (destructiveAction) {
      case 'clear_demo':
        return {
          title: 'Prévia de impacto: remover dados demonstrativos',
          summary:
            'Esta ação removeria exclusivamente os registros marcados como demonstrativos fictícios, preservando suas anotações e resultados reais.',
          impacts: [
            `${storageStats.demoSessionsCount} sessões demonstrativas de estudo`,
            `${storageStats.demoAttemptsCount} respostas demonstrativas de questões`,
            'Materiais demonstrativos iniciais marcados como exemplo',
          ],
          confirmLabel: 'Confirmar solicitação (etapa visual)',
        };
      case 'clear_history':
        return {
          title: 'Prévia de impacto: limpar histórico de estudos',
          summary:
            'Esta ação removeria os registros de simulados, tentativas de questões e sessões concluídas armazenados localmente.',
          impacts: [
            `${storageStats.realSessionsCount} sessões reais registradas e ${storageStats.demoSessionsCount} demonstrativas`,
            `${storageStats.realAttemptsCount} tentativas reais e ${storageStats.demoAttemptsCount} demonstrativas`,
            'Os indicadores da aba Desempenho voltariam ao estado vazio',
          ],
          confirmLabel: 'Confirmar solicitação (etapa visual)',
        };
      case 'clear_personal_data':
        return {
          title: 'Prévia de impacto: remover dados pessoais e locais',
          summary:
            'Esta ação apagaria todas as informações personalizadas salvas neste navegador, sem possibilidade de recuperação local se não houver exportação prévia.',
          impacts: [
            `Perfil acadêmico, preferências e foto de ${state.profile.name}`,
            `${storageStats.subjectsCount} disciplinas, ${storageStats.topicsCount} tópicos e ${storageStats.sourcesCount} fontes`,
            `${storageStats.tasksCount} compromissos da Agenda e ${storageStats.materialsCount} materiais`,
          ],
          confirmLabel: 'Confirmar solicitação (etapa visual)',
        };
      case 'sign_out':
        return {
          title: 'Encerrar a sessão',
          summary:
            'Quando uma conta estiver autenticada, o encerramento revoga o acesso ativo nesta estação mantendo suas configurações locais seguras.',
          impacts: [
            state.profile.email
              ? `Desconectar a sessão de ${state.profile.email}`
              : 'Nenhuma conta autenticada vinculada neste momento',
            'Seus dados salvos localmente neste navegador não serão apagados',
          ],
          confirmLabel: 'Confirmar encerramento (etapa visual)',
        };
      default:
        return null;
    }
  }, [destructiveAction, storageStats, state.profile.email, state.profile.name]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-[24px] font-bold text-[#344052] leading-8">Configurações</h1>
        <p className="text-[13.5px] text-[#526074] mt-0.5">
          Gerencie seu perfil acadêmico, preferências de estudo, integrações e privacidade.
        </p>
      </div>

      {/* Feedback de ações */}
      {feedbackMessage && (
        <div
          role="status"
          className={`rounded-[10px] px-4 py-3 text-[13.5px] font-semibold flex items-center justify-between gap-3 border ${
            feedbackTone === 'success'
              ? 'bg-[#E7F4EC] text-[#26734D] border-[#26734D]/20'
              : 'bg-[#EAF0F5] text-[#25354F] border-[#9EACC9]'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedbackTone === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-[#3B599A]" />
            )}
            <span>{feedbackMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-[12px] font-bold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* 1. Perfil pessoal */}
      <section
        aria-labelledby="settings-profile-heading"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70"
      >
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h2 id="settings-profile-heading" className="text-[16px] font-bold text-[#344052]">
              Perfil pessoal
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              Informações de exibição usadas na sua Central de Estudos.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-6">
          {/* Fotografia personalizável */}
          <div>
            <span className="block text-[13px] font-semibold text-[#344052] mb-3">
              Fotografia personalizável
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-[#EAF0F5] border-2 border-[#D6DDE6] shrink-0">
                {shouldShowFallbackAvatar ? (
                  <div className="w-full h-full flex items-center justify-center bg-[#A3B1D5] text-[#25354F] text-xl font-bold">
                    {initials || 'J'}
                  </div>
                ) : (
                  <img
                    src={avatar}
                    alt={`Foto atual de ${name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="sr-only"
                  id="settings-photo-upload"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px]"
                >
                  <Camera className="w-4 h-4" />
                  <span>Alterar foto</span>
                </button>

                {avatar !== DEFAULT_PROFILE_AVATAR && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarError('');
                      setAvatar(DEFAULT_PROFILE_AVATAR);
                    }}
                    className="lt-btn lt-btn--subtle !min-h-[40px] !px-4"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar padrão</span>
                  </button>
                )}

                {avatar !== '' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarError('');
                      setAvatar('');
                    }}
                    className="lt-btn lt-btn--subtle !min-h-[40px] !px-4"
                  >
                    Usar iniciais
                  </button>
                )}
              </div>
            </div>
            {avatarError && (
              <p className="mt-2 text-[12.5px] font-medium text-[#A52F48]">{avatarError}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Nome de exibição
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Júlia"
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="prof-course" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Curso
              </label>
              <input
                id="prof-course"
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="Ex.: Medicina"
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="prof-institution" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Instituição de ensino <span className="text-[#526074] font-normal">(opcional)</span>
              </label>
              <input
                id="prof-institution"
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex.: Faculdade de Medicina"
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="prof-sem" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Período / Semestre <span className="text-[#526074] font-normal">(opcional)</span>
              </label>
              <input
                id="prof-sem"
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="Ex.: 4º período"
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA] focus:bg-white"
              />
            </div>
          </div>

          {/* E-mail da conta autenticada (nunca atribui conta Google fictícia) */}
          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-[#344052]">E-mail da conta autenticada</p>
              <p className="text-[13.5px] text-[#526074] mt-0.5 break-all">
                {state.profile.email
                  ? state.profile.email
                  : 'Nenhuma conta Google autenticada no momento'}
              </p>
              <p className="text-[11.5px] text-[#526074] mt-1">
                O e-mail é preenchido automaticamente após autenticação oficial da Conta Google.
              </p>
            </div>
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-[8px] border text-[12px] font-semibold shrink-0 self-start sm:self-center ${
                state.profile.email
                  ? STATUS_BADGE.connected.className
                  : STATUS_BADGE.disconnected.className
              }`}
            >
              {state.profile.email ? 'Autenticada' : 'Não autenticada'}
            </span>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar perfil
            </button>
          </div>
        </form>
      </section>

      {/* 2. Preferências */}
      <section
        aria-labelledby="settings-prefs-heading"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70"
      >
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h2 id="settings-prefs-heading" className="text-[16px] font-bold text-[#344052]">
              Preferências
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              Ajustes de idioma, fuso horário, notificações, leitura e visualização da agenda.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePreferences} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pref-language" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Idioma
              </label>
              <select
                id="pref-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'pt-BR')}
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA]"
              >
                <option value="pt-BR">Português (Brasil)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-timezone" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Fuso horário
              </label>
              <select
                id="pref-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA]"
              >
                <option value="America/Sao_Paulo">Brasília (America/Sao_Paulo)</option>
                <option value="America/Manaus">Manaus (America/Manaus)</option>
                <option value="America/Fortaleza">Fortaleza (America/Fortaleza)</option>
                <option value="America/Rio_Branco">Rio Branco (America/Rio_Branco)</option>
                <option value="UTC">UTC (Tempo Universal)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-agenda-view" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Visualização padrão da agenda
              </label>
              <select
                id="pref-agenda-view"
                value={defaultAgendaView}
                onChange={(e) => setDefaultAgendaView(e.target.value as DefaultAgendaViewMode)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#D6DDE6] rounded-[10px] text-[14px] text-[#344052] bg-[#F6F5FA]"
              >
                <option value="month">Mensal</option>
                <option value="week">Semanal</option>
                <option value="list">Lista de próximos compromissos</option>
              </select>
            </div>
          </div>

          {/* Tamanho do texto nos modos de estudo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4">
              <span className="block text-[13px] font-semibold text-[#344052] mb-2">
                Tamanho do texto nos modos de estudo
              </span>
              <div
                role="group"
                aria-label="Selecionar tamanho do texto nos modos de estudo"
                className="grid grid-cols-3 gap-1.5 p-1 rounded-[10px] bg-white border border-[#D6DDE6]"
              >
                {(
                  [
                    { id: 'sm', label: 'Pequeno' },
                    { id: 'md', label: 'Médio' },
                    { id: 'lg', label: 'Grande' },
                  ] as const
                ).map((opt) => {
                  const active = studyTextSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStudyTextSize(opt.id)}
                      aria-pressed={active}
                      className={`min-h-[36px] rounded-[7px] px-3 text-[13px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#3B599A] text-white'
                          : 'text-[#526074] hover:text-[#344052]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11.5px] text-[#526074] mt-2">
                Aplicado como padrão inicial ao abrir resumos no modo de leitura.
              </p>
            </div>

            {/* Preferências de notificações */}
            <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-[#344052]">
                <Bell className="w-4 h-4 text-[#3B599A]" />
                <span className="text-[13px] font-semibold">Preferências de notificações</span>
              </div>

              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#3B599A] rounded"
                />
                <span className="text-[13px] text-[#344052]">
                  Exibir lembretes e alertas configurados no painel lateral
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={upcomingExamsAlerts}
                  onChange={(e) => setUpcomingExamsAlerts(e.target.checked)}
                  className="w-4 h-4 accent-[#3B599A] rounded"
                />
                <span className="text-[13px] text-[#344052]">
                  Destacar alertas de provas e entregas cadastradas
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label htmlFor="pref-reminder-min" className="text-[12.5px] font-medium text-[#526074]">
                  Antecedência padrão:
                </label>
                <select
                  id="pref-reminder-min"
                  value={defaultReminderMinutes}
                  onChange={(e) => setDefaultReminderMinutes(Number(e.target.value))}
                  className="min-h-[36px] px-2.5 py-1 border border-[#D6DDE6] rounded-[8px] text-[13px] text-[#344052] bg-white"
                >
                  <option value={10}>10 minutos antes</option>
                  <option value={15}>15 minutos antes</option>
                  <option value={30}>30 minutos antes</option>
                  <option value={60}>1 hora antes</option>
                  <option value={1440}>1 dia antes</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar preferências
            </button>
          </div>
        </form>
      </section>

      {/* 3. Integrações */}
      <section
        aria-labelledby="settings-integrations-heading"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 id="settings-integrations-heading" className="text-[16px] font-bold text-[#344052]">
                Integrações
              </h2>
              <p className="text-[12.5px] text-[#526074]">
                Estado verificável dos serviços conectados à Central de Estudos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void checkBackendAvailability(true)}
            disabled={isCheckingBackend}
            className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCheckingBackend ? 'animate-spin' : ''}`} />
            <span>{isCheckingBackend ? 'Verificando...' : 'Verificar disponibilidade'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-[#526074] bg-[#F6F5FA] rounded-[10px] px-3.5 py-2.5 border border-[#D6DDE6]/60">
          <span>
            <strong className="text-[#344052]">Desconectada:</strong> pronta para login/autorização da estudante.
          </span>
          <span>
            <strong className="text-[#344052]">Aguardando configuração:</strong> ambiente remoto ainda não conectado ao protótipo.
          </span>
          <span>
            <strong className="text-[#344052]">Indisponível:</strong> servidor configurado sem resposta.
          </span>
        </div>

        <div className="divide-y divide-[#D6DDE6]/60 border border-[#D6DDE6]/70 rounded-[10px] overflow-hidden">
          {integrationsList.map((item) => {
            const Icon = item.icon;
            const badge = STATUS_BADGE[item.status];
            return (
              <div
                key={item.id}
                className="p-4 bg-white hover:bg-[#F6F5FA]/60 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[9px] bg-[#F6F5FA] border border-[#D6DDE6]/70 text-[#3B599A] grid place-items-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[14px] font-bold text-[#344052]">{item.name}</h3>
                      <span className="text-[12px] text-[#526074]">· {item.purpose}</span>
                    </div>
                    <p className="text-[12.5px] text-[#526074] mt-0.5 leading-5">{item.detail}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0 sm:ml-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-[8px] border text-[12px] font-semibold whitespace-nowrap ${badge.className}`}
                  >
                    {badge.label}
                  </span>

                  {item.id === 'google_calendar' && (
                    <button
                      type="button"
                      onClick={() => setIsGoogleCalendarModalOpen(true)}
                      className="lt-btn lt-btn--subtle !min-h-[34px] !px-3"
                    >
                      Preferências
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#526074]">
          <Lock className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
          <p>
            Por segurança, esta interface não solicita nem armazena senhas, cookies, tokens
            privados ou credenciais de banco de dados. Autorizações externas ocorrerão somente
            por fluxo oficial OAuth quando habilitado no servidor.
          </p>
        </div>
      </section>

      {/* 4. Dados e privacidade */}
      <section
        aria-labelledby="settings-privacy-heading"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h2 id="settings-privacy-heading" className="text-[16px] font-bold text-[#344052]">
              Dados e privacidade
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              Exporte seus registros, consulte o armazenamento local e gerencie seus dados com transparência.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Exportar histórico */}
          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[#344052]">
                <Download className="w-4 h-4 text-[#3B599A]" />
                <h3 className="text-[14px] font-bold">Exportar histórico de estudos</h3>
              </div>
              <p className="text-[12.5px] text-[#526074] mt-1 leading-5">
                Baixe um arquivo JSON com suas disciplinas, tópicos, compromissos e sessões
                registradas, mantendo dados reais e demonstrativos separados.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportHistory}
              className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px] self-start"
            >
              <Download className="w-4 h-4" />
              <span>Exportar JSON</span>
            </button>
          </div>

          {/* Informações sobre armazenamento */}
          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[#344052]">
                <Database className="w-4 h-4 text-[#3B599A]" />
                <h3 className="text-[14px] font-bold">Informações sobre armazenamento</h3>
              </div>
              <p className="text-[12.5px] text-[#526074] mt-1 leading-5 tabular-nums">
                Uso local atual: {storageStats.kbLabel} no navegador · {storageStats.subjectsCount}{' '}
                disciplinas e {storageStats.realSessionsCount + storageStats.demoSessionsCount} sessões.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsStorageModalOpen(true)}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 border border-[#D6DDE6] bg-white self-start"
            >
              <FileText className="w-4 h-4 text-[#3B599A]" />
              <span>Consultar detalhes</span>
            </button>
          </div>

          {/* Gerenciar dados pessoais */}
          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[#344052]">
                <Shield className="w-4 h-4 text-[#3B599A]" />
                <h3 className="text-[14px] font-bold">Gerenciar dados pessoais</h3>
              </div>
              <p className="text-[12.5px] text-[#526074] mt-1 leading-5">
                Revise o que está salvo neste navegador e visualize a prévia de impacto de ações de
                limpeza com confirmação explícita.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsManageDataModalOpen(true)}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 border border-[#D6DDE6] bg-white self-start"
            >
              <span>Gerenciar dados</span>
            </button>
          </div>

          {/* Encerrar a sessão */}
          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[#344052]">
                <LogOut className="w-4 h-4 text-[#A52F48]" />
                <h3 className="text-[14px] font-bold">Encerrar a sessão</h3>
              </div>
              <p className="text-[12.5px] text-[#526074] mt-1 leading-5">
                {hasValidSession
                  ? 'Finalize o acesso autenticado nesta estação sem remover seu progresso salvo localmente.'
                  : 'Disponível apenas quando houver uma sessão autenticada ativa. Nenhuma conta está conectada agora.'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasValidSession}
              onClick={() => openDestructivePreview('sign_out')}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 border border-[#F08B94]/70 bg-white text-[#A52F48] hover:bg-[#FCE8EC] disabled:border-[#D6DDE6] self-start"
            >
              <LogOut className="w-4 h-4" />
              <span>Encerrar sessão</span>
            </button>
          </div>
        </div>
      </section>

      {/* Modal de preferências do Google Agenda */}
      <GoogleCalendarModal
        open={isGoogleCalendarModalOpen}
        onClose={() => setIsGoogleCalendarModalOpen(false)}
      />

      {/* Modal: Informações sobre armazenamento */}
      <Modal
        open={isStorageModalOpen}
        onClose={() => setIsStorageModalOpen(false)}
        title="Informações sobre armazenamento"
        footer={
          <button
            type="button"
            onClick={() => setIsStorageModalOpen(false)}
            className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
          >
            Fechar
          </button>
        }
      >
        <div className="space-y-4 text-[13.5px] text-[#344052]">
          <p className="text-[#526074] leading-5">
            Enquanto o servidor remoto não está vinculado, suas alterações ficam salvas exclusivamente
            no armazenamento local deste navegador.
          </p>

          <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 divide-y divide-[#D6DDE6]/60 tabular-nums">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Espaço local ocupado</span>
              <span className="font-bold text-right">{storageStats.kbLabel}</span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Disciplinas / Tópicos</span>
              <span className="font-bold text-right">
                {storageStats.subjectsCount} / {storageStats.topicsCount}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Fontes PDF / Materiais</span>
              <span className="font-bold text-right">
                {storageStats.sourcesCount} / {storageStats.materialsCount}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Compromissos na Agenda</span>
              <span className="font-bold text-right">{storageStats.tasksCount}</span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Sessões reais / Tentativas reais</span>
              <span className="font-bold text-[#3B599A] text-right">
                {storageStats.realSessionsCount} / {storageStats.realAttemptsCount}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#526074]">Registros demonstrativos fictícios</span>
              <span className="font-bold text-right">
                {storageStats.demoSessionsCount} sessões · {storageStats.demoAttemptsCount} questões
              </span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Gerenciar dados pessoais */}
      <Modal
        open={isManageDataModalOpen}
        onClose={() => setIsManageDataModalOpen(false)}
        title="Gerenciar dados pessoais"
        footer={
          <button
            type="button"
            onClick={() => setIsManageDataModalOpen(false)}
            className="lt-btn lt-btn--subtle !min-h-[40px] !px-5 !rounded-full"
          >
            Fechar
          </button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-[10px] bg-[#EAF0F5] border border-[#9EACC9]/70 px-3.5 py-2.5 text-[12.5px] text-[#25354F] flex items-start gap-2">
            <Info className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
            <p>
              Nenhuma exclusão real é executada durante esta etapa visual. As ações abaixo exibem a
              prévia de impacto real e exigem confirmação explícita.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-bold text-[#344052]">
                  Remover apenas dados demonstrativos
                </p>
                <p className="text-[12px] text-[#526074]">
                  {storageStats.demoSessionsCount} sessões e {storageStats.demoAttemptsCount} tentativas
                  de exemplo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDestructivePreview('clear_demo')}
                className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5 border border-[#D6DDE6] bg-white shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#A52F48]" />
                <span>Pré-visualizar</span>
              </button>
            </div>

            <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-bold text-[#344052]">
                  Limpar histórico de desempenho
                </p>
                <p className="text-[12px] text-[#526074]">
                  Remove sessões de simulados, flashcards e respostas registradas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDestructivePreview('clear_history')}
                className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5 border border-[#D6DDE6] bg-white shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#A52F48]" />
                <span>Pré-visualizar</span>
              </button>
            </div>

            <div className="rounded-[10px] bg-[#FCE8EC]/40 border border-[#F08B94]/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-bold text-[#A52F48]">
                  Excluir todos os dados pessoais locais
                </p>
                <p className="text-[12px] text-[#526074]">
                  Inclui perfil, preferências, disciplinas, fontes e agenda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDestructivePreview('clear_personal_data')}
                className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5 border border-[#F08B94] bg-white text-[#A52F48] shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Pré-visualizar</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Prévia de impacto e confirmação explícita (sem exclusão real nesta etapa visual) */}
      <Modal
        open={Boolean(destructivePreviewContent)}
        onClose={() => {
          setDestructiveAction(null);
          setExplicitConfirmChecked(false);
        }}
        title={destructivePreviewContent?.title ?? 'Confirmar ação'}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setDestructiveAction(null);
                setExplicitConfirmChecked(false);
              }}
              className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!explicitConfirmChecked}
              onClick={handleConfirmVisualStageDestructiveAction}
              className="lt-btn !min-h-[42px] !px-5 bg-[#A52F48] text-white hover:bg-[#8E253B] disabled:bg-[#D6DDE6] disabled:text-[#526074]"
            >
              {destructivePreviewContent?.confirmLabel ?? 'Confirmar'}
            </button>
          </>
        }
      >
        {destructivePreviewContent && (
          <div className="space-y-4">
            <div className="rounded-[10px] bg-[#FCE8EC] border border-[#F08B94]/70 p-3.5 flex items-start gap-2.5 text-[13px] text-[#A52F48]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-5">{destructivePreviewContent.summary}</p>
            </div>

            <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 p-4 space-y-2">
              <p className="text-[12.5px] font-bold text-[#344052]">Prévia de impacto:</p>
              <ul className="list-disc pl-5 space-y-1 text-[13px] text-[#526074]">
                {destructivePreviewContent.impacts.map((impact) => (
                  <li key={impact}>{impact}</li>
                ))}
              </ul>
            </div>

            <label className="flex items-start gap-3 rounded-[10px] border border-[#D6DDE6] p-3.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={explicitConfirmChecked}
                onChange={(e) => setExplicitConfirmChecked(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#A52F48] rounded shrink-0"
              />
              <span className="text-[13px] text-[#344052] leading-5">
                Li a prévia de impacto acima e compreendo que, nesta etapa visual, nenhuma exclusão
                real será executada sobre os dados salvos.
              </span>
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}
