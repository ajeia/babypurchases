import { TodoRecurrence } from '../types';

export const RECURRENCE_OPTIONS: {
  id: TodoRecurrence;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'none', label: 'Не повторять', shortLabel: '' },
  { id: 'daily', label: 'Каждый день', shortLabel: 'Ежедневно' },
  { id: 'weekly', label: 'Каждую неделю', shortLabel: 'Еженедельно' },
  { id: 'monthly', label: 'Каждый месяц', shortLabel: 'Ежемесячно' },
  { id: 'half_yearly', label: 'Раз в полгода', shortLabel: 'Раз в полгода' },
  { id: 'yearly', label: 'Каждый год', shortLabel: 'Ежегодно' },
];

export function getRecurrenceShortLabel(recurrence?: TodoRecurrence): string | null {
  if (!recurrence || recurrence === 'none') return null;
  return RECURRENCE_OPTIONS.find((opt) => opt.id === recurrence)?.shortLabel || null;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clampDayInMonth(year: number, monthIndex: number, day: number): number {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return Math.min(day, daysInMonth);
}

export function advanceDeadlineIso(
  baseIso: string | undefined,
  recurrence: TodoRecurrence
): string | undefined {
  if (recurrence === 'none') return baseIso;
  const source = baseIso?.trim() || getLocalTodayIso();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(source);
  if (!match) return baseIso;

  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);

  if (recurrence === 'daily') {
    const dt = new Date(year, monthIdx, day + 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  }

  if (recurrence === 'weekly') {
    const dt = new Date(year, monthIdx, day + 7);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  }

  if (recurrence === 'monthly' || recurrence === 'half_yearly') {
    const stepMonths = recurrence === 'half_yearly' ? 6 : 1;
    const totalMonths = year * 12 + monthIdx + stepMonths;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonthIdx = totalMonths % 12;
    const nextDay = clampDayInMonth(nextYear, nextMonthIdx, day);
    return `${nextYear}-${String(nextMonthIdx + 1).padStart(2, '0')}-${String(nextDay).padStart(
      2,
      '0'
    )}`;
  }

  // yearly
  const nextYear = year + 1;
  const nextDay = clampDayInMonth(nextYear, monthIdx, day);
  return `${nextYear}-${String(monthIdx + 1).padStart(2, '0')}-${String(nextDay).padStart(
    2,
    '0'
  )}`;
}

export function formatShortDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const currentYear = new Date().getFullYear();
  return parsed.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    ...(parsed.getFullYear() !== currentYear ? { year: 'numeric' } : {}),
  });
}
