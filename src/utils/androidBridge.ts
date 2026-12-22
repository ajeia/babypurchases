import { CalendarEvent, KickEntry, KickIntensity, TodoItem } from '../types';
import {
  formatIsoFromParts,
  getDotsForDate,
  getUpcomingCalendarAgenda,
  parseIsoDateParts,
} from './calendarEvents';
import { toLocalDateInput } from './pressureAnalytics';
import { getLocalTodayIso } from './todoRecurrence';

export interface PendingWidgetKick {
  measuredAt: number;
  intensity?: KickIntensity;
}

interface NativeAndroidBridge {
  saveBackup?: (filename: string, jsonContent: string) => void;
  openFile?: (filename: string, mimeType: string, base64Content: string) => void;
  shareFile?: (filename: string, mimeType: string, base64Content: string) => void;
  syncKicksWidget?: (
    todayIso: string,
    todayCount: number,
    latestTodayTs: number,
    activeCount: number,
    moderateCount: number,
    singleCount: number
  ) => void;
  consumePendingWidgetKicks?: () => string;
  syncCalendarWidget?: (payloadJson: string) => void;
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
  let activeCount = 0;
  let moderateCount = 0;
  let singleCount = 0;

  for (const entry of kickEntries) {
    if (toLocalDateInput(entry.measuredAt) === todayIso) {
      todayCount += 1;
      if (entry.measuredAt > latestTodayTs) {
        latestTodayTs = entry.measuredAt;
      }
      if (entry.intensity === 'active') activeCount += 1;
      else if (entry.intensity === 'moderate') moderateCount += 1;
      else if (entry.intensity === 'single') singleCount += 1;
    }
  }

  try {
    bridge.syncKicksWidget(
      todayIso,
      todayCount,
      latestTodayTs,
      activeCount,
      moderateCount,
      singleCount
    );
  } catch {
    // ignore bridge call error
  }
}

export function consumePendingWidgetKicksFromAndroid(): PendingWidgetKick[] {
  const bridge = getBridge();
  if (!bridge?.consumePendingWidgetKicks) return [];
  try {
    const raw = bridge.consumePendingWidgetKicks();
    if (!raw || raw === '[]') return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: PendingWidgetKick[] = [];
    for (const item of parsed) {
      if (typeof item === 'number' || typeof item === 'string') {
        const ts = Number(item);
        if (Number.isFinite(ts) && ts > 0) {
          results.push({ measuredAt: ts });
        }
      } else if (item && typeof item === 'object') {
        const ts = Number((item as { ts?: unknown; measuredAt?: unknown }).ts ?? (item as { measuredAt?: unknown }).measuredAt);
        if (Number.isFinite(ts) && ts > 0) {
          const rawIntensity = (item as { intensity?: unknown }).intensity;
          const intensity: KickIntensity | undefined =
            rawIntensity === 'active' ||
            rawIntensity === 'moderate' ||
            rawIntensity === 'single'
              ? rawIntensity
              : undefined;
          results.push({ measuredAt: ts, intensity });
        }
      }
    }
    return results;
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
  const upcoming = getUpcomingCalendarAgenda(events, todos, todayIso, 45).slice(0, 16);

  // Pre-compute busy day colors across -6..+12 months so month paging in the widget displays event dots
  const dayDots: Record<string, string[]> = {};
  const todayParts = parseIsoDateParts(todayIso);
  if (todayParts) {
    const rangeStart = new Date(todayParts.year, todayParts.monthIndex - 6, -6);
    const rangeEnd = new Date(todayParts.year, todayParts.monthIndex + 13, 7);
    for (
      const dt = new Date(rangeStart);
      dt <= rangeEnd;
      dt.setDate(dt.getDate() + 1)
    ) {
      const iso = formatIsoFromParts(dt.getFullYear(), dt.getMonth(), dt.getDate());
      const dots = getDotsForDate(events, todos, iso);
      if (dots.length > 0) {
        dayDots[iso] = dots.slice(0, 3).map((d) => d.colorHex);
      }
    }
  }

  try {
    bridge.syncCalendarWidget(JSON.stringify({ dayDots, upcoming }));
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
