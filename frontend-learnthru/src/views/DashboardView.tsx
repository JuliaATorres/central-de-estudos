import { useMemo } from 'react';
import { BookOpen, Calendar, ChevronRight, FileText, FolderOpen, Layers, Play } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import { StudyTask, Subject } from '../types/study';
import { formatDateDots, getTodayInSaoPauloISO } from '../utils/date';
import { HeroBooksIllustration } from '../components/illustrations/BrandIllustrations';

export function DashboardView() {
  const {
    state,
    setActiveRoute,
    setSelectedSubjectId,
    setSelectedDateISO,
    toggleTaskStatus,
  } = useStudy();

  const todayISO = useMemo(() => getTodayInSaoPauloISO(), []);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );
  const subjectsPreview = useMemo(() => activeSubjects.slice(0, 3), [activeSubjects]);

  // Compromissos acadêmicos futuros definidos pela própria estudante, em ordem cronológica
  const upcomingAppointments = useMemo(() => {
    return [...state.tasks]
      .filter((task) => (task.endDateISO || task.dateISO) >= todayISO)
      .sort((a, b) => {
        const dateCmp = a.dateISO.localeCompare(b.dateISO);
        if (dateCmp !== 0) return dateCmp;
        return a.time.localeCompare(b.time);
      })
      .slice(0, 6);
  }, [state.tasks, todayISO]);

  const getMaterialCountForSubject = (subject: Subject) => {
    return subject.topics
      .filter((t) => !t.archived)
      .reduce((sum, t) => sum + (t.generatedMaterials?.length ?? 0), 0);
  };

  const handleOpenSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setActiveRoute('subjects');
  };

  const handleOpenTaskAppointment = (task: StudyTask) => {
    setSelectedDateISO(task.dateISO);
    setActiveRoute('agenda');
  };

  const cardClasses: Record<Subject['variant'], { card: string; muted: string }> = {
    strong: {
      card: 'lt-class-card lt-class-card--strong',
      muted: 'text-white/90',
    },
    medium: {
      card: 'lt-class-card lt-class-card--medium',
      muted: 'text-[#17263E]',
    },
    soft: {
      card: 'lt-class-card lt-class-card--soft',
      muted: 'text-[#25354F]',
    },
  };

  return (
    <div className="space-y-7">
      {/* Banner principal com gradiente característico e ilustração isométrica */}
      <section
        aria-label="Boas-vindas"
        className="rounded-[10px] px-6 py-6 sm:px-7 sm:py-6 text-white grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(140px,36%)] items-center gap-4 min-h-[204px]"
        style={{ background: 'var(--hero-gradient)' }}
      >
        <div className="min-w-0">
          <h1 className="text-[20px] font-bold leading-7 text-white text-balance">
            Bem-vinda, {state.profile.name}!
          </h1>
          <p className="mt-2 text-[13.5px] leading-[20px] text-white/95 max-w-[42ch]">
            Sua central de estudos.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveRoute('study')}
              className="lt-btn !min-h-[38px] !py-2 !px-6 text-[13px] bg-[#293F6E] hover:bg-[#17263E] text-white border border-white/20"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Estudar agora</span>
            </button>
          </div>
        </div>

        <div className="flex justify-center sm:justify-end">
          <HeroBooksIllustration />
        </div>
      </section>

      {/* Seção Disciplinas — prévia limitada a 3 cards com acesso completo via "Ver todas" */}
      <section aria-labelledby="heading-subjects">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="heading-subjects" className="text-[16px] font-bold text-[#344052]">
            Disciplinas
          </h2>
          <button
            type="button"
            onClick={() => {
              setSelectedSubjectId(null);
              setActiveRoute('subjects');
            }}
            className="lt-btn lt-btn--subtle"
          >
            <span>Ver todas</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {subjectsPreview.length === 0 ? (
          <div className="rounded-[10px] bg-white border border-[#D6DDE6]/60 px-6 py-8 text-center">
            <FolderOpen className="w-6 h-6 text-[#7C90BC] mx-auto" />
            <p className="mt-2.5 text-[14px] font-semibold text-[#344052]">
              Nenhuma disciplina cadastrada
            </p>
            <p className="mt-1 text-[13px] text-[#526074]">
              Adicione suas disciplinas na aba Disciplinas para organizar seus conteúdos.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedSubjectId(null);
                setActiveRoute('subjects');
              }}
              className="mt-4 lt-btn lt-btn--primary !min-h-[38px] !py-2 !px-5 text-[13px]"
            >
              Ir para Disciplinas
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {subjectsPreview.map((sub) => {
              const theme = cardClasses[sub.variant];
              const matCount = getMaterialCountForSubject(sub);
              const topicCount = sub.topics.filter((t) => !t.archived).length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleOpenSubject(sub.id)}
                  className={`${theme.card} text-left flex flex-col justify-between cursor-pointer`}
                >
                  <div>
                    <span className={`text-[11.5px] font-bold ${theme.muted}`}>
                      {sub.code} · {sub.unit}
                    </span>
                    <h3 className="mt-1 text-[15px] font-bold leading-5 truncate" title={sub.name}>
                      {sub.name}
                    </h3>
                    <p className={`mt-1.5 text-[12px] truncate ${theme.muted}`} title={sub.subtitle}>
                      {sub.subtitle}
                    </p>
                  </div>

                  <div className={`mt-5 space-y-1.5 text-[12px] ${theme.muted}`}>
                    <div className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="tabular-nums font-medium">
                        {topicCount} {topicCount === 1 ? 'tópico' : 'tópicos'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="tabular-nums font-medium">
                        {matCount} {matCount === 1 ? 'material disponível' : 'materiais disponíveis'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção Agenda — compromissos acadêmicos definidos pela estudante */}
      <section aria-labelledby="heading-agenda">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="heading-agenda" className="text-[16px] font-bold text-[#344052]">
            Agenda
          </h2>
          <button
            type="button"
            onClick={() => setActiveRoute('agenda')}
            className="lt-btn lt-btn--subtle"
          >
            <span>Abrir Agenda</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {upcomingAppointments.length === 0 ? (
          <div className="rounded-[10px] bg-white border border-[#D6DDE6]/60 px-6 py-8 text-center">
            <Calendar className="w-6 h-6 text-[#7C90BC] mx-auto" />
            <p className="mt-2.5 text-[14px] font-semibold text-[#344052]">
              Nenhum compromisso próximo agendado
            </p>
            <p className="mt-1 text-[13px] text-[#526074]">
              Seus próximos compromissos acadêmicos aparecerão aqui quando você registrá-los na Agenda.
            </p>
            <button
              type="button"
              onClick={() => setActiveRoute('agenda')}
              className="mt-4 lt-btn lt-btn--primary !min-h-[38px] !py-2 !px-5 text-[13px]"
            >
              Adicionar na Agenda
            </button>
          </div>
        ) : (
          <div className="rounded-[10px] overflow-hidden bg-white border border-[#D6DDE6]/60">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px] min-w-[600px]">
                <thead>
                  <tr className="bg-[#F6F5FA] text-[#344052]">
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Disciplina
                    </th>
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Compromisso
                    </th>
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Tipo
                    </th>
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Data
                    </th>
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Material
                    </th>
                    <th scope="col" className="text-left font-bold py-3 px-4">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingAppointments.map((task) => {
                    const isDone = task.status === 'done';
                    return (
                      <tr
                        key={task.id}
                        className="bg-white border-t border-[#D6DDE6]/70 hover:bg-[#F6F5FA]/50 transition-colors"
                      >
                        <td className="py-3 px-4 font-bold text-[#344052] whitespace-nowrap">
                          {task.subjectCode}
                        </td>
                        <td className="py-3 px-4 text-[#344052] max-w-[220px] truncate" title={task.title}>
                          {task.title}
                        </td>
                        <td className="py-3 px-4 text-[#526074] whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[#7C90BC]" />
                            <span>{task.category ?? task.type}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#526074] tabular-nums whitespace-nowrap">
                          {formatDateDots(task.dateISO)} · {task.allDay ? 'Dia inteiro' : task.time}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenTaskAppointment(task)}
                            className="text-[13px] font-medium text-[#3B599A] hover:underline cursor-pointer"
                          >
                            Ver na Agenda
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleTaskStatus(task.id)}
                            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#344052] hover:text-[#3B599A] cursor-pointer"
                            aria-label={`Alternar status de ${task.title}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-[10px] h-[10px] rounded-[3px] shrink-0 ${
                                isDone ? 'bg-[#7C90BC]' : 'bg-[#F08B94]'
                              }`}
                            />
                            <span>{isDone ? 'Concluído' : 'Pendente'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {state.isDemoData && (
        <p className="text-[12px] text-[#526074] text-right">
          {DEMO_DATA_LABEL} · Os registros podem ser editados livremente por você.
        </p>
      )}
    </div>
  );
}
