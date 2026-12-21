import React, { useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowUpNarrowWide,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Footprints,
  Trash2,
  X,
} from 'lucide-react';
import { KickEntry, KickIntensity } from '../types';
import { useBackLayer } from '../utils/backNavigation';
import {
  formatBpDate,
  formatBpDateTime,
  formatBpTime,
  getTimeSlotHours,
  getTimeSlotId,
  getTimeSlotLabel,
  parseLocalDateTimeInputs,
  TimeSlotId,
  toLocalDateInput,
  toLocalTimeInput,
} from '../utils/pressureAnalytics';

interface KicksTrackerViewProps {
  entries: KickEntry[];
  sortDirection: 'desc' | 'asc';
  collapsedDays: Record<string, boolean>;
  onChangeSortDirection: (dir: 'desc' | 'asc') => Promise<void>;
  onChangeCollapsedDays: (next: Record<string, boolean>) => Promise<void>;
  onBack?: () => void;
  onSaveEntry: (
    entry: Omit<KickEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

type PeriodFilter = '7d' | '14d' | '30d' | 'all';
type StatsPeriodFilter = 'all' | '7d' | '14d' | '30d' | 'custom';

function formatDurationMinutes(totalMins: number): string {
  const rounded = Math.max(1, Math.round(totalMins));
  if (rounded < 60) return `${rounded} мин`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m > 0 ? `${h} ч ${m} мин` : `${h} ч`;
}

const KICK_INTENSITY_OPTIONS: readonly { id: KickIntensity; label: string }[] = [
  { id: 'active', label: 'Активные шевеления' },
  { id: 'moderate', label: 'Средние' },
  { id: 'single', label: 'Разовые' },
];

export function getKickIntensityLabel(intensity?: KickIntensity): string {
  switch (intensity) {
    case 'active':
      return 'Активные шевеления';
    case 'moderate':
      return 'Средние';
    case 'single':
      return 'Разовые';
    default:
      return '';
  }
}

function getKickIntensityTextClass(intensity?: KickIntensity): string {
  switch (intensity) {
    case 'active':
      return 'text-[#838BCC]';
    case 'moderate':
      return 'text-[#4E88B8]';
    case 'single':
      return 'text-[#5D6182]';
    default:
      return 'text-[#5D6182]';
  }
}

function getTimeOfDayMs(ts: number): number {
  const d = new Date(ts);
  return (
    ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 +
    d.getMilliseconds()
  );
}

function formatDayHeading(ts: number, todayKey: string, yesterdayKey: string): string {
  const key = toLocalDateInput(ts);
  if (key === todayKey) return 'Сегодня';
  if (key === yesterdayKey) return 'Вчера';
  const nowYear = new Date().getFullYear();
  const entryYear = new Date(ts).getFullYear();
  return new Date(ts).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(entryYear !== nowYear ? { year: 'numeric' } : {}),
  });
}

export const KicksTrackerView: React.FC<KicksTrackerViewProps> = ({
  entries,
  sortDirection,
  collapsedDays,
  onChangeSortDirection,
  onChangeCollapsedDays,
  onBack,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('all');

  // Phantom quick-entry row state
  const [quickIntensity, setQuickIntensity] = useState<'' | KickIntensity>('');
  const [quickShowMeta, setQuickShowMeta] = useState(false);
  const [quickTimeTouched, setQuickTimeTouched] = useState(false);
  const [quickDate, setQuickDate] = useState(() => toLocalDateInput(Date.now()));
  const [quickTime, setQuickTime] = useState(() => toLocalTimeInput(Date.now()));
  const [quickNote, setQuickNote] = useState('');

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<KickEntry | null>(null);
  const [editDateStr, setEditDateStr] = useState(() => toLocalDateInput(Date.now()));
  const [editTimeStr, setEditTimeStr] = useState(() => toLocalTimeInput(Date.now()));
  const [editIntensity, setEditIntensity] = useState<'' | KickIntensity>('');
  const [editNote, setEditNote] = useState('');

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<KickEntry | null>(null);

  // Statistics modal (defaults to 'all' period whenever opened)
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriodFilter>('all');
  const [statsFromDate, setStatsFromDate] = useState(() =>
    toLocalDateInput(Date.now() - 14 * 24 * 60 * 60 * 1000)
  );
  const [statsToDate, setStatsToDate] = useState(() => toLocalDateInput(Date.now()));

  useBackLayer(Boolean(editingEntry), () => setEditingEntry(null));
  useBackLayer(Boolean(pendingDelete), () => setPendingDelete(null));
  useBackLayer(isStatsOpen, () => setIsStatsOpen(false));

  const todayKey = toLocalDateInput(Date.now());
  const yesterdayKey = toLocalDateInput(Date.now() - 24 * 60 * 60 * 1000);

  const sortedDesc = useMemo(
    () => [...entries].sort((a, b) => b.measuredAt - a.measuredAt),
    [entries]
  );

  const sortedEntries = useMemo(
    () =>
      sortDirection === 'asc'
        ? [...entries].sort((a, b) => a.measuredAt - b.measuredAt)
        : sortedDesc,
    [entries, sortDirection, sortedDesc]
  );

  const filteredEntries = useMemo(() => {
    if (period === 'all') return sortedEntries;
    const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return sortedEntries.filter((e) => e.measuredAt >= cutoff);
  }, [sortedEntries, period]);

  const dailySummary = useMemo(() => {
    let todayCount = 0;
    let activeToday = 0;
    let moderateToday = 0;
    let singleToday = 0;
    let yesterdayCount = 0;
    let latestToday: KickEntry | null = null;

    for (const e of sortedDesc) {
      const dk = toLocalDateInput(e.measuredAt);
      if (dk === todayKey) {
        todayCount += 1;
        if (!latestToday) latestToday = e;
        if (e.intensity === 'active') activeToday += 1;
        else if (e.intensity === 'moderate') moderateToday += 1;
        else if (e.intensity === 'single') singleToday += 1;
      } else if (dk === yesterdayKey) {
        yesterdayCount += 1;
      }
    }

    const breakdownParts = [
      activeToday > 0 ? `акт: ${activeToday}` : null,
      moderateToday > 0 ? `ср: ${moderateToday}` : null,
      singleToday > 0 ? `раз: ${singleToday}` : null,
    ].filter(Boolean);

    return {
      todayCount,
      yesterdayCount,
      latestToday,
      breakdownText: breakdownParts.join(' · '),
    };
  }, [sortedDesc, todayKey, yesterdayKey]);

  const dayGroups = useMemo(() => {
    const groups: {
      dateKey: string;
      heading: string;
      items: KickEntry[];
    }[] = [];
    const byKey = new Map<
      string,
      {
        dateKey: string;
        heading: string;
        items: KickEntry[];
      }
    >();

    for (const e of filteredEntries) {
      const dk = toLocalDateInput(e.measuredAt);
      let g = byKey.get(dk);
      if (!g) {
        g = {
          dateKey: dk,
          heading: formatDayHeading(e.measuredAt, todayKey, yesterdayKey),
          items: [],
        };
        byKey.set(dk, g);
        groups.push(g);
      }
      g.items.push(e);
    }

    const dir = sortDirection === 'asc' ? 1 : -1;
    groups.sort((a, b) => a.dateKey.localeCompare(b.dateKey) * dir);
    for (const g of groups) {
      g.items.sort((a, b) => {
        const timeDiff = (getTimeOfDayMs(a.measuredAt) - getTimeOfDayMs(b.measuredAt)) * dir;
        if (timeDiff !== 0) return timeDiff;
        const tsDiff = (a.measuredAt - b.measuredAt) * dir;
        if (tsDiff !== 0) return tsDiff;
        return (a.createdAt - b.createdAt) * dir;
      });
    }

    return groups;
  }, [filteredEntries, sortDirection, todayKey, yesterdayKey]);

  const toggleDayCollapse = (dateKey: string) => {
    const next = { ...collapsedDays };
    if (next[dateKey]) {
      delete next[dateKey];
    } else {
      next[dateKey] = true;
    }
    void onChangeCollapsedDays(next);
  };

  const allCollapsed =
    dayGroups.length > 0 && dayGroups.every((g) => Boolean(collapsedDays[g.dateKey]));

  const handleToggleCollapseAll = () => {
    const target = !allCollapsed;
    const next = { ...collapsedDays };
    for (const g of dayGroups) {
      if (target) {
        next[g.dateKey] = true;
      } else {
        delete next[g.dateKey];
      }
    }
    void onChangeCollapsedDays(next);
  };

  const openStatsModal = () => {
    const oldestTs =
      entries.length > 0
        ? entries.reduce((min, e) => Math.min(min, e.measuredAt), entries[0].measuredAt)
        : Date.now() - 14 * 24 * 60 * 60 * 1000;
    setStatsPeriod('all');
    setStatsFromDate(toLocalDateInput(oldestTs));
    setStatsToDate(toLocalDateInput(Date.now()));
    setIsStatsOpen(true);
  };

  const statsEntriesAsc = useMemo(() => {
    const asc = [...entries].sort((a, b) => a.measuredAt - b.measuredAt);
    if (statsPeriod === 'all') return asc;
    if (statsPeriod === 'custom') {
      const fromMs = parseLocalDateTimeInputs(statsFromDate, '00:00');
      const toMs = parseLocalDateTimeInputs(statsToDate, '23:59') + 59_999;
      return asc.filter((e) => e.measuredAt >= fromMs && e.measuredAt <= toMs);
    }
    const days = statsPeriod === '7d' ? 7 : statsPeriod === '14d' ? 14 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return asc.filter((e) => e.measuredAt >= cutoff);
  }, [entries, statsPeriod, statsFromDate, statsToDate]);

  const kicksStats = useMemo(() => {
    if (statsEntriesAsc.length === 0) return null;

    let activeCount = 0;
    let moderateCount = 0;
    let singleCount = 0;
    let noneCount = 0;

    const dayMap = new Map<
      string,
      { dateKey: string; ts: number; count: number; active: number }
    >();
    const slotCounts: Record<TimeSlotId, { total: number; active: number }> = {
      morning: { total: 0, active: 0 },
      afternoon: { total: 0, active: 0 },
      evening: { total: 0, active: 0 },
      night: { total: 0, active: 0 },
    };

    const sameDayGapsMin: number[] = [];
    let prevSameDayEntry: KickEntry | null = null;
    let prevSameDayKey = '';

    for (const e of statsEntriesAsc) {
      if (e.intensity === 'active') activeCount += 1;
      else if (e.intensity === 'moderate') moderateCount += 1;
      else if (e.intensity === 'single') singleCount += 1;
      else noneCount += 1;

      const dk = toLocalDateInput(e.measuredAt);
      const existingDay = dayMap.get(dk);
      if (existingDay) {
        existingDay.count += 1;
        if (e.intensity === 'active') existingDay.active += 1;
      } else {
        dayMap.set(dk, {
          dateKey: dk,
          ts: e.measuredAt,
          count: 1,
          active: e.intensity === 'active' ? 1 : 0,
        });
      }

      if (prevSameDayEntry && prevSameDayKey === dk) {
        const diffMin = (e.measuredAt - prevSameDayEntry.measuredAt) / 60_000;
        if (diffMin >= 1) sameDayGapsMin.push(diffMin);
      }
      prevSameDayEntry = e;
      prevSameDayKey = dk;

      const slotId = getTimeSlotId(e.measuredAt);
      slotCounts[slotId].total += 1;
      if (e.intensity === 'active') slotCounts[slotId].active += 1;
    }

    const days = Array.from(dayMap.values());
    const totalCount = statsEntriesAsc.length;
    const activeDaysCount = days.length;
    const avgPerActiveDay = Math.round((totalCount / activeDaysCount) * 10) / 10;

    let peakDay = days[0];
    let quietDay = days[0];
    for (const d of days) {
      if (d.count > peakDay.count || (d.count === peakDay.count && d.ts > peakDay.ts)) {
        peakDay = d;
      }
      if (d.count < quietDay.count || (d.count === quietDay.count && d.ts > quietDay.ts)) {
        quietDay = d;
      }
    }

    const avgGapMin =
      sameDayGapsMin.length > 0
        ? sameDayGapsMin.reduce((s, v) => s + v, 0) / sameDayGapsMin.length
        : null;
    const minGapMin = sameDayGapsMin.length > 0 ? Math.min(...sameDayGapsMin) : null;
    const maxGapMin = sameDayGapsMin.length > 0 ? Math.max(...sameDayGapsMin) : null;

    const slotOrder: TimeSlotId[] = ['morning', 'afternoon', 'evening', 'night'];
    const slots = slotOrder
      .map((id) => ({
        id,
        total: slotCounts[id].total,
        active: slotCounts[id].active,
        pct: Math.round((slotCounts[id].total / totalCount) * 100),
      }))
      .filter((s) => s.total > 0);

    let peakSlotId: TimeSlotId | null = null;
    let peakSlotTotal = -1;
    for (const s of slots) {
      if (s.total > peakSlotTotal) {
        peakSlotTotal = s.total;
        peakSlotId = s.id;
      }
    }

    const chartDays = days.slice(-14);
    const maxChartCount = chartDays.reduce((m, d) => Math.max(m, d.count), 1);

    return {
      totalCount,
      activeDaysCount,
      avgPerActiveDay,
      peakDay,
      quietDay,
      avgGapMin,
      minGapMin,
      maxGapMin,
      activeCount,
      moderateCount,
      singleCount,
      noneCount,
      slots,
      peakSlotId: slots.length > 1 ? peakSlotId : null,
      chartDays,
      maxChartCount,
      firstTs: statsEntriesAsc[0].measuredAt,
      lastTs: statsEntriesAsc[statsEntriesAsc.length - 1].measuredAt,
    };
  }, [statsEntriesAsc]);

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const measuredAt = quickTimeTouched
      ? parseLocalDateTimeInputs(quickDate, quickTime)
      : Date.now();

    await onSaveEntry({
      measuredAt,
      intensity: quickIntensity || undefined,
      note: quickNote.trim() || undefined,
    });

    const now = Date.now();
    setQuickIntensity('');
    setQuickNote('');
    setQuickShowMeta(false);
    setQuickTimeTouched(false);
    setQuickDate(toLocalDateInput(now));
    setQuickTime(toLocalTimeInput(now));
  };

  const openEditModal = (entry: KickEntry) => {
    setEditingEntry(entry);
    setEditDateStr(toLocalDateInput(entry.measuredAt));
    setEditTimeStr(toLocalTimeInput(entry.measuredAt));
    setEditIntensity(entry.intensity || '');
    setEditNote(entry.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const measuredAt = parseLocalDateTimeInputs(editDateStr, editTimeStr);
    await onSaveEntry({
      id: editingEntry.id,
      createdAt: editingEntry.createdAt,
      measuredAt,
      intensity: editIntensity || undefined,
      note: editNote.trim() || undefined,
    });
    setEditingEntry(null);
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[34px] sm:min-h-[44px] sm:min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl shrink-0"
              aria-label="Назад"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="inline-flex items-center p-0.5 sm:p-1 bg-[#B8AEE3]/25 rounded-xl min-w-0">
            {(
              [
                { id: '7d', label: '7 дн' },
                { id: '14d', label: '14 дн' },
                { id: '30d', label: '30 дн' },
                { id: 'all', label: 'Всё' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`min-h-[32px] sm:min-h-[34px] px-1.5 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  period === tab.id
                    ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                    : 'text-[#5D6182] hover:text-[#232642]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              void onChangeSortDirection(sortDirection === 'desc' ? 'asc' : 'desc')
            }
            title={
              sortDirection === 'desc'
                ? 'Сейчас: новые вверху. Нажмите, чтобы переключить на «Новые внизу»'
                : 'Сейчас: новые внизу. Нажмите, чтобы переключить на «Новые вверху»'
            }
            aria-label="Изменить порядок сортировки"
            className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-2.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[11px] sm:text-xs font-semibold text-[#232642] hover:bg-[#FADCFE]/30 inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {sortDirection === 'desc' ? (
              <>
                <ArrowDownWideNarrow className="w-3.5 h-3.5 text-[#838BCC] shrink-0" />
                <span>Новые вверху</span>
              </>
            ) : (
              <>
                <ArrowUpNarrowWide className="w-3.5 h-3.5 text-[#838BCC] shrink-0" />
                <span>Новые внизу</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openStatsModal}
            aria-label="Статистика толчков"
            title="Статистика"
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] inline-flex items-center justify-center active:scale-[0.98] transition-all shrink-0"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Phantom Quick-Entry Row (tap intensity + Check to log episode start) */}
      <form
        onSubmit={handleQuickSave}
        className="rounded-2xl border border-dashed border-[#838BCC]/60 bg-[#FEFDF9] p-3 space-y-2.5 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!quickTimeTouched) {
                const now = Date.now();
                setQuickDate(toLocalDateInput(now));
                setQuickTime(toLocalTimeInput(now));
              }
              setQuickShowMeta((prev) => !prev);
            }}
            className="flex items-center justify-between gap-2 flex-1 min-w-0 h-[46px] px-3 rounded-xl bg-white border border-[#B8AEE3]/60 hover:border-[#838BCC] text-left transition-colors"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[#838BCC] shrink-0" />
              <span className="text-sm font-semibold text-[#232642] truncate">
                Начало эпизода
              </span>
            </span>
            <span className="text-xs font-semibold text-[#838BCC] tabular-nums shrink-0">
              {quickTimeTouched
                ? `${formatBpDate(
                    parseLocalDateTimeInputs(quickDate, quickTime),
                    'ru',
                    false
                  )}, ${quickTime}`
                : 'Сейчас'}
            </span>
          </button>

          <button
            type="submit"
            aria-label="Зафиксировать начало эпизода"
            className="min-h-[46px] min-w-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center transition-all active:scale-95 shrink-0"
          >
            <Check className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* 3-option intensity toggle strip (same style as Left/Right arm) */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Характер шевелений"
        >
          {KICK_INTENSITY_OPTIONS.map((opt) => {
            const selected = quickIntensity === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  setQuickIntensity((prev) => (prev === opt.id ? '' : opt.id))
                }
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'bg-[#FADCFE]/35 border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/60'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {quickShowMeta && (
          <div className="pt-1 space-y-2 border-t border-[#B8AEE3]/30">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={quickDate}
                onChange={(e) => {
                  setQuickDate(e.target.value);
                  setQuickTimeTouched(true);
                }}
                aria-label="Дата эпизода"
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
              />
              <input
                type="time"
                value={quickTime}
                onChange={(e) => {
                  setQuickTime(e.target.value);
                  setQuickTimeTouched(true);
                }}
                aria-label="Время эпизода"
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
              />
            </div>
            <input
              type="text"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Заметка (необязательно)"
              className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] placeholder:text-[#5D6182]/55 focus:outline-none focus:border-[#838BCC]"
            />
          </div>
        )}
      </form>

      {/* Daily Totals Strip */}
      <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] grid grid-cols-2 divide-x divide-[#B8AEE3]/30 overflow-hidden">
        <div className="p-3.5">
          <div className="text-[11px] font-semibold text-[#5D6182]">Сегодня эпизодов</div>
          <div className="mt-0.5 text-xl font-bold text-[#232642] tabular-nums">
            {dailySummary.todayCount}
          </div>
          <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
            {dailySummary.breakdownText || 'Пока нет записей'}
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[11px] font-semibold text-[#5D6182]">
            {dailySummary.latestToday ? 'Последний сегодня' : 'Вчера'}
          </div>
          <div className="mt-0.5 text-xl font-bold text-[#838BCC] tabular-nums">
            {dailySummary.latestToday
              ? formatBpTime(dailySummary.latestToday.measuredAt)
              : dailySummary.yesterdayCount}
          </div>
          <div className="text-[11px] text-[#5D6182] truncate tabular-nums">
            {dailySummary.latestToday
              ? getKickIntensityLabel(dailySummary.latestToday.intensity) ||
                `Вчера: ${dailySummary.yesterdayCount}`
              : `Всего записей: ${entries.length}`}
          </div>
        </div>
      </div>

      {/* Empty or Day-Grouped List */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-10 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FADCFE]/65 flex items-center justify-center text-[#838BCC]">
            <Footprints className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              Записей шевелений пока нет
            </p>
            <p className="text-xs text-[#5D6182] max-w-xs mx-auto leading-relaxed">
              При начале шевелений выберите тип при желании и нажмите галочку — время и итог за день сохранятся автоматически
            </p>
          </div>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-10 text-center space-y-2.5">
          <p className="text-sm font-semibold text-[#232642]">
            За выбранный период записей нет
          </p>
          <button
            type="button"
            onClick={() => setPeriod('all')}
            className="min-h-[40px] px-4 rounded-xl border border-[#B8AEE3]/55 bg-white text-xs font-semibold text-[#232642]"
          >
            Показать всё
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayGroups.length > 1 && (
            <div className="flex items-center justify-between gap-2 px-1 text-xs text-[#5D6182]">
              <span className="tabular-nums">
                Дней: {dayGroups.length} · эпизодов: {filteredEntries.length}
              </span>
              <button
                type="button"
                onClick={handleToggleCollapseAll}
                className="text-xs font-semibold text-[#838BCC] hover:underline whitespace-nowrap shrink-0"
              >
                {allCollapsed ? 'Развернуть все' : 'Свернуть все'}
              </button>
            </div>
          )}

          {dayGroups.map((group) => {
            const isCollapsed = Boolean(collapsedDays[group.dateKey]);
            return (
              <section
                key={group.dateKey}
                className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleDayCollapse(group.dateKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleDayCollapse(group.dateKey);
                    }
                  }}
                  className={`px-3 py-2 bg-[#FADCFE]/38 flex items-center justify-between gap-2 cursor-pointer select-none ${
                    !isCollapsed ? 'border-b border-[#B8AEE3]/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#838BCC] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#838BCC] shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#232642] truncate">
                      {group.heading}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[#232642] tabular-nums shrink-0">
                    Всего: {group.items.length}
                  </span>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-[#B8AEE3]/25">
                    {group.items.map((entry) => {
                      const intensityLabel = getKickIntensityLabel(entry.intensity);
                      return (
                        <div
                          key={entry.id}
                          onClick={() => openEditModal(entry)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openEditModal(entry);
                            }
                          }}
                          className="px-3.5 py-2.5 flex items-center gap-3 hover:bg-[#FADCFE]/18 active:bg-[#FADCFE]/28 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5">
                              <span className="text-base font-bold text-[#232642] tabular-nums">
                                {formatBpTime(entry.measuredAt)}
                              </span>
                              {intensityLabel ? (
                                <span
                                  className={`text-xs font-semibold ${getKickIntensityTextClass(
                                    entry.intensity
                                  )}`}
                                >
                                  {intensityLabel}
                                </span>
                              ) : (
                                <span className="text-xs text-[#5D6182]">Эпизод</span>
                              )}
                            </div>
                            {entry.note?.trim() && (
                              <p className="text-xs text-[#232642]/80 line-clamp-2 break-words">
                                {entry.note}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDelete(entry);
                            }}
                            aria-label={`Удалить эпизод ${formatBpTime(entry.measuredAt)}`}
                            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Edit Kick Episode Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs"
          onClick={() => setEditingEntry(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Изменить эпизод
              </h3>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="kicks-edit-form"
              onSubmit={handleSaveEdit}
              className="flex-1 overflow-y-auto p-4 space-y-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Начало эпизода
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const now = Date.now();
                      setEditDateStr(toLocalDateInput(now));
                      setEditTimeStr(toLocalTimeInput(now));
                    }}
                    className="text-xs font-semibold text-[#838BCC] hover:underline"
                  >
                    Сейчас
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={editDateStr}
                    onChange={(e) => setEditDateStr(e.target.value)}
                    required
                    aria-label="Дата"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="time"
                    value={editTimeStr}
                    onChange={(e) => setEditTimeStr(e.target.value)}
                    required
                    aria-label="Время"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#5D6182]">
                  Характер шевелений
                </span>
                <div className="flex flex-wrap gap-2">
                  {KICK_INTENSITY_OPTIONS.map((opt) => {
                    const selected = editIntensity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setEditIntensity((prev) => (prev === opt.id ? '' : opt.id))
                        }
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border border-[#B8AEE3]/50 text-[#232642] hover:bg-[#FADCFE]/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="kicks-edit-note"
                  className="block text-xs font-semibold text-[#5D6182]"
                >
                  Заметка
                </label>
                <textarea
                  id="kicks-edit-note"
                  rows={2}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Комментарий..."
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/60 focus:outline-none focus:border-[#838BCC] resize-none"
                />
              </div>
            </form>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = editingEntry;
                  setEditingEntry(null);
                  setPendingDelete(target);
                }}
                className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 bg-red-50 text-red-600 flex items-center justify-center shrink-0"
                aria-label="Удалить эпизод"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="flex-1 min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                form="kicks-edit-form"
                className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
              >
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm font-semibold text-[#232642] tabular-nums">
                {getKickIntensityLabel(pendingDelete.intensity) || 'Эпизод шевелений'}
              </p>
              <p className="text-xs text-[#5D6182]">
                {formatBpDateTime(pendingDelete.measuredAt, 'ru', true)} (попадёт в корзину)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  await onDeleteEntry(id);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kicks Statistics Modal */}
      {isStatsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsStatsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 text-[#838BCC] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#232642] truncate">
                    Статистика шевелений
                  </h3>
                  <p className="text-[11px] text-[#5D6182] tabular-nums">
                    {kicksStats
                      ? `${formatBpDate(kicksStats.firstTs, 'ru', false)} — ${formatBpDate(
                          kicksStats.lastTs,
                          'ru',
                          false
                        )} · ${kicksStats.totalCount} эп.`
                      : 'Нет данных за период'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStatsOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Period Picker (default: all) */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Весь период' },
                      { id: '7d', label: '7 дней' },
                      { id: '14d', label: '14 дней' },
                      { id: '30d', label: '30 дней' },
                      { id: 'custom', label: 'Свой период' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatsPeriod(opt.id)}
                      className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold transition-colors ${
                        statsPeriod === opt.id
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/50 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {statsPeriod === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#5D6182]">С</span>
                      <input
                        type="date"
                        value={statsFromDate}
                        onChange={(e) => setStatsFromDate(e.target.value)}
                        aria-label="Дата начала периода"
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#5D6182]">По</span>
                      <input
                        type="date"
                        value={statsToDate}
                        onChange={(e) => setStatsToDate(e.target.value)}
                        aria-label="Дата окончания периода"
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {!kicksStats ? (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-white px-4 py-8 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-[#232642]">
                    За выбранный период записей нет
                  </p>
                  <p className="text-xs text-[#5D6182]">
                    Выберите другой диапазон дат или переключитесь на «Весь период».
                  </p>
                </div>
              ) : (
                <>
                  {/* Key Summary Cards */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-[#B8AEE3]/45 bg-white p-3 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[#5D6182]">
                        Всего эпизодов
                      </div>
                      <div className="text-xl font-bold text-[#232642] tabular-nums">
                        {kicksStats.totalCount}
                      </div>
                      <div className="text-[11px] text-[#5D6182] tabular-nums">
                        Дней с записями: {kicksStats.activeDaysCount}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#B8AEE3]/45 bg-white p-3 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[#5D6182]">
                        В среднем за день
                      </div>
                      <div className="text-xl font-bold text-[#838BCC] tabular-nums">
                        {kicksStats.avgPerActiveDay.toLocaleString('ru-RU')}
                      </div>
                      <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
                        {kicksStats.activeDaysCount > 1
                          ? `мин. ${kicksStats.quietDay.count} · макс. ${kicksStats.peakDay.count}`
                          : 'Эпизодов за день'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#B8AEE3]/45 bg-white p-3 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[#5D6182]">
                        Интервал днём
                      </div>
                      <div className="text-lg font-bold text-[#232642] tabular-nums">
                        {kicksStats.avgGapMin !== null
                          ? formatDurationMinutes(kicksStats.avgGapMin)
                          : '—'}
                      </div>
                      <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
                        {kicksStats.minGapMin !== null && kicksStats.maxGapMin !== null
                          ? kicksStats.minGapMin === kicksStats.maxGapMin
                            ? 'Один интервал'
                            : `${formatDurationMinutes(kicksStats.minGapMin)} – ${formatDurationMinutes(
                                kicksStats.maxGapMin
                              )}`
                          : 'Нужно ≥2 за день'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FADCFE]/30 p-3 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[#5D6182]">
                        Самый активный день
                      </div>
                      <div className="text-lg font-bold text-[#838BCC] tabular-nums">
                        {kicksStats.peakDay.count} эп.
                      </div>
                      <div className="text-[11px] text-[#5D6182] truncate">
                        {formatBpDate(kicksStats.peakDay.ts, 'ru', false)}
                        {kicksStats.peakDay.active > 0
                          ? ` · акт: ${kicksStats.peakDay.active}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  {/* Breakdown by Kick Intensity */}
                  <div className="rounded-2xl border border-[#B8AEE3]/45 bg-white p-3.5 space-y-2.5">
                    <div className="text-xs font-semibold text-[#5D6182]">
                      Характер шевелений
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-[#B8AEE3]/25 overflow-hidden flex">
                      {kicksStats.activeCount > 0 && (
                        <div
                          className="h-full bg-[#838BCC]"
                          style={{
                            width: `${(kicksStats.activeCount / kicksStats.totalCount) * 100}%`,
                          }}
                        />
                      )}
                      {kicksStats.moderateCount > 0 && (
                        <div
                          className="h-full bg-[#4E88B8]"
                          style={{
                            width: `${(kicksStats.moderateCount / kicksStats.totalCount) * 100}%`,
                          }}
                        />
                      )}
                      {kicksStats.singleCount > 0 && (
                        <div
                          className="h-full bg-[#B8AEE3]"
                          style={{
                            width: `${(kicksStats.singleCount / kicksStats.totalCount) * 100}%`,
                          }}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        {
                          label: 'Активные',
                          count: kicksStats.activeCount,
                          dot: 'bg-[#838BCC]',
                        },
                        {
                          label: 'Средние',
                          count: kicksStats.moderateCount,
                          dot: 'bg-[#4E88B8]',
                        },
                        {
                          label: 'Разовые',
                          count: kicksStats.singleCount,
                          dot: 'bg-[#B8AEE3]',
                        },
                        ...(kicksStats.noneCount > 0
                          ? [
                              {
                                label: 'Без отметки',
                                count: kicksStats.noneCount,
                                dot: 'bg-[#5D6182]/40',
                              },
                            ]
                          : []),
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/30"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[#232642] font-medium truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${row.dot}`} />
                            <span className="truncate">{row.label}</span>
                          </span>
                          <span className="font-bold text-[#232642] tabular-nums shrink-0">
                            {row.count}{' '}
                            <span className="text-[11px] font-normal text-[#5D6182]">
                              ({Math.round((row.count / kicksStats.totalCount) * 100)}%)
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Time of Day Breakdown */}
                  {kicksStats.slots.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#5D6182]">
                        По времени суток
                      </h4>
                      <div className="grid grid-cols-2 gap-2.5">
                        {kicksStats.slots.map((slot) => {
                          const isPeak = kicksStats.peakSlotId === slot.id;
                          return (
                            <div
                              key={slot.id}
                              className={`rounded-2xl border p-3 ${
                                isPeak
                                  ? 'bg-[#FADCFE]/50 border-[#838BCC]/55'
                                  : 'bg-white border-[#B8AEE3]/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#5D6182]">
                                <span>
                                  {getTimeSlotLabel(slot.id, 'ru')} ·{' '}
                                  {getTimeSlotHours(slot.id)}
                                </span>
                                {isPeak && (
                                  <span className="text-[10px] text-[#838BCC] font-bold">
                                    Пик
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-baseline gap-1.5">
                                <span className="text-base font-bold text-[#232642] tabular-nums">
                                  {slot.total} эп.
                                </span>
                                <span className="text-[11px] text-[#5D6182] tabular-nums">
                                  ({slot.pct}%)
                                </span>
                              </div>
                              {slot.active > 0 && (
                                <div className="text-[11px] text-[#838BCC] tabular-nums">
                                  активных: {slot.active}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Daily Bars (if >= 2 days) */}
                  {kicksStats.chartDays.length >= 2 && (
                    <div className="rounded-2xl border border-[#B8AEE3]/45 bg-white p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#5D6182]">
                          По дням
                          {kicksStats.activeDaysCount > 14 ? ' (последние 14)' : ''}
                        </span>
                        <span className="text-[11px] text-[#5D6182] tabular-nums">
                          макс. {kicksStats.maxChartCount} эп.
                        </span>
                      </div>

                      <div className="flex items-end gap-1.5 h-28 pt-3">
                        {kicksStats.chartDays.map((d) => {
                          const heightPct = Math.max(
                            10,
                            Math.round((d.count / kicksStats.maxChartCount) * 100)
                          );
                          const isPeak = d.dateKey === kicksStats.peakDay.dateKey;
                          const shortDay = d.dateKey.slice(8, 10);
                          return (
                            <div
                              key={d.dateKey}
                              className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1"
                              title={`${formatBpDate(d.ts, 'ru', false)}: ${d.count} эп.`}
                            >
                              <span className="text-[10px] font-bold text-[#232642] tabular-nums leading-none">
                                {d.count}
                              </span>
                              <div className="w-full flex-1 flex items-end justify-center">
                                <div
                                  className={`w-full max-w-[22px] rounded-t-md transition-all ${
                                    isPeak ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/75'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-[#5D6182] tabular-nums leading-none">
                                {shortDay}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9]">
              <button
                type="button"
                onClick={() => setIsStatsOpen(false)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
