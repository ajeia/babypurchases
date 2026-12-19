import React, { useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Camera,
  Check,
  Clock,
  Link2,
  MessageSquareText,
  Paperclip,
  Star,
  Trash2,
} from 'lucide-react';
import { Category, Currency, PurchaseItem } from '../types';
import { formatAgeLimit } from '../utils/age';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import { getItemPhotos, sanitizeExternalUrl } from '../utils/image';
import { formatThumbnailUnits } from '../utils/units';

interface PurchaseRowProps {
  item: PurchaseItem;
  category?: Category;
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  hideCategoryLabel?: boolean;
  onOpenDetails: (item: PurchaseItem) => void;
  onOpenPhoto: (item: PurchaseItem) => void;
  onOpenNote?: (item: PurchaseItem) => void;
  onMoveToActual?: (item: PurchaseItem) => void;
  onToggleArchive?: (item: PurchaseItem) => void;
  onRequestDelete?: (item: PurchaseItem) => void;
}

const SWIPE_THRESHOLD = 82;
const MAX_SWIPE = 128;

export const PurchaseRow: React.FC<PurchaseRowProps> = ({
  item,
  category,
  currencies,
  secondaryCurrencyForRub,
  hideCategoryLabel = false,
  onOpenDetails,
  onOpenPhoto,
  onOpenNote,
  onMoveToActual,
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

  const currency = currencies.find((c) => c.code === item.currencyCode) ?? {
    code: item.currencyCode,
    symbol: '₽',
    name: 'Рубль',
    rateToRub: 1,
  };

  const hasPrice = item.price !== null && item.price > 0;
  const secondary = hasPrice
    ? getSecondaryConversion(item.price, item.currencyCode, currencies, secondaryCurrencyForRub)
    : null;

  const photos = getItemPhotos(item);
  const primaryPhoto = photos[0];
  const safeLink = sanitizeExternalUrl(item.link);
  const ageText = formatAgeLimit(item.ageMonths, item.ageLabel);
  const qtyText = formatThumbnailUnits(item.quantity);

  // Compact metadata: emoji only for category, then Size, Material, Purpose, Brand, Store, Age
  const metaParts: string[] = [];
  if (!hideCategoryLabel && category?.emoji) {
    metaParts.push(category.emoji);
  }
  if (item.size?.trim()) {
    metaParts.push(item.size.trim());
  }
  if (item.material?.trim()) {
    metaParts.push(item.material.trim());
  }
  if (item.purpose?.trim()) {
    metaParts.push(item.purpose.trim());
  }
  if (item.brand?.trim()) {
    metaParts.push(item.brand.trim());
  }
  if (item.store?.trim()) {
    metaParts.push(item.store.trim());
  }
  if (ageText) {
    metaParts.push(ageText);
  }
  if (item.archived) {
    metaParts.push('Архив');
  }

  const swipeRightArchives = Boolean(onToggleArchive && item.status === 'actual');
  const canSwipeRight =
    Boolean(onMoveToActual && item.status === 'planned') || swipeRightArchives;
  const canSwipeLeft = Boolean(onRequestDelete);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSwipeRight && !canSwipeLeft) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    didSwipeRef.current = false;
    dragOffsetRef.current = 0;
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      lockedAxis: null,
    };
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
      if ((dx > 0 && !canSwipeRight) || (dx < 0 && !canSwipeLeft)) {
        startRef.current.lockedAxis = 'y';
        startRef.current.active = false;
        return;
      }
      startRef.current.lockedAxis = 'x';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    }

    if (startRef.current.lockedAxis === 'x') {
      didSwipeRef.current = true;
      const minBound = canSwipeLeft ? -MAX_SWIPE : 0;
      const maxBound = canSwipeRight ? MAX_SWIPE : 0;
      const clamped = Math.max(minBound, Math.min(maxBound, dx));
      dragOffsetRef.current = clamped;
      setDragOffset(clamped);
    }
  };

  const finishSwipe = () => {
    if (!startRef.current.active && !isDragging) return;
    const currentOffset = dragOffsetRef.current;
    startRef.current.active = false;
    startRef.current.lockedAxis = null;
    dragOffsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);

    if (canSwipeRight && currentOffset >= SWIPE_THRESHOLD) {
      if (swipeRightArchives && onToggleArchive) {
        onToggleArchive(item);
      } else if (onMoveToActual) {
        onMoveToActual(item);
      }
    } else if (canSwipeLeft && onRequestDelete && currentOffset <= -SWIPE_THRESHOLD) {
      onRequestDelete(item);
    }
  };

  const swipeRightReady = dragOffset >= SWIPE_THRESHOLD;
  const swipeLeftReady = dragOffset <= -SWIPE_THRESHOLD;

  return (
    <div className="relative overflow-hidden border-b border-[#B8AEE3]/30 last:border-b-0">
      {/* Revealed Left Action when swiping right (В покупки on Planned, В архив on Actual) */}
      {canSwipeRight && dragOffset > 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 flex items-center gap-1.5 px-4 transition-colors ${
            swipeRightReady ? 'bg-[#838BCC] text-[#FEFDF9]' : 'bg-[#FADCFE] text-[#232642]'
          }`}
          style={{ width: `${Math.max(dragOffset + 20, 0)}px`, opacity: dragOffset > 6 ? 1 : 0 }}
        >
          {swipeRightArchives ? (
            item.archived ? (
              <ArchiveRestore className="w-4 h-4 shrink-0" />
            ) : (
              <Archive className="w-4 h-4 shrink-0" />
            )
          ) : (
            <Check className="w-4 h-4 shrink-0" />
          )}
          <span className="text-xs font-semibold whitespace-nowrap">
            {swipeRightArchives
              ? item.archived
                ? 'Из архива'
                : 'В архив'
              : 'В покупки'}
          </span>
        </div>
      )}

      {/* Revealed Right Action when swiping left (Delete on Planned and Actual) */}
      {canSwipeLeft && dragOffset < 0 && (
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

      {/* Foreground Row Card */}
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
          onOpenDetails(item);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetails(item);
          }
        }}
        style={{
          transform: dragOffset !== 0 ? `translateX(${dragOffset}px)` : undefined,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          touchAction: 'pan-y',
        }}
        className={`relative group flex items-center gap-2.5 px-3 py-2 bg-[#FEFDF9] hover:bg-[#FADCFE]/18 active:bg-[#FADCFE]/25 cursor-pointer min-h-[54px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#838BCC] ${
          item.archived ? 'opacity-75' : ''
        }`}
      >
        {/* Left icon/photo thumbnail — clicking opens photo carousel */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenPhoto(item);
          }}
          aria-label={primaryPhoto ? `Открыть фото: ${item.title}` : `Добавить фото: ${item.title}`}
          className={`relative w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl overflow-hidden shrink-0 border border-[#B8AEE3]/45 flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#838BCC] ${
            item.status === 'planned' ? 'bg-[#FADCFE]/45' : 'bg-[#B8AEE3]/22'
          }`}
        >
          {primaryPhoto ? (
            <img
              src={primaryPhoto}
              alt={item.title || 'Фото товара'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span
              className={`leading-none select-none ${
                qtyText ? 'text-[15px] pb-3' : 'text-[17px]'
              }`}
            >
              {category?.emoji || <Camera className="w-4 h-4 text-[#5D6182]" />}
            </span>
          )}
          {qtyText &&
            (primaryPhoto ? (
              <span className="absolute bottom-0.5 right-0.5 max-w-[36px] truncate px-1.5 py-[1px] rounded-md bg-[#232642]/85 text-[11px] font-bold text-[#FEFDF9] tabular-nums leading-tight">
                {qtyText}
              </span>
            ) : (
              <span className="absolute inset-x-0 bottom-0 truncate px-0.5 py-[1px] bg-[#B8AEE3]/35 text-center text-[10.5px] font-bold text-[#232642] tabular-nums leading-tight">
                {qtyText}
              </span>
            ))}
        </button>

        {/* Center: single-line title (+ clickable link icon) and compact metadata with middle dots */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 min-w-0">
            {item.status === 'planned' && item.urgency && (
              <span
                title={
                  item.urgency === 'soon'
                    ? 'В ближайшее время'
                    : item.urgency === 'upcoming'
                      ? 'Вскоре'
                      : 'В дальнейшем'
                }
                aria-label={
                  item.urgency === 'soon'
                    ? 'В ближайшее время'
                    : item.urgency === 'upcoming'
                      ? 'Вскоре'
                      : 'В дальнейшем'
                }
                className="inline-flex items-center justify-center shrink-0"
              >
                <Clock
                  className={`w-3.5 h-3.5 ${
                    item.urgency === 'soon'
                      ? 'text-red-500'
                      : item.urgency === 'upcoming'
                        ? 'text-amber-500'
                        : 'text-emerald-600'
                  }`}
                />
              </span>
            )}
            <span className="text-[14px] font-medium text-[#232642] truncate leading-snug">
              {item.title || 'Без названия'}
            </span>
            {item.rating !== undefined && item.rating >= 1 && item.rating <= 5 && (
              <span
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 tabular-nums shrink-0"
                aria-label={`Оценка ${item.rating} из 5`}
              >
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                <span>{item.rating}</span>
              </span>
            )}
            {safeLink && (
              <a
                href={safeLink}
                target="_blank"
                rel="noopener noreferrer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Открыть ссылку: ${item.title}`}
                className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[#838BCC] hover:bg-[#FADCFE]/45 active:scale-90 transition-all shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
              </a>
            )}
            {item.attachments && item.attachments.length > 0 && (
              <Paperclip
                className="w-3 h-3 text-[#5D6182] shrink-0"
                aria-label="Есть вложения"
              />
            )}
            {item.note?.trim() && onOpenNote && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenNote(item);
                }}
                aria-label={`Открыть примечание: ${item.title}`}
                title="Открыть примечание"
                className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[#838BCC] hover:bg-[#FADCFE]/45 active:scale-90 transition-all shrink-0"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {metaParts.length > 0 && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-[3px] gap-y-0 text-[11.5px] text-[#5D6182] leading-tight">
              {metaParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[#9095B0]">
                      ·
                    </span>
                  )}
                  <span>{part}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* Right: price and converted secondary amount */}
        {hasPrice && item.price !== null && (
          <div className="text-right shrink-0 pl-1.5">
            <div className="text-[14px] font-semibold text-[#232642] tabular-nums leading-snug whitespace-nowrap">
              {formatMoney(item.price, currency.symbol)}
            </div>
            {secondary && (
              <div className="text-[10.5px] text-[#5D6182] tabular-nums leading-tight whitespace-nowrap">
                ≈ {formatMoney(secondary.amount, secondary.currency.symbol)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
