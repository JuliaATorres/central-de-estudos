import {CalendarExportPanel} from './CalendarExportPanel';
import React, { useEffect, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Info, Smartphone } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import {
  ALL_APPOINTMENT_CATEGORIES,
  CalendarSyncDirection,
} from '../../services/calendarIntegration';
import { AppointmentCategory } from '../../types/study';
import { SAO_PAULO_TIMEZONE } from '../../utils/date';
import { Modal } from '../ui/Modal';

interface GoogleCalendarModalProps {
  open: boolean;
  onClose: () => void;
}

export function GoogleCalendarModal({ open, onClose }: GoogleCalendarModalProps) {
  const { state, remote, calendarConfig, updateCalendarConfig } = useStudy();
  const hasValidSession = Boolean(state.profile.email?.trim());

  const [accountEmail, setAccountEmail] = useState(calendarConfig.accountEmail ?? '');
  const [selectedCalendarId, setSelectedCalendarId] = useState(calendarConfig.selectedCalendarId);
  const [syncDirection, setSyncDirection] = useState<CalendarSyncDirection>(
    calendarConfig.syncDirection
  );
  const [syncCategories, setSyncCategories] = useState<AppointmentCategory[]>(
    calendarConfig.syncCategories
  );
  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState(
    calendarConfig.defaultReminderMinutes
  );
  const [mobilePushNotifications, setMobilePushNotifications] = useState(
    calendarConfig.mobilePushNotifications
  );
  const [oauthNoticeVisible, setOauthNoticeVisible] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAccountEmail(calendarConfig.accountEmail ?? '');
    setSelectedCalendarId(calendarConfig.selectedCalendarId);
    setSyncDirection(calendarConfig.syncDirection);
    setSyncCategories(calendarConfig.syncCategories);
    setDefaultReminderMinutes(calendarConfig.defaultReminderMinutes);
    setMobilePushNotifications(calendarConfig.mobilePushNotifications);
    setOauthNoticeVisible(false);
  }, [open, calendarConfig]);

  const toggleCategory = (cat: AppointmentCategory) => {
    setSyncCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCalendarConfig({
      accountEmail: hasValidSession ? accountEmail.trim() || undefined : undefined,
      selectedCalendarId,
      syncDirection,
      syncCategories,
      defaultReminderMinutes,
      mobilePushNotifications,
      syncEnabled: false,
      status: 'disconnected',
    });
    onClose();
  };

  if(remote)return <Modal open={open} onClose={onClose} title="Sincronização com Google Agenda"><CalendarExportPanel open={open}/></Modal>;

  return (
    <Modal open={open} onClose={onClose} title="Integração com Google Agenda">
      <form onSubmit={handleSave} className="space-y-4">
        {/* Status real da conexão */}
        <div className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#3B599A]" />
              <span className="text-[13px] font-bold text-[#344052]">
                Status da conexão: Desconectada
              </span>
            </div>
            <span className="text-[11.5px] font-semibold text-[#526074] tabular-nums">
              Fuso: {SAO_PAULO_TIMEZONE}
            </span>
          </div>

          <p className="text-[12.5px] text-[#526074] leading-5">
            {hasValidSession
              ? 'A estrutura de sincronização está pronta para receber a autorização OAuth do Google Calendar.'
              : 'Para conectar o Google Agenda, é necessário primeiro autenticar sua Conta Google em uma sessão válida.'}
          </p>

          <button
            type="button"
            disabled={!hasValidSession}
            onClick={() => setOauthNoticeVisible((v) => !v)}
            className="lt-btn lt-btn--secondary !min-h-[38px] !px-4 text-[12.5px]"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Conectar Google Agenda</span>
          </button>

          {!hasValidSession && (
            <p className="text-[11.5px] text-[#526074]">
              Ação desabilitada enquanto não houver uma sessão autenticada. Você já pode salvar suas
              preferências locais de lembretes abaixo.
            </p>
          )}

          {oauthNoticeVisible && hasValidSession && (
            <div
              role="status"
              className="rounded-[8px] bg-[#EAF0F5] border border-[#9EACC9] p-3 text-[12.5px] text-[#25354F] flex items-start gap-2.5"
            >
              <Info className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
              <p className="leading-5">
                A conexão real depende da ativação do fluxo OAuth 2.0 com a API oficial do Google
                Calendar. Suas preferências abaixo já ficam salvas para o momento da autorização.
              </p>
            </div>
          )}
        </div>

        {/* Conta e calendário de destino */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="gcal-email"
              className="block text-[13px] font-semibold text-[#344052] mb-1.5"
            >
              Conta Google vinculada
            </label>
            <input
              id="gcal-email"
              type="email"
              disabled={!hasValidSession}
              value={hasValidSession ? accountEmail : ''}
              onChange={(e) => setAccountEmail(e.target.value)}
              placeholder={
                hasValidSession
                  ? 'Conta autenticada'
                  : 'Disponível após autenticação OAuth'
              }
              className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px] text-[#344052] disabled:bg-[#ECECF0] disabled:border-[#D6DDE6] disabled:text-[#697484]"
            />
          </div>

          <div>
            <label
              htmlFor="gcal-calendar"
              className="block text-[13px] font-semibold text-[#344052] mb-1.5"
            >
              Calendário padrão
            </label>
            <select
              id="gcal-calendar"
              value={selectedCalendarId}
              onChange={(e) => setSelectedCalendarId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px] bg-white text-[#344052]"
            >
              {calendarConfig.availableCalendars.map((cal) => (
                <option key={cal.id} value={cal.id}>
                  {cal.summary}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Direção da sincronização */}
        <div>
          <label
            htmlFor="gcal-direction"
            className="block text-[13px] font-semibold text-[#344052] mb-1.5"
          >
            Preferência de sincronização
          </label>
          <select
            id="gcal-direction"
            value={syncDirection}
            onChange={(e) => setSyncDirection(e.target.value as CalendarSyncDirection)}
            className="w-full min-h-[42px] px-3 py-2 border border-[#697484] rounded-[10px] text-[13.5px] bg-white text-[#344052]"
          >
            <option value="bidirectional">Bidirecional (enviar e receber eventos)</option>
            <option value="push_only">Somente enviar compromissos para o Google Agenda</option>
            <option value="pull_only">Somente consultar eventos do Google Agenda</option>
          </select>
        </div>

        {/* Categorias incluídas na sincronização */}
        <div>
          <span className="block text-[13px] font-semibold text-[#344052] mb-2">
            Categorias incluídas quando sincronizado
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_APPOINTMENT_CATEGORIES.map((cat) => {
              const checked = syncCategories.includes(cat);
              return (
                <label
                  key={cat}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-[8px] border text-[13px] cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF0F5] border-[#3B599A] text-[#17263E] font-semibold'
                      : 'bg-[#F6F5FA] border-[#D6DDE6] text-[#526074]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat)}
                    className="w-4 h-4 accent-[#3B599A]"
                  />
                  <span>{cat}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Notificações e lembretes padrão no celular */}
        <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[#344052]">
            <Smartphone className="w-4 h-4 text-[#3B599A]" />
            <span>Padrão de lembretes e notificações no celular</span>
          </div>

          <label className="flex items-start gap-2.5 text-[13px] text-[#344052] cursor-pointer">
            <input
              type="checkbox"
              checked={mobilePushNotifications}
              onChange={(e) => setMobilePushNotifications(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#3B599A]"
            />
            <span>
              Preparar eventos com notificação pop-up compatível com alertas no celular pelo Google
              Agenda
            </span>
          </label>

          <div>
            <label
              htmlFor="gcal-default-rem"
              className="block text-[12.5px] font-semibold text-[#526074] mb-1"
            >
              Antecedência padrão ao criar novos compromissos
            </label>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#3B599A] shrink-0" />
              <select
                id="gcal-default-rem"
                value={defaultReminderMinutes}
                onChange={(e) => setDefaultReminderMinutes(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-1.5 border border-[#697484] rounded-[8px] text-[13.5px] bg-white text-[#344052]"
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

        <div className="pt-2 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
          >
            Fechar
          </button>
          <button type="submit" className="lt-btn lt-btn--primary !min-h-[42px]">
            <CheckCircle2 className="w-4 h-4" />
            <span>Salvar preferências</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
