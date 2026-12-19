import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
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
  parseLocalDateTimeInputs,
  toLocalDateInput,
  toLocalTimeInput,
} from '../utils/pressureAnalytics';

interface KicksTrackerViewProps {
  entries: KickEntry[];
  onBack: () => void;
  onSaveEntry: (
    entry: Omit<KickEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

type PeriodFilter = '7d' | '14d' | '30d' | 'all';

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

    for (const e of filteredDesc) {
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

    return groups;
  }, [filteredDesc, todayKey, yesterdayKey]);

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
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl shrink-0"
            aria-label="Назад"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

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
          {dayGroups.map((group) => (
            <div
              key={group.dateKey}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] overflow-hidden"
            >
              <div className="px-3.5 py-2 bg-[#FADCFE]/38 border-b border-[#B8AEE3]/30 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#232642]">
                  {group.heading}
                </span>
                <span className="text-xs font-bold text-[#232642] tabular-nums">
                  Всего: {group.items.length}
                </span>
              </div>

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
            </div>
          ))}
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
    </div>
  );
};
