import React, { useEffect, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Plus, Star, Trash2, X } from 'lucide-react';
import { Currency, PurchaseItem } from '../types';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import { getItemPhotos } from '../utils/image';
import { useBackLayer } from '../utils/backNavigation';
import { ImageCropModal } from './ImageCropModal';

interface PhotoLightboxProps {
  item: PurchaseItem | null;
  standalonePreview?: {
    title: string;
    photos: string[];
    photoTitles?: string[];
    initialIndex?: number;
  } | null;
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  onClose: () => void;
  onUpdatePhotos?: (itemId: string, photos: string[]) => Promise<void>;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  item,
  standalonePreview,
  currencies,
  secondaryCurrencyForRub,
  onClose,
  onUpdatePhotos,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const swipeRef = useRef<{
    startX: number;
    startY: number;
    active: boolean;
    lockedAxis: 'x' | 'y' | null;
  }>({ startX: 0, startY: 0, active: false, lockedAxis: null });
  const dragXRef = useRef(0);
  const didSwipeRef = useRef(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [cropFiles, setCropFiles] = useState<File[] | null>(null);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);

  const isLightboxOpen = Boolean(item || standalonePreview);
  useBackLayer(isLightboxOpen, onClose);
  useBackLayer(isLightboxOpen && confirmDeletePhoto, () => setConfirmDeletePhoto(false));

  const isStandalone = Boolean(!item && standalonePreview);
  const photos = item
    ? getItemPhotos(item)
    : standalonePreview?.photos ?? [];
  const title = item ? item.title : standalonePreview?.title ?? '';

  useEffect(() => {
    if (standalonePreview) {
      setActiveIndex(standalonePreview.initialIndex ?? 0);
    } else if (item) {
      setActiveIndex(0);
    }
    setDragX(0);
    setIsDragging(false);
    setConfirmDeletePhoto(false);
    setCropFiles(null);
  }, [item?.id, standalonePreview]);

  useEffect(() => {
    setConfirmDeletePhoto(false);
  }, [activeIndex]);

  useEffect(() => {
    if (photos.length > 0 && activeIndex >= photos.length) {
      setActiveIndex(photos.length - 1);
    }
  }, [photos.length, activeIndex]);

  useEffect(() => {
    if (!item && !standalonePreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeletePhoto) {
          setConfirmDeletePhoto(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, standalonePreview, photos.length, confirmDeletePhoto, onClose]);

  if (!item && !standalonePreview) return null;

  const currency = item ? currencies.find((c) => c.code === item.currencyCode) : undefined;
  const secondary =
    item && item.price && item.price > 0
      ? getSecondaryConversion(item.price, item.currencyCode, currencies, secondaryCurrencyForRub)
      : null;

  const safeIndex = Math.min(Math.max(0, activeIndex), Math.max(0, photos.length - 1));
  const currentPhoto = photos[safeIndex];
  const displayTitle = item
    ? title
    : standalonePreview?.photoTitles?.[safeIndex] || title;

  const goPrev = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const goNext = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % photos.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (photos.length <= 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    didSwipeRef.current = false;
    dragXRef.current = 0;
    swipeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      active: true,
      lockedAxis: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeRef.current.active || photos.length <= 1) return;
    const dx = e.clientX - swipeRef.current.startX;
    const dy = e.clientY - swipeRef.current.startY;

    if (swipeRef.current.lockedAxis === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.2) {
        swipeRef.current.lockedAxis = 'y';
        swipeRef.current.active = false;
        return;
      }
      swipeRef.current.lockedAxis = 'x';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
    }

    if (swipeRef.current.lockedAxis === 'x') {
      didSwipeRef.current = true;
      const clamped = Math.max(-220, Math.min(220, dx));
      dragXRef.current = clamped;
      setDragX(clamped);
    }
  };

  const finishSwipe = () => {
    if (!swipeRef.current.active && !isDragging) return;
    const dx = dragXRef.current;
    swipeRef.current.active = false;
    swipeRef.current.lockedAxis = null;
    dragXRef.current = 0;
    setIsDragging(false);
    setDragX(0);

    if (Math.abs(dx) >= 45 && photos.length > 1) {
      didSwipeRef.current = true;
      if (dx < 0) goNext();
      else goPrev();
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 80);
    } else {
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 30);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !item || !onUpdatePhotos) return;
    setCropFiles(files);
  };

  const handleCropComplete = async (croppedList: string[]) => {
    setCropFiles(null);
    if (!item || !onUpdatePhotos || croppedList.length === 0) return;
    setIsProcessing(true);
    try {
      const nextPhotos = [...photos, ...croppedList];
      await onUpdatePhotos(item.id, nextPhotos);
      setActiveIndex(photos.length);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSetMain = async () => {
    if (!item || !onUpdatePhotos || safeIndex === 0 || photos.length <= 1) return;
    const chosen = photos[safeIndex];
    const nextPhotos = [chosen, ...photos.filter((_, idx) => idx !== safeIndex)];
    await onUpdatePhotos(item.id, nextPhotos);
    setActiveIndex(0);
  };

  const handleDeleteCurrent = async () => {
    if (!item || !onUpdatePhotos || photos.length === 0) return;
    setConfirmDeletePhoto(false);
    const nextPhotos = photos.filter((_, idx) => idx !== safeIndex);
    await onUpdatePhotos(item.id, nextPhotos);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm"
      onClick={() => {
        if (didSwipeRef.current) {
          didSwipeRef.current = false;
          return;
        }
        onClose();
      }}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 pt-safe text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base font-medium truncate">{displayTitle || 'Без названия'}</h3>
            {photos.length > 1 && (
              <span className="text-xs text-white/70 tabular-nums shrink-0">
                {safeIndex + 1}/{photos.length}
              </span>
            )}
          </div>
          {item && item.price !== null && item.price > 0 && currency && (
            <p className="text-xs text-white/75 tabular-nums">
              {formatMoney(item.price, currency.symbol)}
              {secondary ? ` · ≈ ${formatMoney(secondary.amount, secondary.currency.symbol)}` : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
          aria-label="Закрыть фото"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Photo Carousel Stage (Swipeable left/right) */}
      <div
        className="relative flex-1 flex items-center justify-center p-4 overflow-hidden select-none"
        style={{ touchAction: photos.length > 1 ? 'none' : 'auto' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
      >
        {photos.length > 1 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="hidden sm:flex absolute left-4 z-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors"
            aria-label="Предыдущее фото"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {currentPhoto ? (
          <img
            src={currentPhoto}
            alt={title || 'Фото товара'}
            referrerPolicy="no-referrer"
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
              transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="max-w-full max-h-[68vh] object-contain rounded-2xl shadow-2xl select-none"
          />
        ) : (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (!isStandalone) fileInputRef.current?.click();
            }}
            className="w-full max-w-xs aspect-square rounded-3xl border border-white/15 bg-white/5 flex flex-col items-center justify-center gap-3 text-white/80 cursor-pointer hover:bg-white/10 transition-colors p-6 text-center"
          >
            <Camera className="w-10 h-10 text-white/60" />
            <span className="text-sm font-medium">
              {isProcessing ? 'Обработка фото…' : 'Фото пока не добавлено'}
            </span>
            {!isStandalone && (
              <span className="text-xs text-white/55">
                Нажмите, чтобы выбрать из галереи или сделать снимок
              </span>
            )}
          </div>
        )}

        {photos.length > 1 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="hidden sm:flex absolute right-4 z-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors"
            aria-label="Следующее фото"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Carousel Thumbnails */}
      {photos.length > 1 && (
        <div
          className="px-4 pb-2 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar"
          onClick={(e) => e.stopPropagation()}
        >
          {photos.map((src, idx) => (
            <button
              key={`${idx}-${src.slice(0, 24)}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Фото ${idx + 1}`}
              className={`relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                idx === safeIndex
                  ? 'border-white scale-105'
                  : 'border-white/25 opacity-60 hover:opacity-90'
              }`}
            >
              <img
                src={src}
                alt=""
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Bottom Actions */}
      {!isStandalone && item && onUpdatePhotos && (
        <div
          className="flex flex-wrap items-center justify-center gap-2.5 px-4 py-3 pb-safe"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#141816] text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-60"
          >
            {photos.length > 0 ? <Plus className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            <span>
              {isProcessing
                ? 'Загрузка…'
                : photos.length > 0
                  ? 'Добавить фото'
                  : 'Прикрепить фото'}
            </span>
          </button>

          {photos.length > 1 && safeIndex > 0 && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSetMain}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              <span>Главным</span>
            </button>
          )}

          {currentPhoto && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setConfirmDeletePhoto(true)}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-white/12 text-white hover:bg-red-500/80 transition-colors"
              aria-label="Удалить текущее фото"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Delete Photo Confirmation */}
      {confirmDeletePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setConfirmDeletePhoto(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-xs text-[#5D6182]">
                Текущая фотография будет удалена из карточки товара.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeletePhoto(false)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteCurrent()}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageCropModal
        files={cropFiles}
        onComplete={handleCropComplete}
        onCancel={() => setCropFiles(null)}
      />
    </div>
  );
};
