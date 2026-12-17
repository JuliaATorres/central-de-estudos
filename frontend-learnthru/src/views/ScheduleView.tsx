import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import { ALL_APPOINTMENT_CATEGORIES } from '../services/calendarIntegration';
import { AppointmentCategory, AppointmentReminderConfig, StudyTask } from '../types/study';
import {
  addDaysISO,
  buildCalendarMonthGrid,
  buildWeekGrid,
  formatDateDots,
  formatDateLongPT,
  formatDateShortPT,
  formatMonthYearPT,
  formatReminderOffsetPT,
  getTodayInSaoPauloISO,
  parseISODate,
  WEEKDAYS_SHORT,
} from '../utils/date';
import { GoogleCalendarModal } from '../components/agenda/GoogleCalendarModal';
import { Modal } from '../components/ui/Modal';

type AgendaViewMode = 'month' | 'week' | 'list';

const CATEGORY_ACCENT: Record<
  AppointmentCategory,
  { chip: string; bar: string }
> = {
  Prova: {
    chip: 'bg-[#FCE8EC] text-[#A52F48] border-[#F08B94]',
    bar: 'bg-[#F08B94] text-[#17263E]',
  },
  Aula: {
    chip: 'bg-[#EAF0F5] text-[#25354F] border-[#9EACC9]',
    bar: 'bg-[#3B599A] text-white',
  },
  Trabalho: {
    chip: 'bg-[#ECECF0] text-[#344052] border-[#A3B1D5]',
    bar: 'bg-[#7C90BC] text-white',
  },
  'Sessão de estudo': {
    chip: 'bg-[#E4EAF5] text-[#25354F] border-[#7C90BC]',
    bar: 'bg-[#9EACC9] text-[#17263E]',
  },
  'Compromisso pessoal': {
    chip: 'bg-[#F6F5FA] text-[#526074] border-[#D6DDE6]',
    bar: 'bg-[#D6DDE6] text-[#344052]',
  },
};

function getAppointmentCategory(task: StudyTask): AppointmentCategory {
  if (task.category) return task.category;
  if (task.type === 'Aula') return 'Aula';
  if (task.type === 'Questões') return 'Prova';
  if (task.type === 'Prática') return 'Trabalho';
  return 'Sessão de estudo';
}

function occursOnDate(task: StudyTask, isoDate: string): boolean {
  const start = task.dateISO;
  const end = task.endDateISO || task.dateISO;
  return isoDate >= start && isoDate <= end;
}

export function ScheduleView() {
  const {
    state,
    searchQuery,
    selectedDateISO,
    setSelectedDateISO,
    calendarConfig,
    addTask,
    updateTask,
    toggleTaskStatus,
    deleteTask,
  } = useStudy();

  const todayISO = useMemo(() => getTodayInSaoPauloISO(), []);
  const initialDate = useMemo(() => parseISODate(selectedDateISO || todayISO), [selectedDateISO, todayISO]);

  const [viewMode, setViewMode] = useState<AgendaViewMode>(
    () => state.preferences?.defaultAgendaView ?? 'month'
  );
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [categoryFilter, setCategoryFilter] = useState<'all' | AppointmentCategory>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [includePastInList, setIncludePastInList] = useState(false);

  // Modal Google Agenda
  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState(false);

  // Modal Criar / Editar compromisso
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formCategory, setFormCategory] = useState<AppointmentCategory>('Sessão de estudo');
  const [formAllDay, setFormAllDay] = useState(false);
  const [formStartDate, setFormStartDate] = useState(todayISO);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndDate, setFormEndDate] = useState(todayISO);
  const [formEndTime, setFormEndTime] = useState('10:00');
  const [formReminders, setFormReminders] = useState<AppointmentReminderConfig[]>([]);
  const [formError, setFormError] = useState('');

  // Modal confirmar exclusão
  const [deletingTask, setDeletingTask] = useState<StudyTask | null>(null);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.tasks]
      .filter((task) => {
        const cat = getAppointmentCategory(task);
        if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
        if (subjectFilter === 'none' && task.subjectId) return false;
        if (subjectFilter !== 'all' && subjectFilter !== 'none' && task.subjectId !== subjectFilter) {
          return false;
        }
        if (q) {
          const matches =
            task.title.toLowerCase().includes(q) ||
            (task.description?.toLowerCase().includes(q) ?? false) ||
            task.subjectCode.toLowerCase().includes(q) ||
            cat.toLowerCase().includes(q);
          if (!matches) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = a.dateISO.localeCompare(b.dateISO);
        if (dateCmp !== 0) return dateCmp;
        if (a.allDay && !b.allDay) return -1;
        if (!a.allDay && b.allDay) return 1;
        return a.time.localeCompare(b.time);
      });
  }, [state.tasks, categoryFilter, subjectFilter, searchQuery]);

  const monthCells = useMemo(
    () => buildCalendarMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const weekDays = useMemo(() => buildWeekGrid(selectedDateISO), [selectedDateISO]);

  const selectedDayAppointments = useMemo(
    () => filteredAppointments.filter((task) => occursOnDate(task, selectedDateISO)),
    [filteredAppointments, selectedDateISO]
  );

  const upcomingListAppointments = useMemo(() => {
    if (includePastInList) return filteredAppointments;
    return filteredAppointments.filter(
      (task) => (task.endDateISO || task.dateISO) >= todayISO
    );
  }, [filteredAppointments, includePastInList, todayISO]);

  const handleGoToday = () => {
    const today = getTodayInSaoPauloISO();
    const parsed = parseISODate(today);
    setSelectedDateISO(today);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
  };

  const handlePrevPeriod = () => {
    if (viewMode === 'month') {
      if (viewMonth === 0) {
        setViewMonth(11);
        setViewYear((y) => y - 1);
      } else {
        setViewMonth((m) => m - 1);
      }
      return;
    }
    const nextIso = addDaysISO(selectedDateISO, -7);
    const parsed = parseISODate(nextIso);
    setSelectedDateISO(nextIso);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
  };

  const handleNextPeriod = () => {
    if (viewMode === 'month') {
      if (viewMonth === 11) {
        setViewMonth(0);
        setViewYear((y) => y + 1);
      } else {
        setViewMonth((m) => m + 1);
      }
      return;
    }
    const nextIso = addDaysISO(selectedDateISO, 7);
    const parsed = parseISODate(nextIso);
    setSelectedDateISO(nextIso);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
  };

  const periodTitle = useMemo(() => {
    if (viewMode === 'month') {
      return formatMonthYearPT(viewYear, viewMonth);
    }
    if (viewMode === 'week') {
      const first = weekDays[0];
      const last = weekDays[6];
      return `${first.label} – ${last.label}`;
    }
    return includePastInList ? 'Todos os compromissos' : 'Próximos compromissos';
  }, [viewMode, viewYear, viewMonth, weekDays, includePastInList]);

  const openCreateModal = (presetDateISO?: string) => {
    const targetDate = presetDateISO || selectedDateISO || todayISO;
    setEditingTaskId(null);
    setFormTitle('');
    setFormDescription('');
    setFormSubjectId(subjectFilter !== 'all' && subjectFilter !== 'none' ? subjectFilter : '');
    setFormCategory(categoryFilter !== 'all' ? categoryFilter : 'Sessão de estudo');
    setFormAllDay(false);
    setFormStartDate(targetDate);
    setFormStartTime('09:00');
    setFormEndDate(targetDate);
    setFormEndTime('10:00');
    setFormReminders([
      {
        id: `rem-cfg-${Date.now()}`,
        minutesBefore: calendarConfig.defaultReminderMinutes,
        method: 'notification',
      },
    ]);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (task: StudyTask) => {
    setEditingTaskId(task.id);
    setFormTitle(task.title);
    setFormDescription(task.description ?? '');
    setFormSubjectId(task.subjectId);
    setFormCategory(getAppointmentCategory(task));
    setFormAllDay(Boolean(task.allDay));
    setFormStartDate(task.dateISO);
    setFormStartTime(task.allDay ? '09:00' : task.time || '09:00');
    setFormEndDate(task.endDateISO || task.dateISO);
    setFormEndTime(task.allDay ? '10:00' : task.endTime || task.time || '10:00');
    setFormReminders(
      task.reminders && task.reminders.length > 0 ? task.reminders : []
    );
    setFormError('');
    setIsFormOpen(true);
  };

  const handleAddReminderConfig = () => {
    setFormReminders((prev) => prev.length>=5?prev:[
      ...prev,
      {
        id: `rem-cfg-${Date.now()}-${prev.length}`,
        minutesBefore: 30,
        method: 'notification',
      },
    ]);
  };

  const handleUpdateReminderConfig = (
    id: string,
    patch: Partial<AppointmentReminderConfig>
  ) => {
    setFormReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const handleRemoveReminderConfig = (id: string) => {
    setFormReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Informe o título do compromisso.');
      return;
    }
    if (!formStartDate || !formEndDate) {
      setFormError('Informe as datas de início e término.');
      return;
    }
    if (formEndDate < formStartDate) {
      setFormError('A data de término não pode ser anterior à data de início.');
      return;
    }
    if (!formAllDay && formStartDate === formEndDate && formEndTime < formStartTime) {
      setFormError('O horário de término não pode ser anterior ao horário de início.');
      return;
    }

    const payload = {
      subjectId: formSubjectId,
      title: formTitle.trim(),
      description: formDescription.trim() || undefined,
      dateISO: formStartDate,
      endDateISO: formEndDate,
      time: formAllDay ? '00:00' : formStartTime,
      endTime: formAllDay ? '23:59' : formEndTime,
      allDay: formAllDay,
      category: formCategory,
      reminders: formReminders,
    };

    if (editingTaskId) {
      updateTask(editingTaskId, payload);
    } else {
      addTask(payload);
    }

    const parsedStart = parseISODate(formStartDate);
    setSelectedDateISO(formStartDate);
    setViewYear(parsedStart.getFullYear());
    setViewMonth(parsedStart.getMonth());
    setIsFormOpen(false);
  };

  const renderTimeSummary = (task: StudyTask) => {
    if (task.allDay) {
      if (task.endDateISO && task.endDateISO !== task.dateISO) {
        return `${formatDateDots(task.dateISO)} até ${formatDateDots(task.endDateISO)} · Dia inteiro`;
      }
      return `${formatDateDots(task.dateISO)} · Dia inteiro`;
    }
    if (task.endDateISO && task.endDateISO !== task.dateISO) {
      return `${formatDateDots(task.dateISO)} ${task.time} – ${formatDateDots(task.endDateISO)} ${task.endTime || task.time}`;
    }
    return `${formatDateDots(task.dateISO)} · ${task.time}${task.endTime && task.endTime !== task.time ? ` – ${task.endTime}` : ''}`;
  };

  const editingTaskObject = editingTaskId
    ? state.tasks.find((t) => t.id === editingTaskId) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Agenda */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold text-[#344052] leading-8">Agenda</h1>
          <p className="text-[13.5px] text-[#526074] mt-0.5">
            Provas, aulas, trabalhos, sessões e compromissos · Fuso: América/São Paulo.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsGoogleModalOpen(true)}
            className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px] whitespace-nowrap shrink-0"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Conectar Google Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="lt-btn lt-btn--primary !min-h-[40px] !px-4 text-[13px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Novo compromisso</span>
          </button>
        </div>
      </div>

      {/* Barra de controles: visualização, navegação temporal e filtros */}
      <div className="bg-white p-3.5 rounded-[10px] border border-[#D6DDE6]/70 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Seletor de modos de visualização */}
          <div
            className="inline-flex items-center gap-1 bg-[#F6F5FA] p-1 rounded-[10px] self-start"
            role="tablist"
            aria-label="Modo de visualização da Agenda"
          >
            {(
              [
                { id: 'month', label: 'Mensal', icon: CalendarDays },
                { id: 'week', label: 'Semanal', icon: Calendar },
                { id: 'list', label: 'Lista', icon: List },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3B599A] text-white'
                      : 'text-[#526074] hover:text-[#344052]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {/* Navegação entre períodos e botão Hoje */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-1.5">
              {viewMode !== 'list' && (
                <button
                  type="button"
                  onClick={handlePrevPeriod}
                  aria-label={viewMode === 'month' ? 'Mês anterior' : 'Semana anterior'}
                  className="lt-btn lt-btn--icon !w-9 !h-9 border border-[#D6DDE6]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleGoToday}
                className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5 border border-[#D6DDE6] text-[12.5px] font-bold text-[#3B599A]"
              >
                Hoje
              </button>

              {viewMode !== 'list' && (
                <button
                  type="button"
                  onClick={handleNextPeriod}
                  aria-label={viewMode === 'month' ? 'Próximo mês' : 'Próxima semana'}
                  className="lt-btn lt-btn--icon !w-9 !h-9 border border-[#D6DDE6]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <span className="text-[14px] font-bold text-[#344052] min-w-[140px] sm:text-right">
              {periodTitle}
            </span>
          </div>
        </div>

        {/* Filtros de categoria e disciplina */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-[#D6DDE6]/60">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#3B599A] text-white'
                  : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
              }`}
            >
              Todas
            </button>
            {ALL_APPOINTMENT_CATEGORIES.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#3B599A] text-white'
                      : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="agenda-sub-filter" className="sr-only">
              Filtrar por disciplina
            </label>
            <select
              id="agenda-sub-filter"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="min-h-[36px] px-3 py-1.5 rounded-[8px] border border-[#D6DDE6] bg-[#F6F5FA] text-[12.5px] font-medium text-[#344052]"
            >
              <option value="all">Todas as disciplinas</option>
              <option value="none">Sem disciplina vinculada</option>
              {activeSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>

            {viewMode === 'list' && (
              <label className="inline-flex items-center gap-2 px-3 min-h-[36px] rounded-[8px] bg-[#F6F5FA] text-[12.5px] font-medium text-[#344052] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePastInList}
                  onChange={(e) => setIncludePastInList(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#3B599A]"
                />
                <span>Incluir anteriores</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* MODO MENSAL */}
      {viewMode === 'month' && (
        <div className="space-y-5">
          <div className="rounded-[10px] bg-white border border-[#D6DDE6]/70 overflow-hidden">
            <div className="grid grid-cols-7 bg-[#F6F5FA] border-b border-[#D6DDE6]/70">
              {WEEKDAYS_SHORT.map((day) => (
                <div
                  key={day}
                  className="py-2.5 text-center text-[12px] font-bold text-[#526074]"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayTasks = filteredAppointments.filter((t) => occursOnDate(t, cell.iso));
                const isSelected = cell.iso === selectedDateISO;
                const isToday = cell.iso === todayISO;

                return (
                  <div
                    key={cell.iso}
                    onClick={() => setSelectedDateISO(cell.iso)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDateISO(cell.iso);
                      }
                    }}
                    className={`min-h-[76px] sm:min-h-[106px] p-1 sm:p-2 border-b border-r border-[#D6DDE6]/50 flex flex-col gap-1 cursor-pointer transition-colors text-left min-w-0 ${
                      !cell.inCurrentMonth ? 'bg-[#F6F5FA]/60 text-[#A3B1D5]' : 'bg-white'
                    } ${isSelected ? 'ring-2 ring-inset ring-[#3B599A] bg-[#EAF0F5]/30' : 'hover:bg-[#F6F5FA]/60'}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] text-[11px] sm:text-[12px] tabular-nums ${
                          isToday
                            ? 'bg-[#3B599A] text-white font-bold'
                            : cell.inCurrentMonth
                              ? 'text-[#344052] font-semibold'
                              : 'text-[#A3B1D5]'
                        }`}
                      >
                        {cell.day}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCreateModal(cell.iso);
                        }}
                        aria-label={`Adicionar compromisso em ${formatDateDots(cell.iso)}`}
                        className="hidden sm:grid w-5 h-5 rounded-[5px] place-items-center text-[#526074] hover:bg-[#EAF0F5] hover:text-[#3B599A] opacity-80 hover:opacity-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="space-y-1 overflow-hidden">
                      {dayTasks.slice(0, 2).map((task) => {
                        const cat = getAppointmentCategory(task);
                        const style = CATEGORY_ACCENT[cat];
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(task);
                            }}
                            title={`${task.title} (${cat})`}
                            className={`w-full text-left px-1 sm:px-1.5 py-0.5 rounded-[5px] text-[10px] sm:text-[11px] font-semibold truncate cursor-pointer ${style.bar} ${
                              task.status === 'done' ? 'opacity-60 line-through' : ''
                            }`}
                          >
                            <span className="hidden sm:inline tabular-nums">
                              {task.allDay ? '' : `${task.time} `}
                            </span>
                            {task.title}
                          </button>
                        );
                      })}
                      {dayTasks.length > 2 && (
                        <p className="text-[10.5px] font-bold text-[#3B599A] px-1 tabular-nums">
                          +{dayTasks.length - 2} mais
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detalhes do dia selecionado */}
          <section
            aria-label="Compromissos do dia selecionado"
            className="rounded-[10px] bg-white p-5 border border-[#D6DDE6]/70 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-[#344052]">
                  {formatDateLongPT(selectedDateISO)}
                </h2>
                <p className="text-[12.5px] text-[#526074] tabular-nums">
                  {selectedDayAppointments.length}{' '}
                  {selectedDayAppointments.length === 1 ? 'compromisso' : 'compromissos'} neste dia
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDateISO)}
                className="lt-btn lt-btn--secondary !min-h-[36px] !px-3.5 text-[12.5px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar neste dia</span>
              </button>
            </div>

            {selectedDayAppointments.length === 0 ? (
              <p className="text-[13px] text-[#526074] py-2">
                Nenhum compromisso registrado para esta data.
              </p>
            ) : (
              <ul className="divide-y divide-[#D6DDE6]/60">
                {selectedDayAppointments.map((task) => {
                  const cat = getAppointmentCategory(task);
                  const isDone = task.status === 'done';
                  return (
                    <li
                      key={task.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTaskStatus(task.id)}
                          aria-label={
                            isDone ? `Marcar "${task.title}" como pendente` : `Concluir "${task.title}"`
                          }
                          className={`mt-0.5 w-6 h-6 rounded-[6px] border grid place-items-center shrink-0 cursor-pointer ${
                            isDone
                              ? 'bg-[#7C90BC] border-[#7C90BC] text-white'
                              : 'border-[#9EACC9] bg-white hover:bg-[#EAF0F5]'
                          }`}
                        >
                          {isDone && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-[6px] border ${CATEGORY_ACCENT[cat].chip}`}
                            >
                              {cat}
                            </span>
                            {task.subjectId && (
                              <span className="text-[12px] font-bold text-[#3B599A]">
                                {task.subjectCode}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[14px] font-bold mt-1 ${
                              isDone ? 'line-through text-[#526074]' : 'text-[#344052]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[12px] text-[#526074] tabular-nums mt-0.5">
                            {renderTimeSummary(task)}
                            {task.reminders && task.reminders.length > 0
                              ? ` · Lembrete: ${formatReminderOffsetPT(task.reminders[0].minutesBefore)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="lt-btn lt-btn--subtle !min-h-[34px] !px-3 text-[12px]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTask(task)}
                          aria-label={`Excluir ${task.title}`}
                          className="w-8 h-8 rounded-[8px] grid place-items-center text-[#526074] hover:text-[#A52F48] hover:bg-[#FCE8EC] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* MODO SEMANAL */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayTasks = filteredAppointments.filter((t) => occursOnDate(t, day.iso));
            const isToday = day.iso === todayISO;
            const isSelected = day.iso === selectedDateISO;

            return (
              <section
                key={day.iso}
                className={`rounded-[10px] bg-white border p-3 flex flex-col gap-3 min-h-[220px] ${
                  isSelected ? 'border-[#3B599A]' : 'border-[#D6DDE6]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1 pb-2 border-b border-[#D6DDE6]/60">
                  <button
                    type="button"
                    onClick={() => setSelectedDateISO(day.iso)}
                    className="text-left cursor-pointer"
                  >
                    <p className="text-[11.5px] font-semibold text-[#526074]">
                      {day.weekdayShort}
                    </p>
                    <p
                      className={`text-[14px] font-bold tabular-nums ${
                        isToday ? 'text-[#3B599A]' : 'text-[#344052]'
                      }`}
                    >
                      {day.label}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCreateModal(day.iso)}
                    aria-label={`Novo compromisso em ${day.label}`}
                    className="w-7 h-7 rounded-[8px] grid place-items-center bg-[#F6F5FA] text-[#3B599A] hover:bg-[#EAF0F5] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {dayTasks.length === 0 ? (
                  <p className="text-[12px] text-[#526074] my-auto text-center">Livre</p>
                ) : (
                  <div className="space-y-2">
                    {dayTasks.map((task) => {
                      const cat = getAppointmentCategory(task);
                      const isDone = task.status === 'done';
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => openEditModal(task)}
                          className={`w-full text-left p-2.5 rounded-[8px] border transition-colors cursor-pointer ${CATEGORY_ACCENT[cat].chip} ${
                            isDone ? 'opacity-65' : ''
                          }`}
                        >
                          <p className="text-[11px] font-bold tabular-nums">
                            {task.allDay ? 'Dia inteiro' : `${task.time}${task.endTime ? ` – ${task.endTime}` : ''}`}
                          </p>
                          <p
                            className={`text-[12.5px] font-bold leading-4 mt-0.5 ${
                              isDone ? 'line-through' : ''
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[11px] mt-1 opacity-90 truncate">
                            {task.subjectId ? `${task.subjectCode} · ` : ''}
                            {cat}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* MODO LISTA DE PRÓXIMOS COMPROMISSOS */}
      {viewMode === 'list' && (
        <section className="space-y-3">
          {upcomingListAppointments.length === 0 ? (
            <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/70">
              <Calendar className="w-6 h-6 text-[#7C90BC] mx-auto" />
              <p className="mt-2.5 text-[15px] font-semibold text-[#344052]">
                Nenhum compromisso para exibir
              </p>
              <p className="mt-1 text-[13px] text-[#526074]">
                Adicione seus compromissos acadêmicos ou pessoais no botão "Novo compromisso".
              </p>
            </div>
          ) : (
            upcomingListAppointments.map((task) => {
              const cat = getAppointmentCategory(task);
              const isDone = task.status === 'done';
              const subject = state.subjects.find((s) => s.id === task.subjectId);

              return (
                <article
                  key={task.id}
                  className="rounded-[10px] bg-white p-4 sm:p-5 border border-[#D6DDE6]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleTaskStatus(task.id)}
                      aria-label={
                        isDone
                          ? `Marcar "${task.title}" como pendente`
                          : `Marcar "${task.title}" como concluído`
                      }
                      className={`mt-0.5 w-6 h-6 rounded-[7px] border grid place-items-center shrink-0 cursor-pointer transition-colors ${
                        isDone
                          ? 'bg-[#7C90BC] border-[#7C90BC] text-white'
                          : 'border-[#9EACC9] bg-white hover:bg-[#EAF0F5]'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5" />}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-[6px] border ${CATEGORY_ACCENT[cat].chip}`}
                        >
                          {cat}
                        </span>
                        {subject ? (
                          <span className="text-[12px] font-bold text-[#3B599A]">
                            {subject.code} — {subject.name}
                          </span>
                        ) : (
                          <span className="text-[12px] font-medium text-[#526074]">
                            Sem disciplina vinculada
                          </span>
                        )}
                      </div>

                      <h2
                        className={`text-[15px] font-bold leading-5 ${
                          isDone ? 'line-through text-[#526074]' : 'text-[#344052]'
                        }`}
                      >
                        {task.title}
                      </h2>

                      {task.description && (
                        <p className="text-[13px] text-[#526074] leading-5">{task.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#526074] tabular-nums pt-0.5">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#7C90BC]" />
                          <span>{renderTimeSummary(task)}</span>
                        </span>

                        {task.reminders && task.reminders.length > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <Bell className="w-3.5 h-3.5 text-[#3B599A]" />
                            <span>
                              {task.reminders
                                .map((r) => formatReminderOffsetPT(r.minutesBefore))
                                .join(', ')}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditModal(task)}
                      className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5 text-[12.5px]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTask(task)}
                      aria-label={`Excluir compromisso ${task.title}`}
                      className="lt-btn lt-btn--subtle !min-h-[36px] !px-3 !text-[#A52F48] hover:!bg-[#FCE8EC]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {state.isDemoData && (
        <p className="text-[12px] text-[#526074] text-right">
          {DEMO_DATA_LABEL} · Compromissos sincronizados com o Painel e o bloco de Lembretes.
        </p>
      )}

      {/* Modal Criar / Editar Compromisso */}
      <Modal
        open={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingTaskId ? 'Editar compromisso' : 'Novo compromisso'}
      >
        <form onSubmit={handleSaveAppointment} className="space-y-4">
          <div>
            <label htmlFor="ag-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Título
            </label>
            <input
              id="ag-title"
              type="text"
              value={formTitle}
              onChange={(e) => {
                setFormTitle(e.target.value);
                setFormError('');
              }}
              placeholder="Ex.: Prova P1 de Anatomia ou Sessão de leitura"
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ag-cat" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Categoria
              </label>
              <select
                id="ag-cat"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as AppointmentCategory)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white text-[#344052]"
              >
                {ALL_APPOINTMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ag-sub" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Disciplina associada (opcional)
              </label>
              <select
                id="ag-sub"
                value={formSubjectId}
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white text-[#344052]"
              >
                <option value="">Nenhuma (compromisso geral)</option>
                {activeSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#344052] cursor-pointer">
            <input
              type="checkbox"
              checked={formAllDay}
              onChange={(e) => setFormAllDay(e.target.checked)}
              className="w-4 h-4 accent-[#3B599A]"
            />
            <span>Evento de dia inteiro</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ag-start-date" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Data de início
              </label>
              <input
                id="ag-start-date"
                type="date"
                value={formStartDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormStartDate(val);
                  if (formEndDate < val) setFormEndDate(val);
                  setFormError('');
                }}
                className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px]"
              />
            </div>

            {!formAllDay && (
              <div>
                <label htmlFor="ag-start-time" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Horário de início
                </label>
                <input
                  id="ag-start-time"
                  type="time"
                  value={formStartTime}
                  onChange={(e) => {
                    setFormStartTime(e.target.value);
                    setFormError('');
                  }}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px]"
                />
              </div>
            )}

            <div>
              <label htmlFor="ag-end-date" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Data de término
              </label>
              <input
                id="ag-end-date"
                type="date"
                value={formEndDate}
                onChange={(e) => {
                  setFormEndDate(e.target.value);
                  setFormError('');
                }}
                className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px]"
              />
            </div>

            {!formAllDay && (
              <div>
                <label htmlFor="ag-end-time" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Horário de término
                </label>
                <input
                  id="ag-end-time"
                  type="time"
                  value={formEndTime}
                  onChange={(e) => {
                    setFormEndTime(e.target.value);
                    setFormError('');
                  }}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px]"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ag-desc" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Descrição (opcional)
            </label>
            <textarea
              id="ag-desc"
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Local, conteúdo cobrado ou observações..."
              className="w-full px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px]"
            />
          </div>

          {/* Lembretes configuráveis */}
          <div className="rounded-[10px] bg-[#F6F5FA] p-3.5 border border-[#D6DDE6]/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#344052] flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#3B599A]" />
                <span>Lembretes configuráveis</span>
              </span>
              <button
                type="button"
                onClick={handleAddReminderConfig}
                disabled={formReminders.length>=5}
                className="text-[12px] font-bold text-[#3B599A] hover:underline cursor-pointer"
              >
                + Adicionar lembrete
              </button>
            </div>

            {formReminders.length === 0 ? (
              <p className="text-[12px] text-[#526074]">
                Nenhum lembrete configurado para este compromisso.
              </p>
            ) : (
              <div className="space-y-2">
                {formReminders.map((rem) => (
                  <div key={rem.id} className="grid grid-cols-[1fr_auto_auto] gap-2 items-center">
                    <select
                      aria-label="Antecedência do lembrete"
                      value={rem.minutesBefore}
                      onChange={(e) =>
                        handleUpdateReminderConfig(rem.id, {
                          minutesBefore: Number(e.target.value),
                        })
                      }
                      className="min-h-[36px] px-2.5 rounded-[8px] border border-[#697484] bg-white text-[12.5px] text-[#344052]"
                    >
                      <option value={0}>No horário do evento</option>
                      <option value={10}>10 minutos antes</option>
                      <option value={15}>15 minutos antes</option>
                      <option value={30}>30 minutos antes</option>
                      <option value={60}>1 hora antes</option>
                      <option value={1440}>1 dia antes</option>
                    </select>

                    <select
                      aria-label="Canal do lembrete"
                      value={rem.method}
                      onChange={(e) =>
                        handleUpdateReminderConfig(rem.id, {
                          method: e.target.value as 'notification' | 'email',
                        })
                      }
                      className="min-h-[36px] px-2.5 rounded-[8px] border border-[#697484] bg-white text-[12.5px] text-[#344052]"
                    >
                      <option value="notification">Notificação (celular)</option>
                      <option value="email">E-mail</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handleRemoveReminderConfig(rem.id)}
                      aria-label="Remover lembrete"
                      className="w-8 h-8 rounded-[8px] grid place-items-center text-[#526074] hover:text-[#A52F48] hover:bg-[#FCE8EC] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formError && <p className="text-[12.5px] font-semibold text-[#A52F48]">{formError}</p>}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {editingTaskObject ? (
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setDeletingTask(editingTaskObject);
                }}
                className="lt-btn lt-btn--subtle !min-h-[42px] !px-4 !text-[#A52F48] hover:!bg-[#FCE8EC]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Excluir</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
              >
                Cancelar
              </button>
              <button type="submit" className="lt-btn lt-btn--primary !min-h-[42px]">
                {editingTaskId ? 'Salvar alterações' : 'Criar compromisso'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal confirmar exclusão */}
      <Modal
        open={Boolean(deletingTask)}
        onClose={() => setDeletingTask(null)}
        title="Excluir compromisso"
      >
        {deletingTask && (
          <div className="space-y-4">
            <p className="text-[14px] text-[#344052] leading-5">
              Deseja excluir permanentemente o compromisso{' '}
              <strong>{deletingTask.title}</strong> ({formatDateShortPT(deletingTask.dateISO)})?
            </p>
            <p className="text-[12.5px] text-[#526074]">
              O registro será removido da Agenda, do Painel e da lista de Lembretes.
            </p>
            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingTask(null)}
                className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTask(deletingTask.id);
                  setDeletingTask(null);
                }}
                className="lt-btn !min-h-[42px] !px-5 bg-[#A52F48] text-white hover:bg-[#8E253B]"
              >
                Excluir compromisso
              </button>
            </div>
          </div>
        )}
      </Modal>

      <GoogleCalendarModal
        open={isGoogleModalOpen}
        onClose={() => setIsGoogleModalOpen(false)}
      />
    </div>
  );
}
