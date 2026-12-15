import React, { useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Repeat,
  Trash2,
} from 'lucide-react';
import { Currency, TodoItem } from '../types';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import {
  formatShortDateLabel,
  getLocalTodayIso,
  getRecurrenceShortLabel,
} from '../utils/todoRecurrence';

const SWIPE_THRESHOLD = 82;
const MAX_SWIPE = 128;

export function formatDeadlineMeta(
  deadline: string | undefined,
  done: boolean,
  archived: boolean
): { label: string; className: string } | null {
  const raw = deadline?.trim();
  if (!raw) return null;

  const todayIso = getLocalTodayIso();
  const formatted = formatShortDateLabel(raw);

  if (done || archived) {
    return { label: `до ${formatted}`, className: 'text-[#5D6182]' };
  }
  if (raw < todayIso) {
    return { label: `просрочено · ${formatted}`, className: 'font-semibold text-rose-600' };
  }
  if (raw === todayIso) {
    return { label: `сегодня · ${formatted}`, className: 'font-semibold text-amber-600' };
  }
  return { label: `до ${formatted}`, className: 'text-[#5D6182]' };
}

interface TodoRowProps {
  todo: TodoItem;
  strikethroughDone: boolean;
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  contextLabel?: string;
  onToggle: (id: string) => void;
  onEdit: (todo: TodoItem) => void;
  onToggleArchive: (todo: TodoItem) => void;
  onRequestDelete: (todo: TodoItem) => void;
}

export const TodoRow: React.FC<TodoRowProps> = ({
  todo,
  strikethroughDone,
  currencies,
  secondaryCurrencyForRub,
  contextLabel,
  onToggle,
  onEdit,
  onToggleArchive,
  onRequestDelete,
}) => {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startRef = useRef<{ x: number; y: number; active: boolean; lockedAxis: 'x' | 'y' | null }>({
    x: 0,
    y: 0,
    active: false,
    lockedAxis: null,
  });
  const dragOffsetRef = useRef(0);
  const didSwipeRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    didSwipeRef.current = false;
    dragOffsetRef.current = 0;
    startRef.current = { x: e.clientX, y: e.clientY, active: true, lockedAxis: null };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current.active) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;

    if (startRef.current.lockedAxis === null) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        startRef.current.lockedAxis = 'y';
        startRef.current.active = false;
        return;
      }
      startRef.current.lockedAxis = 'x';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
    }

    if (startRef.current.lockedAxis === 'x') {
      didSwipeRef.current = true;
      const clamped = Math.max(-MAX_SWIPE, Math.min(MAX_SWIPE, dx));
      dragOffsetRef.current = clamped;
      setDragOffset(clamped);
    }
  };

  const finishSwipe = () => {
    if (!startRef.current.active && !isDragging) return;
    const offset = dragOffsetRef.current;
    startRef.current.active = false;
    startRef.current.lockedAxis = null;
    dragOffsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);

    if (offset >= SWIPE_THRESHOLD) {
      onToggleArchive(todo);
    } else if (offset <= -SWIPE_THRESHOLD) {
      onRequestDelete(todo);
    }
  };

  const plannedCode = todo.currencyCode || 'RUB';
  const plannedCur = currencies.find((c) => c.code === plannedCode) ?? {
    code: plannedCode,
    symbol: '₽',
    name: 'Рубль',
    rateToRub: 1,
  };
  const hasPlannedPrice =
    todo.price !== null && todo.price !== undefined && todo.price > 0;

  const actualCode = todo.actualCurrencyCode || plannedCode || 'RUB';
  const actualCur = currencies.find((c) => c.code === actualCode) ?? {
    code: actualCode,
    symbol: '₽',
    name: 'Рубль',
    rateToRub: 1,
  };
  const hasActualPrice =
    todo.actualPrice !== null && todo.actualPrice !== undefined && todo.actualPrice > 0;

  const primaryAmount = hasActualPrice ? todo.actualPrice! : hasPlannedPrice ? todo.price! : null;
  const primaryCur = hasActualPrice ? actualCur : plannedCur;
  const primaryCode = hasActualPrice ? actualCode : plannedCode;
  const secondary =
    primaryAmount !== null
      ? getSecondaryConversion(primaryAmount, primaryCode, currencies, secondaryCurrencyForRub)
      : null;

  const deadlineMeta = formatDeadlineMeta(todo.deadline, todo.done, Boolean(todo.archived));
  const completedLabel =
    todo.done && todo.completedAt?.trim()
      ? `выполн. ${formatShortDateLabel(todo.completedAt.trim())}`
      : null;
  const recurrenceLabel = getRecurrenceShortLabel(todo.recurrence);

  const extraParts: string[] = [];
  if (contextLabel?.trim()) extraParts.push(contextLabel.trim());
  if (todo.archived) extraParts.push('Архив');
  if (todo.comment?.trim()) extraParts.push(todo.comment.trim());

  const hasAnyMeta = Boolean(
    deadlineMeta || completedLabel || recurrenceLabel || extraParts.length > 0
  );

  const swipeRightReady = dragOffset >= SWIPE_THRESHOLD;
  const swipeLeftReady = dragOffset <= -SWIPE_THRESHOLD;

  return (
    <div className="relative overflow-hidden border-b border-[#B8AEE3]/30 last:border-b-0">
      {/* Revealed Left Action when swiping right (В архив / Из архива) */}
      {dragOffset > 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 flex items-center gap-1.5 px-4 transition-colors ${
            swipeRightReady ? 'bg-[#838BCC] text-[#FEFDF9]' : 'bg-[#C7F3F6] text-[#232642]'
          }`}
          style={{ width: `${Math.max(dragOffset + 20, 0)}px`, opacity: dragOffset > 6 ? 1 : 0 }}
        >
          {todo.archived ? (
            <ArchiveRestore className="w-4 h-4 shrink-0" />
          ) : (
            <Archive className="w-4 h-4 shrink-0" />
          )}
          <span className="text-xs font-semibold whitespace-nowrap">
            {todo.archived ? 'Из архива' : 'В архив'}
          </span>
        </div>
      )}

      {/* Revealed Right Action when swiping left (Удалить) */}
      {dragOffset < 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 right-0 flex items-center justify-end gap-1.5 px-4 transition-colors ${
            swipeLeftReady ? 'bg-red-600 text-white' : 'bg-red-100 text-red-700'
          }`}
          style={{
            width: `${Math.max(Math.abs(dragOffset) + 20, 0)}px`,
            opacity: dragOffset < -6 ? 1 : 0,
          }}
        >
          <span className="text-xs font-semibold whitespace-nowrap">Удалить</span>
          <Trash2 className="w-4 h-4 shrink-0" />
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        onClick={() => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          onEdit(todo);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onEdit(todo);
          }
        }}
        style={{
          transform: dragOffset !== 0 ? `translateX(${dragOffset}px)` : undefined,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          touchAction: 'pan-y',
        }}
        className={`relative flex items-center gap-2 px-2.5 py-1.5 min-h-[46px] bg-[#FEFDF9] hover:bg-[#C7F3F6]/25 active:bg-[#C7F3F6]/40 cursor-pointer select-none ${
          todo.archived ? 'opacity-70' : ''
        }`}
      >
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(todo.id);
          }}
          aria-label={todo.done ? 'Вернуть в активные' : 'Отметить выполненным'}
          className="min-h-[36px] min-w-[34px] flex items-center justify-center shrink-0"
        >
          <span
            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
              todo.done
                ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                : 'bg-white border-[#B8AEE3] hover:border-[#838BCC]'
            }`}
          >
            {todo.done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div
            className={`text-[13.5px] font-medium leading-snug break-words ${
              todo.done
                ? strikethroughDone
                  ? 'line-through text-[#5D6182]'
                  : 'text-[#5D6182]'
                : 'text-[#232642]'
            }`}
          >
            {todo.text}
          </div>

          {hasAnyMeta && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-[3px] gap-y-0 text-[11px] text-[#5D6182] leading-tight">
              {deadlineMeta && <span className={deadlineMeta.className}>{deadlineMeta.label}</span>}
              {completedLabel && (
                <>
                  {deadlineMeta && (
                    <span aria-hidden="true" className="text-[#9095B0]">
                      ·
                    </span>
                  )}
                  <span className="font-medium text-[#838BCC]">{completedLabel}</span>
                </>
              )}
              {recurrenceLabel && (
                <>
                  {(deadlineMeta || completedLabel) && (
                    <span aria-hidden="true" className="text-[#9095B0]">
                      ·
                    </span>
                  )}
                  <span className="inline-flex items-center gap-0.5 font-medium text-[#838BCC]">
                    <Repeat className="w-3 h-3 shrink-0" />
                    <span>{recurrenceLabel}</span>
                  </span>
                </>
              )}
              {extraParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {(deadlineMeta || completedLabel || recurrenceLabel || idx > 0) && (
                    <span aria-hidden="true" className="text-[#9095B0]">
                      ·
                    </span>
                  )}
                  <span className="break-words">{part}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {primaryAmount !== null && (
          <div className="text-right shrink-0 pl-1.5">
            <div className="text-[13.5px] font-semibold text-[#232642] tabular-nums leading-snug whitespace-nowrap">
              {hasActualPrice && (
                <span className="text-[10.5px] font-medium text-[#838BCC] mr-1">факт</span>
              )}
              {formatMoney(primaryAmount, primaryCur.symbol)}
            </div>
            {hasActualPrice && hasPlannedPrice ? (
              <div className="text-[10px] text-[#5D6182] tabular-nums leading-tight whitespace-nowrap">
                план {formatMoney(todo.price!, plannedCur.symbol)}
              </div>
            ) : (
              secondary && (
                <div className="text-[10px] text-[#5D6182] tabular-nums leading-tight whitespace-nowrap">
                  ≈ {formatMoney(secondary.amount, secondary.currency.symbol)}
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};
