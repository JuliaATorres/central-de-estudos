import { AppointmentCategory, StudyTask } from '../types/study';
import { SAO_PAULO_TIMEZONE } from '../utils/date';

export type CalendarProviderId = 'google_calendar';

export type CalendarConnectionStatus = 'disconnected' | 'oauth_pending' | 'connected';

export type CalendarSyncDirection = 'bidirectional' | 'push_only' | 'pull_only';

export interface GoogleCalendarDescriptor {
  id: string;
  summary: string;
  primary?: boolean;
  timeZone: string;
}

export interface ExternalCalendarEvent {
  externalId: string;
  provider: CalendarProviderId;
  calendarId: string;
  title: string;
  description?: string;
  dateISO: string;
  endDateISO?: string;
  time: string;
  endTime?: string;
  allDay?: boolean;
  timeZone: string;
}

export interface CalendarIntegrationConfig {
  provider: CalendarProviderId;
  status: CalendarConnectionStatus;
  accountEmail?: string;
  selectedCalendarId: string;
  availableCalendars: GoogleCalendarDescriptor[];
  syncEnabled: boolean;
  syncDirection: CalendarSyncDirection;
  syncCategories: AppointmentCategory[];
  defaultReminderMinutes: number;
  mobilePushNotifications: boolean;
  timeZone: string;
  lastUpdatedAt?: string;
}

export interface GoogleCalendarEventPayload {
  summary: string;
  description?: string;
  start:
    | { date: string }
    | { dateTime: string; timeZone: string };
  end:
    | { date: string }
    | { dateTime: string; timeZone: string };
  reminders: {
    useDefault: boolean;
    overrides?: Array<{ method: 'popup' | 'email'; minutes: number }>;
  };
}

export interface CalendarIntegrationProvider {
  readonly providerId: CalendarProviderId;
  readonly displayName: string;
  getConfig(): CalendarIntegrationConfig;
  saveConfig(patch: Partial<CalendarIntegrationConfig>): CalendarIntegrationConfig;
  buildGoogleEventPayload(task: StudyTask, config: CalendarIntegrationConfig): GoogleCalendarEventPayload;
  fetchUpcomingEvents(rangeStartISO: string, rangeEndISO: string): Promise<ExternalCalendarEvent[]>;
  resetConfig(): CalendarIntegrationConfig;
}

const GOOGLE_CALENDAR_CONFIG_KEY = 'learnthru.integration.google_calendar.v2';

export const ALL_APPOINTMENT_CATEGORIES: AppointmentCategory[] = [
  'Prova',
  'Aula',
  'Trabalho',
  'Sessão de estudo',
  'Compromisso pessoal',
];

export const DEFAULT_GOOGLE_CALENDAR_CONFIG: CalendarIntegrationConfig = {
  provider: 'google_calendar',
  status: 'disconnected',
  selectedCalendarId: 'primary',
  availableCalendars: [
    {
      id: 'primary',
      summary: 'Agenda principal (após autorização OAuth)',
      primary: true,
      timeZone: SAO_PAULO_TIMEZONE,
    },
  ],
  syncEnabled: false,
  syncDirection: 'bidirectional',
  syncCategories: [...ALL_APPOINTMENT_CATEGORIES],
  defaultReminderMinutes: 30,
  mobilePushNotifications: true,
  timeZone: SAO_PAULO_TIMEZONE,
};

/**
 * Adaptador preparado para futura integração com a API oficial do Google Calendar via OAuth 2.0.
 * Não simula conexão real sem autorização OAuth do usuário.
 */
class GoogleCalendarIntegrationAdapter implements CalendarIntegrationProvider {
  readonly providerId: CalendarProviderId = 'google_calendar';
  readonly displayName = 'Google Agenda';

  getConfig(): CalendarIntegrationConfig {
    try {
      const raw = window.localStorage.getItem(GOOGLE_CALENDAR_CONFIG_KEY);
      if (!raw) return DEFAULT_GOOGLE_CALENDAR_CONFIG;
      const parsed = JSON.parse(raw) as Partial<CalendarIntegrationConfig>;
      return {
        ...DEFAULT_GOOGLE_CALENDAR_CONFIG,
        ...parsed,
        provider: 'google_calendar',
        // Sem autorização OAuth ativa nesta etapa, o estado permanece desconectado
        status: 'disconnected',
        timeZone: SAO_PAULO_TIMEZONE,
      };
    } catch {
      return DEFAULT_GOOGLE_CALENDAR_CONFIG;
    }
  }

  saveConfig(patch: Partial<CalendarIntegrationConfig>): CalendarIntegrationConfig {
    const current = this.getConfig();
    const next: CalendarIntegrationConfig = {
      ...current,
      ...patch,
      provider: 'google_calendar',
      status: 'disconnected',
      timeZone: SAO_PAULO_TIMEZONE,
      lastUpdatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(GOOGLE_CALENDAR_CONFIG_KEY, JSON.stringify(next));
    } catch {
      // Ignora indisponibilidade de LocalStorage
    }
    return next;
  }

  buildGoogleEventPayload(
    task: StudyTask,
    config: CalendarIntegrationConfig
  ): GoogleCalendarEventPayload {
    const tz = task.timezone || config.timeZone || SAO_PAULO_TIMEZONE;
    const endDate = task.endDateISO || task.dateISO;
    const reminderOverrides =
      task.reminders && task.reminders.length > 0
        ? task.reminders.map((r) => ({
            method: (r.method === 'email' ? 'email' : 'popup') as 'popup' | 'email',
            minutes: r.minutesBefore,
          }))
        : config.mobilePushNotifications
          ? [{ method: 'popup' as const, minutes: config.defaultReminderMinutes }]
          : [];

    if (task.allDay) {
      return {
        summary: task.title,
        description: task.description,
        start: { date: task.dateISO },
        end: { date: endDate },
        reminders: {
          useDefault: false,
          overrides: reminderOverrides,
        },
      };
    }

    const startTime = task.time || '09:00';
    const endTime = task.endTime || startTime;

    return {
      summary: task.title,
      description: task.description,
      start: {
        dateTime: `${task.dateISO}T${startTime}:00`,
        timeZone: tz,
      },
      end: {
        dateTime: `${endDate}T${endTime}:00`,
        timeZone: tz,
      },
      reminders: {
        useDefault: false,
        overrides: reminderOverrides,
      },
    };
  }

  async fetchUpcomingEvents(
    _rangeStartISO: string,
    _rangeEndISO: string
  ): Promise<ExternalCalendarEvent[]> {
    // Sem autorização OAuth ativa, nenhum evento externo simulado é retornado.
    return [];
  }

  resetConfig(): CalendarIntegrationConfig {
    try {
      window.localStorage.removeItem(GOOGLE_CALENDAR_CONFIG_KEY);
    } catch {
      // Ignora indisponibilidade de LocalStorage
    }
    return DEFAULT_GOOGLE_CALENDAR_CONFIG;
  }
}

export const googleCalendarService: CalendarIntegrationProvider =
  new GoogleCalendarIntegrationAdapter();
