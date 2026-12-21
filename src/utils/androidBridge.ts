import { CalendarEvent, KickEntry, TodoItem } from '../types';
import { getUpcomingCalendarAgenda } from './calendarEvents';
import { toLocalDateInput } from './pressureAnalytics';
import { getLocalTodayIso } from './todoRecurrence';

interface NativeAndroidBridge {
  saveBackup?: (filename: string, jsonContent: string) => void;
  openFile?: (filename: string, mimeType: string, base64Content: string) => void;
  shareFile?: (filename: string, mimeType: string, base64Content: string) => void;
  syncKicksWidget?: (todayIso: string, todayCount: number, latestTodayTs: number) => void;
  consumePendingWidgetKicks?: () => string;
  syncCalendarWidget?: (agendaJson: string) => void;
  consumeLaunchTarget?: () => string;
}

function getBridge(): NativeAndroidBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { AndroidBridge?: NativeAndroidBridge }).AndroidBridge;
}

export function hasAndroidBridge(): boolean {
  return Boolean(getBridge());
}

export function syncKicksWidgetSnapshot(kickEntries: KickEntry[]): void {
  const bridge = getBridge();
  if (!bridge?.syncKicksWidget) return;

  const todayIso = getLocalTodayIso();
  let todayCount = 0;
  let latestTodayTs = 0;

  for (const entry of kickEntries) {
    if (toLocalDateInput(entry.measuredAt) === todayIso) {
      todayCount += 1;
      if (entry.measuredAt > latestTodayTs) {
        latestTodayTs = entry.measuredAt;
      }
    }
  }

  try {
    bridge.syncKicksWidget(todayIso, todayCount, latestTodayTs);
  } catch {
    // ignore bridge call error
  }
}

export function consumePendingWidgetKicksFromAndroid(): number[] {
  const bridge = getBridge();
  if (!bridge?.consumePendingWidgetKicks) return [];
  try {
    const raw = bridge.consumePendingWidgetKicks();
    if (!raw || raw === '[]') return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => Number(item))
      .filter((ts) => Number.isFinite(ts) && ts > 0);
  } catch {
    return [];
  }
}

export function syncCalendarWidgetSnapshot(
  events: CalendarEvent[],
  todos: TodoItem[]
): void {
  const bridge = getBridge();
  if (!bridge?.syncCalendarWidget) return;

  const todayIso = getLocalTodayIso();
  const agenda = getUpcomingCalendarAgenda(events, todos, todayIso, 30).slice(0, 24);
  try {
    bridge.syncCalendarWidget(JSON.stringify(agenda));
  } catch {
    // ignore bridge call error
  }
}

export function consumeLaunchTargetFromAndroid(): 'kicks' | 'calendar' | null {
  const bridge = getBridge();
  if (!bridge?.consumeLaunchTarget) return null;
  try {
    const target = bridge.consumeLaunchTarget()?.trim();
    if (target === 'kicks' || target === 'calendar') {
      return target;
    }
    return null;
  } catch {
    return null;
  }
}
