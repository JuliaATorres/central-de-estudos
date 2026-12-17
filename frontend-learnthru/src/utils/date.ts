export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

const MONTHS_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const MONTHS_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAYS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export const WEEKDAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/**
 * Retorna a data atual no fuso horário America/Sao_Paulo em formato YYYY-MM-DD.
 */
export function getTodayInSaoPauloISO(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: SAO_PAULO_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback se Intl timeZone não estiver disponível
  }
  return toISODate(now);
}

export function formatHeaderDatePT(isoOrDate?: Date | string): string {
  const iso =
    typeof isoOrDate === 'string'
      ? isoOrDate
      : isoOrDate instanceof Date
        ? toISODate(isoOrDate)
        : getTodayInSaoPauloISO();
  return formatDateLongPT(iso);
}

export function formatDateDots(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}.${m}.${y}`;
}

export function formatDateShortPT(isoDate: string): string {
  const [, m, d] = isoDate.split('-').map(Number);
  if (!m || !d) return isoDate;
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function formatDateLongPT(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  const weekday = WEEKDAYS_FULL[date.getDay()];
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}, ${weekday}`;
}

export function formatMonthYearPT(year: number, monthIndex: number): string {
  return `${MONTHS_FULL[monthIndex]} ${year}`;
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

/**
 * Gera grade de 35 ou 42 células iniciando na segunda-feira,
 * fiel ao calendário da referência visual.
 */
export function buildCalendarMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDayOfMonth = new Date(year, monthIndex, 1);
  // 0 (Dom) -> 6, 1 (Seg) -> 0 ...
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, monthIndex, 1 - startOffset + i);
    cells.push({
      iso: toISODate(cellDate),
      day: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

/**
 * Retorna os 7 dias da semana (Seg..Dom) que contém a data informada.
 */
export function buildWeekGrid(isoDate: string): Array<{ iso: string; day: number; weekdayShort: string; label: string }> {
  const base = parseISODate(isoDate);
  const mondayOffset = (base.getDay() + 6) % 7;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - mondayOffset);

  const days: Array<{ iso: string; day: number; weekdayShort: string; label: string }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const iso = toISODate(d);
    days.push({
      iso,
      day: d.getDate(),
      weekdayShort: WEEKDAYS_SHORT[i],
      label: formatDateShortPT(iso),
    });
  }
  return days;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, (d || 1) + days);
  return toISODate(date);
}

export function formatReminderOffsetPT(minutesBefore: number): string {
  if (minutesBefore <= 0) return 'No horário do evento';
  if (minutesBefore < 60) return `${minutesBefore} min antes`;
  if (minutesBefore === 60) return '1 hora antes';
  if (minutesBefore < 1440) {
    const hours = Math.round(minutesBefore / 60);
    return `${hours} horas antes`;
  }
  const days = Math.round(minutesBefore / 1440);
  return days === 1 ? '1 dia antes' : `${days} dias antes`;
}
