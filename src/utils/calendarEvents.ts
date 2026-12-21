import {
  CalendarEvent,
  CalendarEventColor,
  CalendarRecurrence,
  TodoItem,
} from '../types';
import { getLocalTodayIso } from './todoRecurrence';

export const CALENDAR_COLORS: {
  id: CalendarEventColor;
  label: string;
  hex: string;
  bgClass: string;
  textClass: string;
  dotClass: string;
}[] = [
  {
    id: 'iris',
    label: 'Лаванда',
    hex: '#838BCC',
    bgClass: 'bg-[#838BCC]/14',
    textClass: 'text-[#555EA8]',
    dotClass: 'bg-[#838BCC]',
  },
  {
    id: 'ocean',
    label: 'Голубой',
    hex: '#4E88B8',
    bgClass: 'bg-[#C7F3F6]/70',
    textClass: 'text-[#2D6491]',
    dotClass: 'bg-[#4E88B8]',
  },
  {
    id: 'rose',
    label: 'Розовый',
    hex: '#D96B8A',
    bgClass: 'bg-[#FADCFE]/70',
    textClass: 'text-[#9F3D5E]',
    dotClass: 'bg-[#D96B8A]',
  },
  {
    id: 'mint',
    label: 'Мята',
    hex: '#3B9B82',
    bgClass: 'bg-emerald-100/75',
    textClass: 'text-emerald-800',
    dotClass: 'bg-[#3B9B82]',
  },
];

export const CALENDAR_RECURRENCE_OPTIONS: {
  id: CalendarRecurrence;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'none', label: 'Не повторять', shortLabel: '' },
  { id: 'weekly', label: 'Каждую неделю', shortLabel: 'Еженедельно' },
  { id: 'monthly', label: 'Каждый месяц', shortLabel: 'Ежемесячно' },
  { id: 'yearly', label: 'Каждый год', shortLabel: 'Ежегодно' },
];

export function getCalendarColorMeta(color?: CalendarEventColor) {
  return CALENDAR_COLORS.find((c) => c.id === color) ?? CALENDAR_COLORS[0];
}

export function getCalendarRecurrenceShortLabel(
  recurrence?: CalendarRecurrence
): string | null {
  if (!recurrence || recurrence === 'none') return null;
  return (
    CALENDAR_RECURRENCE_OPTIONS.find((opt) => opt.id === recurrence)?.shortLabel || null
  );
}

export function parseIsoDateParts(iso: string): {
  year: number;
  monthIndex: number;
  day: number;
} | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const monthIndex = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  return { year, monthIndex, day };
}

export function formatIsoFromParts(
  year: number,
  monthIndex: number,
  day: number
): string {
  const dt = new Date(year, monthIndex, day);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function addDaysToIso(baseIso: string, deltaDays: number): string {
  const parts = parseIsoDateParts(baseIso);
  if (!parts) return getLocalTodayIso();
  return formatIsoFromParts(parts.year, parts.monthIndex, parts.day + deltaDays);
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function doesEventOccurOnDate(
  event: CalendarEvent,
  targetIso: string
): boolean {
  if (!event.date || targetIso < event.date) return false;
  const recurrence = event.recurrence || 'none';

  if (recurrence === 'none') {
    const end =
      event.endDate && event.endDate >= event.date ? event.endDate : event.date;
    return targetIso >= event.date && targetIso <= end;
  }

  const start = parseIsoDateParts(event.date);
  const target = parseIsoDateParts(targetIso);
  if (!start || !target) return false;

  if (recurrence === 'weekly') {
    const startDate = new Date(start.year, start.monthIndex, start.day);
    const targetDate = new Date(target.year, target.monthIndex, target.day);
    return startDate.getDay() === targetDate.getDay();
  }

  if (recurrence === 'monthly') {
    const clampedDay = Math.min(
      start.day,
      getDaysInMonth(target.year, target.monthIndex)
    );
    return target.day === clampedDay;
  }

  // yearly
  if (target.monthIndex !== start.monthIndex) return false;
  const clampedDay = Math.min(
    start.day,
    getDaysInMonth(target.year, target.monthIndex)
  );
  return target.day === clampedDay;
}

export interface DayDot {
  colorHex: string;
}

export function getDotsForDate(
  events: CalendarEvent[],
  todos: TodoItem[],
  dateIso: string
): DayDot[] {
  const dots: DayDot[] = [];
  for (const ev of events) {
    if (doesEventOccurOnDate(ev, dateIso)) {
      dots.push({ colorHex: getCalendarColorMeta(ev.color).hex });
    }
  }
  for (const todo of todos) {
    if (!todo.archived && !todo.done && todo.deadline?.trim() === dateIso) {
      dots.push({ colorHex: '#D97706' });
    }
  }
  return dots;
}

export interface UpcomingAgendaItem {
  date: string;
  time: string;
  title: string;
  colorHex: string;
  isDeadline: boolean;
}

export function getUpcomingCalendarAgenda(
  events: CalendarEvent[],
  todos: TodoItem[],
  fromIso: string = getLocalTodayIso(),
  days = 30
): UpcomingAgendaItem[] {
  const result: UpcomingAgendaItem[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const dateIso = addDaysToIso(fromIso, offset);
    const dayItems: UpcomingAgendaItem[] = [];

    for (const ev of events) {
      if (doesEventOccurOnDate(ev, dateIso)) {
        dayItems.push({
          date: dateIso,
          time: ev.allDay || !ev.time ? '' : ev.time,
          title: ev.title,
          colorHex: getCalendarColorMeta(ev.color).hex,
          isDeadline: false,
        });
      }
    }

    for (const todo of todos) {
      if (!todo.archived && !todo.done && todo.deadline?.trim() === dateIso) {
        dayItems.push({
          date: dateIso,
          time: '',
          title: todo.text,
          colorHex: '#D97706',
          isDeadline: true,
        });
      }
    }

    dayItems.sort((a, b) => {
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time) return -1;
      if (b.time) return 1;
      if (a.isDeadline !== b.isDeadline) return a.isDeadline ? 1 : -1;
      return a.title.localeCompare(b.title, 'ru');
    });

    result.push(...dayItems);
  }

  return result;
}

const MONTH_NAMES_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function formatCalendarMonthYear(
  year: number,
  monthIndex: number
): string {
  const name = MONTH_NAMES_RU[monthIndex] || '';
  return `${name} ${year}`;
}

export function formatSelectedDayHeading(
  dateIso: string,
  todayIso: string
): string {
  const parsed = new Date(`${dateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  const currentYear = new Date().getFullYear();
  const formatted = parsed.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(parsed.getFullYear() !== currentYear ? { year: 'numeric' } : {}),
  });
  if (dateIso === todayIso) {
    return `Сегодня, ${formatted}`;
  }
  const tomorrowIso = addDaysToIso(todayIso, 1);
  if (dateIso === tomorrowIso) {
    return `Завтра, ${formatted}`;
  }
  const weekday = parsed.toLocaleDateString('ru-RU', { weekday: 'long' });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatted}`;
}
