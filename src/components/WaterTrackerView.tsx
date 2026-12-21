import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Droplets,
  Trash2,
  X,
} from 'lucide-react';
import { WaterEntry } from '../types';
import { useBackLayer } from '../utils/backNavigation';
import {
  formatBpDate,
  formatBpDateTime,
  formatBpTime,
  parseLocalDateTimeInputs,
  toLocalDateInput,
  toLocalTimeInput,
} from '../utils/pressureAnalytics';

interface WaterTrackerViewProps {
  entries: WaterEntry[];
  collapsedDays: Record<string, boolean>;
  onChangeCollapsedDays: (next: Record<string, boolean>) => Promise<void>;
  onBack?: () => void;
  onSaveEntry: (
    entry: Omit<WaterEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

type PeriodFilter = '7d' | '14d' | '30d' | 'all';

const DEFAULT_WATER_ML = '500';
const QUICK_PRESETS_ML = [200, 250, 350, 500] as const;

export function formatWaterMl(ml: number): string {
  return `${ml.toLocaleString('ru-RU')} мл`;
}

function formatWaterLiters(ml: number): string {
  const liters = Math.round((ml / 1000) * 100) / 100;
  return `${liters.toLocaleString('ru-RU')} л`;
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

export const WaterTrackerView: React.FC<WaterTrackerViewProps> = ({
  entries,
  collapsedDays,
  onChangeCollapsedDays,
  onBack,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('all');

  // Phantom quick-entry row state (pre-filled with 500 ml by default)
  const [quickAmount, setQuickAmount] = useState(DEFAULT_WATER_ML);
  const [quickShowMeta, setQuickShowMeta] = useState(false);
  const [quickTimeTouched, setQuickTimeTouched] = useState(false);
  const [quickDate, setQuickDate] = useState(() => toLocalDateInput(Date.now()));
  const [quickTime, setQuickTime] = useState(() => toLocalTimeInput(Date.now()));
  const [quickNote, setQuickNote] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const quickAmountRef = useRef<HTMLInputElement>(null);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<WaterEntry | null>(null);
  const [editDateStr, setEditDateStr] = useState(() => toLocalDateInput(Date.now()));
  const [editTimeStr, setEditTimeStr] = useState(() => toLocalTimeInput(Date.now()));
  const [editAmountStr, setEditAmountStr] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<WaterEntry | null>(null);

  useBackLayer(Boolean(editingEntry), () => setEditingEntry(null));
  useBackLayer(Boolean(pendingDelete), () => setPendingDelete(null));

  const todayKey = toLocalDateInput(Date.now());
  const yesterdayKey = toLocalDateInput(Date.now() - 24 * 60 * 60 * 1000);

  const sortedDesc = useMemo(
    () => [...entries].sort((a, b) => b.measuredAt - a.measuredAt),
    [entries]
  );

  const filteredDesc = useMemo(() => {
    if (period === 'all') return sortedDesc;
    const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return sortedDesc.filter((e) => e.measuredAt >= cutoff);
  }, [sortedDesc, period]);

  const dailySummary = useMemo(() => {
    let todayTotal = 0;
    let todayCount = 0;
    let yesterdayTotal = 0;
    let yesterdayCount = 0;
    const dayTotals = new Map<string, number>();

    for (const e of entries) {
      const dk = toLocalDateInput(e.measuredAt);
      dayTotals.set(dk, (dayTotals.get(dk) ?? 0) + e.amountMl);
      if (dk === todayKey) {
        todayTotal += e.amountMl;
        todayCount += 1;
      } else if (dk === yesterdayKey) {
        yesterdayTotal += e.amountMl;
        yesterdayCount += 1;
      }
    }

    const totalAll = Array.from(dayTotals.values()).reduce((s, v) => s + v, 0);
    const avgPerDay = dayTotals.size > 0 ? Math.round(totalAll / dayTotals.size) : 0;

    return {
      todayTotal,
      todayCount,
      yesterdayTotal,
      yesterdayCount,
      avgPerDay,
    };
  }, [entries, todayKey, yesterdayKey]);

  const dayGroups = useMemo(() => {
    const groups: {
      dateKey: string;
      heading: string;
      totalMl: number;
      items: WaterEntry[];
    }[] = [];
    const byKey = new Map<
      string,
      {
        dateKey: string;
        heading: string;
        totalMl: number;
        items: WaterEntry[];
      }
    >();

    for (const e of filteredDesc) {
      const dk = toLocalDateInput(e.measuredAt);
      let g = byKey.get(dk);
      if (!g) {
        g = {
          dateKey: dk,
          heading: formatDayHeading(e.measuredAt, todayKey, yesterdayKey),
          totalMl: 0,
          items: [],
        };
        byKey.set(dk, g);
        groups.push(g);
      }
      g.totalMl += e.amountMl;
      g.items.push(e);
    }

    groups.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    for (const g of groups) {
      g.items.sort((a, b) => {
        const timeDiff = getTimeOfDayMs(b.measuredAt) - getTimeOfDayMs(a.measuredAt);
        if (timeDiff !== 0) return timeDiff;
        const tsDiff = b.measuredAt - a.measuredAt;
        if (tsDiff !== 0) return tsDiff;
        return b.createdAt - a.createdAt;
      });
    }

    return groups;
  }, [filteredDesc, todayKey, yesterdayKey]);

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

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ml = Math.round(Number(quickAmount));
    if (!quickAmount.trim() || !Number.isFinite(ml) || ml < 10 || ml > 5000) {
      setQuickError('Укажите объём от 10 до 5000 мл');
      quickAmountRef.current?.focus();
      return;
    }

    const measuredAt = quickTimeTouched
      ? parseLocalDateTimeInputs(quickDate, quickTime)
      : Date.now();

    await onSaveEntry({
      measuredAt,
      amountMl: ml,
      note: quickNote.trim() || undefined,
    });

    const now = Date.now();
    setQuickAmount(DEFAULT_WATER_ML);
    setQuickNote('');
    setQuickError(null);
    setQuickShowMeta(false);
    setQuickTimeTouched(false);
    setQuickDate(toLocalDateInput(now));
    setQuickTime(toLocalTimeInput(now));
  };

  const openEditModal = (entry: WaterEntry) => {
    setEditingEntry(entry);
    setEditDateStr(toLocalDateInput(entry.measuredAt));
    setEditTimeStr(toLocalTimeInput(entry.measuredAt));
    setEditAmountStr(String(entry.amountMl));
    setEditNote(entry.note || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const ml = Math.round(Number(editAmountStr));
    if (!editAmountStr.trim() || !Number.isFinite(ml) || ml < 10 || ml > 5000) {
      setEditError('Укажите объём от 10 до 5000 мл');
      return;
    }
    const measuredAt = parseLocalDateTimeInputs(editDateStr, editTimeStr);
    await onSaveEntry({
      id: editingEntry.id,
      createdAt: editingEntry.createdAt,
      measuredAt,
      amountMl: ml,
      note: editNote.trim() || undefined,
    });
    setEditingEntry(null);
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl shrink-0"
              aria-label="Назад"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="inline-flex items-center p-1 bg-[#B8AEE3]/25 rounded-xl">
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
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
      </div>

      {/* Phantom Quick-Entry Row (pre-filled with 500 ml by default) */}
      <form
        onSubmit={handleQuickSave}
        className="rounded-2xl border border-dashed border-[#838BCC]/60 bg-[#FEFDF9] p-3 space-y-2.5 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <div className="flex items-center flex-1 min-w-0 h-[46px] px-3 rounded-xl bg-white border border-[#B8AEE3]/60 focus-within:border-[#838BCC]">
            <Droplets className="w-4 h-4 text-[#4E88B8] mr-2 shrink-0" />
            <input
              ref={quickAmountRef}
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              value={quickAmount}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setQuickError(null);
                setQuickAmount(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              placeholder="500"
              aria-label="Количество воды в миллилитрах"
              className="w-full min-w-0 bg-transparent text-lg font-bold text-[#232642] tabular-nums placeholder:text-[#5D6182]/40 focus:outline-none"
            />
            <span className="text-sm font-semibold text-[#5D6182] pl-1.5 select-none shrink-0">
              мл
            </span>
          </div>

          <button
            type="submit"
            aria-label="Сохранить воду"
            className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
              quickAmount.trim()
                ? 'bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9]'
                : 'bg-[#B8AEE3]/25 text-[#5D6182]'
            }`}
          >
            <Check className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Bottom bar: quick preset amounts + date/time/note toggle */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 flex-wrap" role="group" aria-label="Быстрый объём">
            {QUICK_PRESETS_ML.map((ml) => {
              const selected = quickAmount === String(ml);
              return (
                <button
                  key={ml}
                  type="button"
                  onClick={() => {
                    setQuickError(null);
                    setQuickAmount(String(ml));
                  }}
                  className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                    selected
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-[#C7F3F6]/45 border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#C7F3F6]/75'
                  }`}
                >
                  {ml}
                </button>
              );
            })}
          </div>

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
            className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              quickShowMeta || quickTimeTouched || quickNote.trim()
                ? 'bg-[#C7F3F6]/65 text-[#232642]'
                : 'text-[#5D6182] hover:bg-[#B8AEE3]/20'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-[#838BCC]" />
            <span className="tabular-nums">
              {quickTimeTouched
                ? `${formatBpDate(
                    parseLocalDateTimeInputs(quickDate, quickTime),
                    'ru',
                    false
                  )}, ${quickTime}`
                : 'Сейчас'}
            </span>
          </button>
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
                aria-label="Дата"
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
              />
              <input
                type="time"
                value={quickTime}
                onChange={(e) => {
                  setQuickTime(e.target.value);
                  setQuickTimeTouched(true);
                }}
                aria-label="Время"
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

        {quickError && (
          <p className="text-xs font-semibold text-red-600">{quickError}</p>
        )}
      </form>

      {/* Daily Totals Strip */}
      <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] grid grid-cols-2 divide-x divide-[#B8AEE3]/30 overflow-hidden">
        <div className="p-3.5">
          <div className="text-[11px] font-semibold text-[#5D6182]">Сегодня выпито</div>
          <div className="mt-0.5 text-xl font-bold text-[#232642] tabular-nums">
            {formatWaterMl(dailySummary.todayTotal)}
          </div>
          <div className="text-[11px] text-[#5D6182] tabular-nums">
            {dailySummary.todayTotal >= 1000
              ? `${formatWaterLiters(dailySummary.todayTotal)} · ${dailySummary.todayCount} раз.`
              : dailySummary.todayCount > 0
                ? `Записей: ${dailySummary.todayCount}`
                : 'Записей пока нет'}
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[11px] font-semibold text-[#5D6182]">Вчера</div>
          <div className="mt-0.5 text-xl font-bold text-[#4E88B8] tabular-nums">
            {formatWaterMl(dailySummary.yesterdayTotal)}
          </div>
          <div className="text-[11px] text-[#5D6182] tabular-nums">
            {dailySummary.avgPerDay > 0
              ? `Среднее: ${formatWaterMl(dailySummary.avgPerDay)}/дн`
              : 'Записей нет'}
          </div>
        </div>
      </div>

      {/* Empty or Grouped List */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-10 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#C7F3F6]/70 flex items-center justify-center text-[#838BCC]">
            <Droplets className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              Записей воды пока нет
            </p>
            <p className="text-xs text-[#5D6182] max-w-xs mx-auto leading-relaxed">
              По умолчанию в строке выше уже указано 500 мл — нажмите галочку или введите другой объём, чтобы посчитать итог за день
            </p>
          </div>
        </div>
      ) : filteredDesc.length === 0 ? (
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
                Дней: {dayGroups.length} · записей: {filteredDesc.length}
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
                  className={`px-3 py-2 bg-[#C7F3F6]/38 flex items-center justify-between gap-2 cursor-pointer select-none ${
                    !isCollapsed ? 'border-b border-[#B8AEE3]/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#4E88B8] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#4E88B8] shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#232642] truncate">
                      {group.heading}
                    </span>
                    <span className="text-[11px] text-[#5D6182] tabular-nums shrink-0">
                      ({group.items.length})
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[#232642] tabular-nums shrink-0">
                    Итого: {formatWaterMl(group.totalMl)}
                    {group.totalMl >= 1000 ? ` (${formatWaterLiters(group.totalMl)})` : ''}
                  </span>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-[#B8AEE3]/25">
                    {group.items.map((entry) => (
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
                        className="px-3.5 py-2.5 flex items-center gap-3 hover:bg-[#C7F3F6]/18 active:bg-[#C7F3F6]/30 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-baseline gap-2.5">
                            <span className="text-base font-bold text-[#232642] tabular-nums">
                              {formatWaterMl(entry.amountMl)}
                            </span>
                            <span className="text-xs text-[#5D6182] tabular-nums">
                              {formatBpTime(entry.measuredAt)}
                            </span>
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
                          aria-label={`Удалить запись ${entry.amountMl} мл`}
                          className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Edit Water Entry Modal */}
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
                Изменить запись воды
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
              id="water-edit-form"
              onSubmit={handleSaveEdit}
              className="flex-1 overflow-y-auto p-4 space-y-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Дата и время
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
                <label
                  htmlFor="water-edit-amount"
                  className="block text-xs font-semibold text-[#5D6182]"
                >
                  Объём (мл)
                </label>
                <div className="flex items-center h-[46px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 focus-within:border-[#838BCC]">
                  <input
                    id="water-edit-amount"
                    type="text"
                    inputMode="numeric"
                    value={editAmountStr}
                    onChange={(e) => {
                      setEditError(null);
                      setEditAmountStr(e.target.value.replace(/\D/g, '').slice(0, 4));
                    }}
                    required
                    className="w-full min-w-0 bg-transparent text-base font-bold text-[#232642] tabular-nums focus:outline-none"
                  />
                  <span className="text-sm font-semibold text-[#5D6182] pl-2">мл</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="water-edit-note"
                  className="block text-xs font-semibold text-[#5D6182]"
                >
                  Заметка
                </label>
                <textarea
                  id="water-edit-note"
                  rows={2}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Вода, чай, после прогулки..."
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/60 focus:outline-none focus:border-[#838BCC] resize-none"
                />
              </div>

              {editError && (
                <p className="text-xs font-semibold text-red-600">{editError}</p>
              )}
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
                aria-label="Удалить запись"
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
                form="water-edit-form"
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
                {formatWaterMl(pendingDelete.amountMl)}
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
    </div>
  );
};
