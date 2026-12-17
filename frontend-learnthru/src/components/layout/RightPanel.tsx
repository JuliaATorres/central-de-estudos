import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { DEFAULT_PROFILE_AVATAR } from '../../data/initialData';
import { ALL_APPOINTMENT_CATEGORIES } from '../../services/calendarIntegration';
import { AppointmentCategory } from '../../types/study';
import {
  buildCalendarMonthGrid,
  formatDateLongPT,
  formatMonthYearPT,
  formatReminderOffsetPT,
  getTodayInSaoPauloISO,
  parseISODate,
  WEEKDAYS_SHORT,
} from '../../utils/date';
import { GoogleCalendarModal } from '../agenda/GoogleCalendarModal';
import { Modal } from '../ui/Modal';

async function readAndResizeAvatar(file: File): Promise<string> {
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

export function RightPanel() {
  const {
    state,
    activeRoute,
    updateProfile,
    setActiveRoute,
    selectedDateISO,
    setSelectedDateISO,
    calendarConfig,
    addTask,
    toggleTaskStatus,
    deleteTask,
  } = useStudy();

  const initialDate = useMemo(
    () => parseISODate(selectedDateISO || getTodayInSaoPauloISO()),
    [selectedDateISO]
  );
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Estado para personalização de avatar
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [draftAvatar, setDraftAvatar] = useState(state.profile.avatar);
  const [avatarError, setAvatarError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal preparado para integração com Google Agenda
  const [isCalendarIntegrationOpen, setIsCalendarIntegrationOpen] = useState(false);

  // Modal rápido de criação de lembrete/compromisso unificado
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(selectedDateISO);
  const [remTime, setRemTime] = useState('15:00');
  const [remSubjectId, setRemSubjectId] = useState('');
  const [remCategory, setRemCategory] = useState<AppointmentCategory>('Sessão de estudo');
  const [remMinutesBefore, setRemMinutesBefore] = useState(calendarConfig.defaultReminderMinutes);
  const [remError, setRemError] = useState('');

  useEffect(() => {
    setAvatarFailed(false);
  }, [state.profile.avatar]);

  useEffect(() => {
    const parsed = parseISODate(selectedDateISO);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
  }, [selectedDateISO]);

  const calendarCells = useMemo(
    () => buildCalendarMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Fonte única de verdade: lê diretamente os compromissos da Agenda (state.tasks)
  const dayMarkers = useMemo(() => {
    const map = new Map<string, { hasEvent: boolean; hasHighlight: boolean }>();

    state.tasks.forEach((task) => {
      const current = map.get(task.dateISO) ?? { hasEvent: false, hasHighlight: false };
      current.hasEvent = true;
      const isExam = task.category === 'Prova' || task.type === 'Questões';
      if (task.status === 'pending' && isExam) {
        current.hasHighlight = true;
      }
      map.set(task.dateISO, current);
    });

    return map;
  }, [state.tasks]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const openAvatarModal = () => {
    setDraftAvatar(state.profile.avatar);
    setAvatarError('');
    setIsAvatarModalOpen(true);
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setAvatarError('');
      const resized = await readAndResizeAvatar(file);
      setDraftAvatar(resized);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveAvatar = () => {
    updateProfile({ avatar: draftAvatar });
    setIsAvatarModalOpen(false);
  };

  const openNewReminderModal = () => {
    setRemDate(selectedDateISO);
    setRemSubjectId('');
    setRemCategory('Sessão de estudo');
    setRemMinutesBefore(calendarConfig.defaultReminderMinutes);
    setRemTitle('');
    setRemError('');
    setIsReminderModalOpen(true);
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) {
      setRemError('Informe um título para o compromisso ou lembrete.');
      return;
    }
    addTask({
      title: remTitle.trim(),
      dateISO: remDate,
      endDateISO: remDate,
      time: remTime,
      endTime: remTime,
      allDay: false,
      subjectId: remSubjectId,
      category: remCategory,
      reminders: [
        {
          id: `rem-cfg-${Date.now()}`,
          minutesBefore: remMinutesBefore,
          method: 'notification',
        },
      ],
    });
    setIsReminderModalOpen(false);
  };

  // Compromissos que ocorrem exatamente no dia selecionado (para exibição na página Agenda)
  const selectedDayAppointments = useMemo(() => {
    return [...state.tasks]
      .filter((task) => {
        const end = task.endDateISO || task.dateISO;
        return selectedDateISO >= task.dateISO && selectedDateISO <= end;
      })
      .sort((a, b) => {
        if (a.allDay && !b.allDay) return -1;
        if (!a.allDay && b.allDay) return 1;
        return a.time.localeCompare(b.time);
      });
  }, [state.tasks, selectedDateISO]);

  // Ordena compromissos/lembretes priorizando a data selecionada e próximos eventos com lembrete
  const visibleReminders = useMemo(() => {
    const sorted = [...state.tasks].sort(
      (a, b) => a.dateISO.localeCompare(b.dateISO) || a.time.localeCompare(b.time)
    );
    const selectedDayItems = sorted.filter((t) => t.dateISO === selectedDateISO);
    const otherUpcoming = sorted.filter((t) => t.dateISO !== selectedDateISO);
    return [...selectedDayItems, ...otherUpcoming].slice(0, 5);
  }, [state.tasks, selectedDateISO]);

  const initials = state.profile.name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const shouldShowFallbackAvatar = avatarFailed || !state.profile.avatar;

  return (
    <aside className="lt-aside flex flex-col gap-7 border-t border-[#D6DDE6]/60 xl:border-t-0">
      {/* Perfil da estudante com avatar personalizável */}
      <section aria-label="Resumo do perfil" className="flex flex-col items-center text-center pt-1">
        <div className="relative">
          <button
            type="button"
            onClick={openAvatarModal}
            aria-label="Personalizar avatar"
            className="w-[140px] h-[140px] rounded-full overflow-hidden bg-[#EAF0F5] shrink-0 block cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3B599A]"
          >
            {shouldShowFallbackAvatar ? (
              <div className="w-full h-full flex items-center justify-center bg-[#A3B1D5] text-[#25354F] text-3xl font-bold">
                {initials || 'J'}
              </div>
            ) : (
              <img
                src={state.profile.avatar}
                alt={`Foto de perfil de ${state.profile.name}`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </button>

          <button
            type="button"
            onClick={openAvatarModal}
            aria-label="Alterar foto do avatar"
            title="Alterar avatar"
            className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-white border border-[#D6DDE6] text-[#3B599A] hover:bg-[#EAF0F5] shadow-sm grid place-items-center cursor-pointer transition-colors"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        <h2 className="mt-4 text-[16px] font-bold text-[#344052] leading-6">
          {state.profile.name}
        </h2>
        <p className="text-[13px] text-[#526074] leading-5">
          {state.profile.role} · {state.profile.course}
        </p>

        <button
          type="button"
          onClick={() => setActiveRoute('settings')}
          className="mt-3.5 lt-btn lt-btn--secondary !min-h-[36px] !py-1.5 !px-7 text-[13px]"
        >
          Perfil
        </button>
      </section>

      {/* Na página Agenda, substitui o calendário duplicado pela lista de compromissos do dia selecionado */}
      {activeRoute === 'agenda' ? (
        <section aria-label="Compromissos do dia selecionado" className="flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-[#344052]">Compromissos do dia</h3>
              <p className="text-[12px] text-[#526074] mt-0.5 truncate">
                {formatDateLongPT(selectedDateISO)}
              </p>
            </div>
            <button
              type="button"
              onClick={openNewReminderModal}
              className="lt-btn lt-btn--subtle !min-h-[32px] !px-2.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo</span>
            </button>
          </div>

          {selectedDayAppointments.length === 0 ? (
            <div className="rounded-[10px] bg-[#F6F5FA] p-4 text-center">
              <p className="text-[13px] font-medium text-[#526074]">
                Nenhum compromisso nesta data.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {selectedDayAppointments.map((task) => {
                const isDone = task.status === 'done';
                return (
                  <li
                    key={task.id}
                    className="group flex items-start gap-2.5 rounded-[10px] bg-[#F6F5FA] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskStatus(task.id)}
                      aria-label={
                        isDone
                          ? `Marcar "${task.title}" como pendente`
                          : `Concluir "${task.title}"`
                      }
                      className={`w-8 h-8 rounded-[8px] shrink-0 grid place-items-center transition-colors cursor-pointer ${
                        isDone
                          ? 'bg-[#7C90BC] text-white'
                          : 'bg-white text-[#3B599A] border border-[#D6DDE6] hover:bg-[#EAF0F5]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                      ) : (
                        <Calendar className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13px] font-semibold leading-[18px] truncate ${
                          isDone ? 'line-through text-[#526074]' : 'text-[#344052]'
                        }`}
                        title={task.title}
                      >
                        {task.title}
                      </p>
                      <p className="text-[11.5px] text-[#526074] tabular-nums mt-0.5 truncate">
                        {task.allDay
                          ? 'Dia inteiro'
                          : `${task.time}${task.endTime && task.endTime !== task.time ? ` – ${task.endTime}` : ''}`}
                        {task.category ? ` · ${task.category}` : ''}
                        {task.subjectId ? ` · ${task.subjectCode}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteTask(task.id)}
                      aria-label={`Excluir compromisso ${task.title}`}
                      className="opacity-70 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-[7px] grid place-items-center text-[#526074] hover:text-[#A52F48] hover:bg-[#FCE8EC] transition-opacity shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[#D6DDE6]/60">
            <span className="text-[12px] text-[#526074] truncate">
              {calendarConfig.accountEmail
                ? `Google Agenda: ${calendarConfig.accountEmail}`
                : 'Google Agenda · Não conectado'}
            </span>
            <button
              type="button"
              onClick={() => setIsCalendarIntegrationOpen(true)}
              className="lt-btn lt-btn--subtle !min-h-[30px] !px-2.5 text-[11.5px] shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Configurar</span>
            </button>
          </div>
        </section>
      ) : (
        /* Calendário interativo sincronizado com a Agenda nas demais páginas */
        <section aria-label="Calendário de estudos">
          <div className="flex items-center justify-between gap-2 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mês anterior"
              className="lt-btn lt-btn--icon"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <h3 className="text-[14px] font-bold text-[#344052]">
              {formatMonthYearPT(viewYear, viewMonth)}
            </h3>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Próximo mês"
              className="lt-btn lt-btn--icon"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {WEEKDAYS_SHORT.map((day) => (
              <span
                key={day}
                className="text-[11px] font-semibold text-[#526074] py-1"
              >
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              const marker = dayMarkers.get(cell.iso);
              const isSelected = cell.iso === selectedDateISO;
              const hasHighlight = marker?.hasHighlight && cell.inCurrentMonth;
              const hasEvent = marker?.hasEvent && cell.inCurrentMonth && !hasHighlight;

              let bgClass = 'bg-transparent hover:bg-[#F6F5FA]';
              let textClass = cell.inCurrentMonth ? 'text-[#344052]' : 'text-[#A3B1D5]';

              if (hasHighlight) {
                bgClass = 'bg-[#F08B94] hover:bg-[#EC98A4]';
                textClass = 'text-[#17263E] font-bold';
              } else if (hasEvent) {
                bgClass = 'bg-[#9EACC9] hover:bg-[#A3B1D5]';
                textClass = 'text-[#25354F] font-semibold';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDateISO(cell.iso)}
                  aria-label={formatDateLongPT(cell.iso)}
                  aria-pressed={isSelected}
                  className={`min-h-[34px] sm:min-h-[36px] rounded-[8px] text-[12.5px] tabular-nums transition-colors cursor-pointer ${bgClass} ${textClass} ${
                    isSelected ? 'outline-2 outline-[#3B599A] -outline-offset-2 font-bold' : ''
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[#D6DDE6]/60">
            <span className="text-[12px] text-[#526074] truncate">
              {calendarConfig.accountEmail
                ? `Google Agenda: ${calendarConfig.accountEmail}`
                : 'Google Agenda · Não conectado'}
            </span>
            <button
              type="button"
              onClick={() => setIsCalendarIntegrationOpen(true)}
              className="lt-btn lt-btn--subtle !min-h-[30px] !px-2.5 text-[11.5px] shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Configurar</span>
            </button>
          </div>
        </section>
      )}

      {/* Lembretes (unificados com compromissos da Agenda) */}
      <section aria-label="Lembretes" className="flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h3 className="text-[15px] font-bold text-[#344052]">Lembretes</h3>
          <button
            type="button"
            onClick={openNewReminderModal}
            className="lt-btn lt-btn--subtle !min-h-[32px] !px-2.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo</span>
          </button>
        </div>

        {visibleReminders.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] p-4 text-center">
            <p className="text-[13px] text-[#526074]">Nenhum lembrete registrado.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleReminders.map((task) => {
              const isSelectedDay = task.dateISO === selectedDateISO;
              const isDone = task.status === 'done';
              const firstReminder = task.reminders?.[0];
              return (
                <li
                  key={task.id}
                  className={`group flex items-start gap-3 rounded-[10px] p-1.5 -mx-1.5 transition-colors ${
                    isSelectedDay ? 'bg-[#F6F5FA]' : 'hover:bg-[#F6F5FA]/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTaskStatus(task.id)}
                    aria-label={
                      isDone
                        ? `Marcar compromisso "${task.title}" como pendente`
                        : `Concluir compromisso "${task.title}"`
                    }
                    className={`w-10 h-10 rounded-[10px] shrink-0 grid place-items-center transition-colors cursor-pointer ${
                      isDone
                        ? 'bg-[#7C90BC] text-white'
                        : 'bg-[#EAF0F5] text-[#3B599A] hover:bg-[#D6DDE6]'
                    }`}
                  >
                    {isDone ? (
                      <Check className="w-4 h-4" strokeWidth={2.5} />
                    ) : (
                      <Bell className="w-4 h-4" strokeWidth={2} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDateISO(task.dateISO);
                      setActiveRoute('agenda');
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p
                      className={`text-[13px] font-semibold leading-[18px] truncate ${
                        isDone ? 'line-through text-[#526074]' : 'text-[#344052]'
                      }`}
                      title={task.title}
                    >
                      {task.title}
                    </p>
                    <p className="text-[11.5px] text-[#526074] leading-[16px] mt-0.5 tabular-nums truncate">
                      {formatDateLongPT(task.dateISO)} · {task.allDay ? 'Dia inteiro' : task.time}
                    </p>
                    {firstReminder && (
                      <p className="text-[11px] text-[#3B599A] font-medium mt-0.5 truncate">
                        Alerta: {formatReminderOffsetPT(firstReminder.minutesBefore)}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Excluir lembrete ${task.title}`}
                    className="opacity-70 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 w-8 h-8 rounded-[8px] grid place-items-center text-[#526074] hover:text-[#A52F48] hover:bg-[#FCE8EC] transition-opacity shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Modal de personalização do avatar */}
      <Modal
        open={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        title="Personalizar avatar"
      >
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-3">
            <div className="w-28 h-28 rounded-full overflow-hidden bg-[#EAF0F5] border border-[#D6DDE6]">
              {draftAvatar ? (
                <img
                  src={draftAvatar}
                  alt={`Prévia do avatar de ${state.profile.name}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#A3B1D5] text-[#25354F] text-2xl font-bold">
                  {initials || 'J'}
                </div>
              )}
            </div>
            <p className="text-[12.5px] text-[#526074] text-center">
              Escolha uma imagem do seu dispositivo ou use o avatar com suas iniciais.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarFileChange}
            className="sr-only"
            aria-label="Selecionar arquivo de imagem para o avatar"
          />

          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px]"
            >
              <Upload className="w-4 h-4" />
              <span>Enviar foto</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAvatarError('');
                setDraftAvatar(DEFAULT_PROFILE_AVATAR);
              }}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 !rounded-full text-[13px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Foto padrão</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAvatarError('');
                setDraftAvatar('');
              }}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 !rounded-full text-[13px]"
            >
              Usar iniciais
            </button>
          </div>

          {avatarError && (
            <p className="text-[12.5px] font-medium text-[#A52F48] text-center">{avatarError}</p>
          )}

          <div className="pt-2 flex justify-end gap-3 border-t border-[#D6DDE6]/60">
            <button
              type="button"
              onClick={() => setIsAvatarModalOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveAvatar}
              className="lt-btn lt-btn--primary !min-h-[42px]"
            >
              Salvar avatar
            </button>
          </div>
        </div>
      </Modal>

      <GoogleCalendarModal
        open={isCalendarIntegrationOpen}
        onClose={() => setIsCalendarIntegrationOpen(false)}
      />

      {/* Modal de criação rápida na Agenda */}
      <Modal
        open={isReminderModalOpen}
        onClose={() => setIsReminderModalOpen(false)}
        title="Novo lembrete na Agenda"
      >
        <form onSubmit={handleCreateReminder} className="space-y-4">
          <div>
            <label htmlFor="rem-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Título
            </label>
            <input
              id="rem-title"
              type="text"
              value={remTitle}
              onChange={(e) => {
                setRemTitle(e.target.value);
                setRemError('');
              }}
              placeholder="Ex.: Revisar anatomia cardiovascular"
              aria-invalid={remError ? 'true' : undefined}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[16px] sm:text-[14px] text-[#344052]"
            />
            {remError && (
              <p className="mt-1 text-[12px] font-medium text-[#A52F48]">{remError}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-date" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Data
              </label>
              <input
                id="rem-date"
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052]"
              />
            </div>
            <div>
              <label htmlFor="rem-time" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Horário
              </label>
              <input
                id="rem-time"
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-subject" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Disciplina (opcional)
              </label>
              <select
                id="rem-subject"
                value={remSubjectId}
                onChange={(e) => setRemSubjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052] bg-white"
              >
                <option value="">Sem disciplina vinculada</option>
                {state.subjects
                  .filter((s) => !s.archived)
                  .map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="rem-cat" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Categoria
              </label>
              <select
                id="rem-cat"
                value={remCategory}
                onChange={(e) => setRemCategory(e.target.value as AppointmentCategory)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052] bg-white"
              >
                {ALL_APPOINTMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rem-offset" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Alerta do lembrete
            </label>
            <select
              id="rem-offset"
              value={remMinutesBefore}
              onChange={(e) => setRemMinutesBefore(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052] bg-white"
            >
              <option value={10}>10 minutos antes</option>
              <option value={15}>15 minutos antes</option>
              <option value={30}>30 minutos antes</option>
              <option value={60}>1 hora antes</option>
              <option value={1440}>1 dia antes</option>
            </select>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsReminderModalOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar na Agenda
            </button>
          </div>
        </form>
      </Modal>
    </aside>
  );
}
