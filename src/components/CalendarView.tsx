import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarEvent,
  CalendarEventColor,
  CalendarRecurrence,
  TodoItem,
} from '../types';
import { useBackLayer } from '../utils/backNavigation';
import {
  addDaysToIso,
  CALENDAR_COLORS,
  CALENDAR_RECURRENCE_OPTIONS,
  doesEventOccurOnDate,
  formatCalendarMonthYear,
  formatIsoFromParts,
  formatSelectedDayHeading,
  getCalendarColorMeta,
  getCalendarRecurrenceShortLabel,
  getDotsForDate,
  getUpcomingCalendarAgenda,
  parseIsoDateParts,
} from '../utils/calendarEvents';
import { formatShortDateLabel, getLocalTodayIso } from '../utils/todoRecurrence';

interface CalendarViewProps {
  events: CalendarEvent[];
  todos: TodoItem[];
  onBack?: () => void;
  onSaveEvent: (
    event: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onToggleTodo?: (id: string) => Promise<void>;
}

const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  todos,
  onBack,
  onSaveEvent,
  onDeleteEvent,
  onToggleTodo,
}) => {
  const todayIso = getLocalTodayIso();
  const initialParts = parseIsoDateParts(todayIso) || {
    year: new Date().getFullYear(),
    monthIndex: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.monthIndex);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit Event Modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso);
  const [endDate, setEndDate] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [time, setTime] = useState('10:00');
  const [recurrence, setRecurrence] = useState<CalendarRecurrence>('none');
  const [color, setColor] = useState<CalendarEventColor>('iris');
  const [note, setNote] = useState('');
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useBackLayer(isSearchOpen, () => {
    setIsSearchOpen(false);
    setSearchQuery('');
  });
  useBackLayer(isEditorOpen, () => setIsEditorOpen(false));
  useBackLayer(Boolean(pendingDelete), () => setPendingDelete(null));

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalNeeded = startOffset + daysInMonth;
    const cellCount = Math.ceil(totalNeeded / 7) * 7;

    const cells: {
      iso: string;
      day: number;
      inCurrentMonth: boolean;
      isWeekend: boolean;
    }[] = [];

    for (let i = 0; i < cellCount; i += 1) {
      const dayNum = i - startOffset + 1;
      const cellDate = new Date(viewYear, viewMonth, dayNum);
      const iso = formatIsoFromParts(
        cellDate.getFullYear(),
        cellDate.getMonth(),
        cellDate.getDate()
      );
      const col = i % 7;
      cells.push({
        iso,
        day: cellDate.getDate(),
        inCurrentMonth:
          cellDate.getMonth() === viewMonth && cellDate.getFullYear() === viewYear,
        isWeekend: col >= 5,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const dotsByIso = useMemo(() => {
    const map = new Map<string, { colorHex: string }[]>();
    for (const cell of monthCells) {
      map.set(cell.iso, getDotsForDate(events, todos, cell.iso));
    }
    return map;
  }, [monthCells, events, todos]);

  const selectedDayEvents = useMemo(() => {
    return events
      .filter((ev) => doesEventOccurOnDate(ev, selectedDate))
      .sort((a, b) => {
        const aTimed = !a.allDay && Boolean(a.time);
        const bTimed = !b.allDay && Boolean(b.time);
        if (aTimed && bTimed) return (a.time || '').localeCompare(b.time || '');
        if (aTimed) return -1;
        if (bTimed) return 1;
        return a.title.localeCompare(b.title, 'ru');
      });
  }, [events, selectedDate]);

  const selectedDayTodos = useMemo(() => {
    return todos
      .filter((t) => !t.archived && t.deadline?.trim() === selectedDate)
      .sort((a, b) => Number(a.done) - Number(b.done));
  }, [todos, selectedDate]);

  const upcomingItems = useMemo(() => {
    return getUpcomingCalendarAgenda(events, todos, todayIso, 14).slice(0, 8);
  }, [events, todos, todayIso]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { events: [] as CalendarEvent[], todos: [] as TodoItem[] };
    const matchedEvents = events
      .filter(
        (ev) =>
          ev.title.toLowerCase().includes(q) ||
          (ev.note?.toLowerCase().includes(q) ?? false)
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    const matchedTodos = todos
      .filter(
        (t) =>
          !t.archived &&
          Boolean(t.deadline?.trim()) &&
          (t.text.toLowerCase().includes(q) ||
            (t.comment?.toLowerCase().includes(q) ?? false))
      )
      .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
    return { events: matchedEvents, todos: matchedTodos };
  }, [searchQuery, events, todos]);

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToDate = (iso: string) => {
    const parts = parseIsoDateParts(iso);
    if (!parts) return;
    setViewYear(parts.year);
    setViewMonth(parts.monthIndex);
    setSelectedDate(iso);
  };

  const openCreateModal = (initialDate = selectedDate) => {
    setEditingEvent(null);
    setTitle('');
    setDate(initialDate);
    setEndDate('');
    setAllDay(true);
    setTime('10:00');
    setRecurrence('none');
    setColor('iris');
    setNote('');
    setIsEditorOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDate(ev.date);
    setEndDate(ev.endDate || '');
    setAllDay(ev.allDay ?? !ev.time);
    setTime(ev.time || '10:00');
    setRecurrence(ev.recurrence || 'none');
    setColor(ev.color || 'iris');
    setNote(ev.note || '');
    setIsEditorOpen(true);
  };

  const handleSubmitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || !date) return;

    const cleanEndDate =
      recurrence === 'none' && endDate.trim() && endDate.trim() > date
        ? endDate.trim()
        : undefined;

    await onSaveEvent({
      id: editingEvent?.id,
      createdAt: editingEvent?.createdAt,
      title: trimmedTitle,
      date,
      endDate: cleanEndDate,
      allDay,
      time: allDay ? undefined : time.trim() || '10:00',
      recurrence: recurrence === 'none' ? undefined : recurrence,
      color,
      note: note.trim() || undefined,
    });

    jumpToDate(date);
    setIsEditorOpen(false);
  };

  const isViewingTodayMonth =
    viewYear === initialParts.year &&
    viewMonth === initialParts.monthIndex &&
    selectedDate === todayIso;

  return (
    <div className="space-y-3">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 active:scale-95 transition-transform shrink-0"
              aria-label="Назад"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => jumpToDate(todayIso)}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              isViewingTodayMonth
                ? 'border-[#838BCC]/35 bg-[#FADCFE]/45 text-[#838BCC]'
                : 'border-[#B8AEE3]/50 bg-[#FEFDF9] text-[#232642] hover:bg-[#FADCFE]/30'
            }`}
          >
            Сегодня
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
            aria-label="Поиск событий"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors ${
              isSearchOpen
                ? 'border-[#838BCC] bg-[#838BCC] text-[#FEFDF9]'
                : 'border-[#B8AEE3]/45 bg-[#FEFDF9] text-[#232642] hover:bg-[#FADCFE]/25'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Событие</span>
          </button>
        </div>
      </div>

      {/* Optional Search Drawer */}
      {isSearchOpen && (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] p-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по событиям и дедлайнам"
              className="w-full min-h-[42px] pl-9 pr-9 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182]"
                aria-label="Очистить поиск"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {searchResults.events.length === 0 && searchResults.todos.length === 0 ? (
                <p className="text-xs text-[#5D6182] text-center py-2">
                  Ничего не найдено
                </p>
              ) : (
                <>
                  {searchResults.events.map((ev) => {
                    const colorMeta = getCalendarColorMeta(ev.color);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          jumpToDate(ev.date);
                          setIsSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/35 hover:border-[#838BCC] text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${colorMeta.dotClass}`}
                          />
                          <span className="text-sm font-medium text-[#232642] truncate">
                            {ev.title}
                          </span>
                        </div>
                        <span className="text-xs text-[#5D6182] tabular-nums shrink-0">
                          {formatShortDateLabel(ev.date)}
                          {!ev.allDay && ev.time ? ` · ${ev.time}` : ''}
                        </span>
                      </button>
                    );
                  })}
                  {searchResults.todos.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        if (t.deadline) jumpToDate(t.deadline);
                        setIsSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/35 hover:border-[#838BCC] text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-amber-600" />
                        <span
                          className={`text-sm font-medium truncate ${
                            t.done ? 'line-through text-[#5D6182]' : 'text-[#232642]'
                          }`}
                        >
                          {t.text}
                        </span>
                      </div>
                      {t.deadline && (
                        <span className="text-xs text-[#5D6182] tabular-nums shrink-0">
                          {formatShortDateLabel(t.deadline)}
                        </span>
                      )}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Calendar Month Grid Card */}
      <div
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          if (t) {
            swipeStartRef.current = { x: t.clientX, y: t.clientY };
          }
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
            if (dx < 0) goToNextMonth();
            else goToPrevMonth();
          }
        }}
        className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] p-3 sm:p-4 space-y-2.5 touch-pan-y select-none"
      >
        {/* Month Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="Предыдущий месяц"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#232642] hover:bg-[#FADCFE]/40 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <h2 className="font-display text-base sm:text-lg font-semibold text-[#232642] text-center">
            {formatCalendarMonthYear(viewYear, viewMonth)}
          </h2>

          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="Следующий месяц"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#232642] hover:bg-[#FADCFE]/40 active:scale-95 transition-all"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Weekday Header (Monday-first) */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS_RU.map((wd, idx) => (
            <div
              key={wd}
              className={`py-1 text-[11px] font-semibold tracking-wide ${
                idx >= 5 ? 'text-[#838BCC]' : 'text-[#5D6182]'
              }`}
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1">
          {monthCells.map((cell) => {
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayIso;
            const dots = dotsByIso.get(cell.iso) || [];
            const visibleDots = dots.slice(0, 3);

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(cell.iso);
                  if (!cell.inCurrentMonth) {
                    const p = parseIsoDateParts(cell.iso);
                    if (p) {
                      setViewYear(p.year);
                      setViewMonth(p.monthIndex);
                    }
                  }
                }}
                className={`min-h-[46px] sm:min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-1 transition-all relative ${
                  isSelected
                    ? 'bg-[#838BCC] text-[#FEFDF9] shadow-xs'
                    : isToday
                      ? 'bg-[#FADCFE]/60 text-[#232642] ring-1 ring-[#838BCC]/60'
                      : cell.inCurrentMonth
                        ? 'bg-transparent hover:bg-[#FADCFE]/25 text-[#232642]'
                        : 'bg-transparent text-[#5D6182]/40 hover:bg-[#B8AEE3]/10'
                }`}
              >
                <span
                  className={`text-sm font-semibold tabular-nums leading-none ${
                    !isSelected && !isToday && cell.inCurrentMonth && cell.isWeekend
                      ? 'text-[#5D6182]'
                      : ''
                  }`}
                >
                  {cell.day}
                </span>

                <div className="h-1.5 flex items-center justify-center gap-0.5">
                  {visibleDots.map((dot, idx) => (
                    <span
                      key={`${cell.iso}_dot_${idx}`}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: isSelected ? '#FEFDF9' : dot.colorHex,
                      }}
                    />
                  ))}
                  {dots.length > 3 && (
                    <span
                      className={`text-[8px] font-bold leading-none ${
                        isSelected ? 'text-[#FEFDF9]' : 'text-[#5D6182]'
                      }`}
                    >
                      +
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-semibold text-[#232642] truncate">
            {formatSelectedDayHeading(selectedDate, todayIso)}
          </h3>
          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="min-h-[36px] px-3 rounded-xl bg-[#FADCFE]/55 hover:bg-[#FADCFE]/85 text-xs font-semibold text-[#232642] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#838BCC]" />
            <span>Добавить</span>
          </button>
        </div>

        {selectedDayEvents.length === 0 && selectedDayTodos.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FC] border border-[#B8AEE3]/30 px-4 py-5 text-center space-y-2">
            <p className="text-xs text-[#5D6182]">На этот день ничего не запланировано</p>
            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/50 text-xs font-semibold text-[#838BCC] hover:bg-white inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить событие</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedDayEvents.map((ev) => {
              const colorMeta = getCalendarColorMeta(ev.color);
              const recLabel = getCalendarRecurrenceShortLabel(ev.recurrence);
              const hasRange = Boolean(ev.endDate && ev.endDate > ev.date);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => openEditModal(ev)}
                  className="w-full rounded-xl border border-[#B8AEE3]/45 bg-white hover:border-[#838BCC] px-3.5 py-2.5 flex items-start gap-3 text-left transition-colors"
                >
                  <span
                    className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${colorMeta.dotClass}`}
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[#232642] break-words">
                        {ev.title}
                      </span>
                      <span className="text-xs font-medium text-[#5D6182] tabular-nums shrink-0">
                        {ev.allDay || !ev.time ? 'Весь день' : ev.time}
                      </span>
                    </div>

                    {(recLabel || hasRange) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5D6182]">
                        {hasRange && ev.endDate && (
                          <span>
                            {formatShortDateLabel(ev.date)} – {formatShortDateLabel(ev.endDate)}
                          </span>
                        )}
                        {recLabel && (
                          <span className="inline-flex items-center gap-1 text-[#838BCC] font-medium">
                            <Repeat className="w-3 h-3" />
                            <span>{recLabel}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {ev.note && (
                      <p className="text-xs text-[#5D6182] line-clamp-2 break-words pt-0.5">
                        {ev.note}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}

            {selectedDayTodos.map((todo) => (
              <div
                key={todo.id}
                className="rounded-xl border border-[#B8AEE3]/40 bg-[#FFFBF2] px-3.5 py-2.5 flex items-start gap-2.5"
              >
                {onToggleTodo ? (
                  <button
                    type="button"
                    onClick={() => void onToggleTodo(todo.id)}
                    aria-label={todo.done ? 'Вернуть в активные' : 'Отметить выполненным'}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      todo.done
                        ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border-amber-500/70 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                ) : (
                  <CalendarClock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-sm font-medium break-words ${
                        todo.done ? 'line-through text-[#5D6182]' : 'text-[#232642]'
                      }`}
                    >
                      {todo.text}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-700 shrink-0">
                      Дедлайн
                    </span>
                  </div>
                  {todo.comment && (
                    <p className="text-xs text-[#5D6182] mt-0.5 break-words">
                      {todo.comment}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upcoming 14 Days Summary */}
      {upcomingItems.length > 0 && (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#232642]">
              Ближайшие 14 дней
            </h3>
            <span className="text-[11px] font-medium text-[#5D6182] tabular-nums">
              {upcomingItems.length}
            </span>
          </div>

          <div className="divide-y divide-[#B8AEE3]/25 rounded-xl border border-[#B8AEE3]/35 bg-white overflow-hidden">
            {upcomingItems.map((item, idx) => {
              const dateLabel =
                item.date === todayIso
                  ? 'Сегодня'
                  : item.date === addDaysToIso(todayIso, 1)
                    ? 'Завтра'
                    : formatShortDateLabel(item.date);
              return (
                <button
                  key={`${item.date}_${item.title}_${idx}`}
                  type="button"
                  onClick={() => jumpToDate(item.date)}
                  className={`w-full px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-[#FADCFE]/20 transition-colors ${
                    item.date === selectedDate ? 'bg-[#FADCFE]/20' : ''
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.colorHex }}
                  />
                  <span className="text-xs font-semibold text-[#5D6182] tabular-nums w-20 shrink-0 truncate">
                    {dateLabel}
                  </span>
                  <span className="text-xs sm:text-sm font-medium text-[#232642] truncate flex-1">
                    {item.title}
                  </span>
                  {item.time && (
                    <span className="text-xs text-[#838BCC] font-semibold tabular-nums shrink-0">
                      {item.time}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Event Modal */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs"
          onClick={() => setIsEditorOpen(false)}
        >
          <form
            onSubmit={handleSubmitEditor}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                {editingEvent ? 'Редактировать событие' : 'Новое событие'}
              </h3>
              <div className="flex items-center gap-1">
                {editingEvent && (
                  <button
                    type="button"
                    onClick={() => setPendingDelete(editingEvent)}
                    aria-label="Удалить событие"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  aria-label="Закрыть"
                  className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5D6182]">
                  Название
                </label>
                <input
                  type="text"
                  required
                  autoFocus={!editingEvent}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Приём врача, УЗИ, встреча…"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/60 focus:outline-none focus:border-[#838BCC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#5D6182]">
                    Дата
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setDate(nextDate);
                      if (endDate && endDate < nextDate) {
                        setEndDate('');
                      }
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm tabular-nums text-[#232642] focus:outline-none focus:border-[#838BCC]"
                  />
                </div>

                {recurrence === 'none' && (
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#5D6182]">
                      По дату (если несколько дней)
                    </label>
                    <input
                      type="date"
                      min={date}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm tabular-nums text-[#232642] focus:outline-none focus:border-[#838BCC]"
                    />
                  </div>
                )}
              </div>

              {/* All day & Time */}
              <div className="rounded-xl border border-[#B8AEE3]/45 bg-white p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#232642]">
                    <Clock className="w-4 h-4 text-[#838BCC]" />
                    <span>Весь день</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allDay}
                    onClick={() => setAllDay((prev) => !prev)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      allDay ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                        allDay ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {!allDay && (
                  <div className="pt-1">
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      aria-label="Время события"
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F7FC] border border-[#B8AEE3]/45 text-sm font-semibold tabular-nums text-[#232642] focus:outline-none focus:border-[#838BCC]"
                    />
                  </div>
                )}
              </div>

              {/* Recurrence */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#5D6182]">
                  Повтор
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {CALENDAR_RECURRENCE_OPTIONS.map((opt) => {
                    const active = recurrence === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setRecurrence(opt.id);
                          if (opt.id !== 'none') setEndDate('');
                        }}
                        className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Swatches */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#5D6182]">
                  Цвет метки
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {CALENDAR_COLORS.map((c) => {
                    const selected = color === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setColor(c.id)}
                        className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                          selected
                            ? 'border-[#232642] bg-white shadow-xs'
                            : 'border-[#B8AEE3]/40 bg-white/70 text-[#5D6182]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5D6182]">
                  Заметка
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Адрес, кабинет, детали…"
                  className="w-full p-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/60 focus:outline-none focus:border-[#838BCC] resize-none"
                />
              </div>
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="min-h-[46px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                className="min-h-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Удалить событие?
              </h3>
              <p className="text-sm font-medium text-[#232642] break-words">
                «{pendingDelete.title}»
              </p>
              <p className="text-xs text-[#5D6182]">
                Событие можно будет восстановить из корзины.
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
                  setIsEditorOpen(false);
                  await onDeleteEvent(id);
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
