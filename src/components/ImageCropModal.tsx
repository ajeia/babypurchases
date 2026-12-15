import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  Maximize2,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import { useBackLayer } from '../utils/backNavigation';
import {
  cropAndCompressImage,
  DEFAULT_PHOTO_TRANSFORM,
  drawTransformedPhoto,
  getTransformedBaseSize,
  NormalizedCrop,
  PhotoTransform,
  readFileAsDataUrl,
} from '../utils/image';

type AspectPreset = 'free' | '1:1' | '4:3' | '3:4';
type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

interface ImageCropModalProps {
  files: File[] | null;
  onComplete: (croppedDataUrls: string[]) => void | Promise<void>;
  onCancel: () => void;
}

const DEFAULT_CROP: NormalizedCrop = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };

function computePresetCrop(
  preset: AspectPreset,
  baseW: number,
  baseH: number
): NormalizedCrop {
  if (preset === 'free' || baseW <= 0 || baseH <= 0) {
    return { ...DEFAULT_CROP };
  }
  const targetRatio =
    preset === '1:1' ? 1 : preset === '4:3' ? 4 / 3 : 3 / 4;
  // In normalized space: w / h = targetRatio * (baseH / baseW)
  const normRatio = targetRatio * (baseH / baseW);
  let w = 0.86;
  let h = w / normRatio;
  if (h > 0.86) {
    h = 0.86;
    w = h * normRatio;
  }
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  };
}

function formatStraightenAngle(deg: number): string {
  const rounded = Math.round(deg * 10) / 10;
  if (Math.abs(rounded) < 0.05) return '0°';
  return `${rounded > 0 ? '+' : ''}${rounded}°`;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  files,
  onComplete,
  onCancel,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resultsRef = useRef<string[]>([]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 320, h: 340 });
  const [crop, setCrop] = useState<NormalizedCrop>(DEFAULT_CROP);
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>('free');
  const [transform, setTransform] = useState<PhotoTransform>(DEFAULT_PHOTO_TRANSFORM);
  const [isStraightening, setIsStraightening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: NormalizedCrop;
    surfaceW: number;
    surfaceH: number;
  } | null>(null);

  const isActive = Boolean(files && files.length > 0);
  useBackLayer(isActive, onCancel);

  useEffect(() => {
    if (!files || files.length === 0) return;
    resultsRef.current = [];
    setCurrentIndex(0);
    setAspectPreset('free');
    setCrop({ ...DEFAULT_CROP });
    setTransform({ ...DEFAULT_PHOTO_TRANSFORM });
  }, [files]);

  useEffect(() => {
    if (!files || !files[currentIndex]) {
      setDataUrl(null);
      setLoadedImg(null);
      setNaturalSize(null);
      return;
    }
    let cancelled = false;
    setDataUrl(null);
    setLoadedImg(null);
    setNaturalSize(null);
    setAspectPreset('free');
    setCrop({ ...DEFAULT_CROP });
    setTransform({ ...DEFAULT_PHOTO_TRANSFORM });

    readFileAsDataUrl(files[currentIndex])
      .then((url) => {
        if (cancelled) return;
        setDataUrl(url);
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          setLoadedImg(img);
          if (nw > 0 && nh > 0) {
            setNaturalSize({ w: nw, h: nh });
          }
        };
        img.onerror = () => {
          if (!cancelled) onCancel();
        };
        img.src = url;
      })
      .catch(() => {
        if (!cancelled) onCancel();
      });

    return () => {
      cancelled = true;
    };
  }, [files, currentIndex, onCancel]);

  useEffect(() => {
    if (!files || files.length === 0) return;
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({
          w: Math.max(120, rect.width - 24),
          h: Math.max(120, rect.height - 24),
        });
      }
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [files]);

  useEffect(() => {
    if (!files || files.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [files, onCancel]);

  const baseSize = naturalSize
    ? getTransformedBaseSize(naturalSize.w, naturalSize.h, transform)
    : null;

  let renderW = stageSize.w;
  let renderH = stageSize.h;
  if (baseSize && baseSize.w > 0 && baseSize.h > 0) {
    const scale = Math.min(stageSize.w / baseSize.w, stageSize.h / baseSize.h);
    renderW = Math.max(80, Math.floor(baseSize.w * scale));
    renderH = Math.max(80, Math.floor(baseSize.h * scale));
  }

  // Draw live transformed preview onto Canvas so preview === final crop output
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg || !baseSize || renderW <= 0 || renderH <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(renderW * dpr);
    canvas.height = Math.round(renderH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const previewScale = (renderW * dpr) / baseSize.w;
    drawTransformedPhoto(ctx, loadedImg, baseSize.w, baseSize.h, previewScale, transform);
  }, [loadedImg, baseSize, renderW, renderH, transform]);

  if (!files || files.length === 0) return null;

  const handleSelectAspect = (preset: AspectPreset) => {
    setAspectPreset(preset);
    if (baseSize) {
      setCrop(computePresetCrop(preset, baseSize.w, baseSize.h));
    } else {
      setCrop({ ...DEFAULT_CROP });
    }
  };

  const handleRotate90 = (delta: 90 | 270) => {
    const nextRotate = (((transform.rotate90 + delta) % 360) as 0 | 90 | 180 | 270);
    const nextTransform: PhotoTransform = { ...transform, rotate90: nextRotate };
    setTransform(nextTransform);
    if (naturalSize) {
      const nextBase = getTransformedBaseSize(naturalSize.w, naturalSize.h, nextTransform);
      setCrop(computePresetCrop(aspectPreset, nextBase.w, nextBase.h));
    }
  };

  const handleFlipH = () => {
    setTransform((prev) => ({ ...prev, flipH: !prev.flipH }));
  };

  const handleResetTransforms = () => {
    setTransform({ ...DEFAULT_PHOTO_TRANSFORM });
    setAspectPreset('free');
    setCrop({ ...DEFAULT_CROP });
  };

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore if unsupported
    }
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      surfaceW: renderW,
      surfaceH: renderH,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = dragRef.current;
    if (!st) return;
    const dx = (e.clientX - st.startX) / st.surfaceW;
    const dy = (e.clientY - st.startY) / st.surfaceH;
    const s = st.startCrop;
    const minW = Math.min(0.25, Math.max(0.08, 36 / st.surfaceW));
    const minH = Math.min(0.25, Math.max(0.08, 36 / st.surfaceH));

    if (st.handle === 'move') {
      const nextX = Math.max(0, Math.min(1 - s.w, s.x + dx));
      const nextY = Math.max(0, Math.min(1 - s.h, s.y + dy));
      setCrop({ ...s, x: nextX, y: nextY });
      return;
    }

    let left = s.x;
    let right = s.x + s.w;
    let top = s.y;
    let bottom = s.y + s.h;

    if (st.handle.includes('w')) {
      left = Math.max(0, Math.min(right - minW, s.x + dx));
    }
    if (st.handle.includes('e')) {
      right = Math.min(1, Math.max(left + minW, s.x + s.w + dx));
    }
    if (st.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - minH, s.y + dy));
    }
    if (st.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + minH, s.y + s.h + dy));
    }

    // Apply aspect lock if selected
    if (aspectPreset !== 'free' && baseSize && baseSize.w > 0 && baseSize.h > 0) {
      const targetRatio =
        aspectPreset === '1:1' ? 1 : aspectPreset === '4:3' ? 4 / 3 : 3 / 4;
      const normRatio = targetRatio * (baseSize.h / baseSize.w);

      let w = right - left;
      let h = bottom - top;
      const anchorsRight = st.handle.includes('w') && !st.handle.includes('e');
      const anchorsBottom = st.handle.includes('n') && !st.handle.includes('s');

      if (st.handle === 'n' || st.handle === 's') {
        w = h * normRatio;
        const cx = (left + right) / 2;
        left = cx - w / 2;
        right = cx + w / 2;
        if (left < 0) {
          left = 0;
          right = Math.min(1, w);
        } else if (right > 1) {
          right = 1;
          left = Math.max(0, 1 - w);
        }
        w = right - left;
        h = w / normRatio;
        if (anchorsBottom) {
          top = Math.max(0, bottom - h);
        } else {
          bottom = Math.min(1, top + h);
        }
      } else if (st.handle === 'w' || st.handle === 'e') {
        h = w / normRatio;
        const cy = (top + bottom) / 2;
        top = cy - h / 2;
        bottom = cy + h / 2;
        if (top < 0) {
          top = 0;
          bottom = Math.min(1, h);
        } else if (bottom > 1) {
          bottom = 1;
          top = Math.max(0, 1 - h);
        }
        h = bottom - top;
        w = h * normRatio;
        if (anchorsRight) {
          left = Math.max(0, right - w);
        } else {
          right = Math.min(1, left + w);
        }
      } else {
        // Corner handles
        h = w / normRatio;
        if (anchorsBottom) {
          if (bottom - h < 0) {
            h = bottom;
            w = h * normRatio;
            if (anchorsRight) left = right - w;
            else right = left + w;
          }
          top = bottom - h;
        } else {
          if (top + h > 1) {
            h = 1 - top;
            w = h * normRatio;
            if (anchorsRight) left = right - w;
            else right = left + w;
          }
          bottom = top + h;
        }
      }
    }

    setCrop({
      x: Math.max(0, Math.min(1 - minW, left)),
      y: Math.max(0, Math.min(1 - minH, top)),
      w: Math.max(minW, Math.min(1, right - left)),
      h: Math.max(minH, Math.min(1, bottom - top)),
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleConfirmStep = async (useCrop: boolean) => {
    if (!dataUrl || isProcessing) return;
    setIsProcessing(true);
    try {
      const processed = await cropAndCompressImage(
        dataUrl,
        useCrop ? crop : null,
        1280,
        0.82,
        transform
      );
      const nextResults = [...resultsRef.current, processed];
      resultsRef.current = nextResults;

      if (currentIndex + 1 < files.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        await onComplete(nextResults);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const hasTransformChanges =
    transform.rotate90 !== 0 ||
    Math.abs(transform.straightenDeg) >= 0.1 ||
    transform.flipH;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-black/95 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 pt-safe text-white border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <Crop className="w-4 h-4 text-[#A4C6E9] shrink-0" />
          <h3 className="text-sm sm:text-base font-semibold truncate">
            Редактировать фото
            {files.length > 1 ? ` (${currentIndex + 1} из ${files.length})` : ''}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          {hasTransformChanges && (
            <button
              type="button"
              onClick={handleResetTransforms}
              className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white/85"
            >
              Сбросить
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white"
            aria-label="Отменить добавление фото"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Aspect Ratio Presets */}
      <div className="px-4 py-2 flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'free', label: 'Свободно' },
            { id: '1:1', label: '1:1' },
            { id: '4:3', label: '4:3' },
            { id: '3:4', label: '3:4' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleSelectAspect(opt.id)}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              aspectPreset === opt.id
                ? 'bg-[#838BCC] text-[#FEFDF9]'
                : 'bg-white/12 text-white/80 hover:bg-white/20'
            }`}
          >
            {opt.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => {
            setAspectPreset('free');
            setCrop({ x: 0, y: 0, w: 1, h: 1 });
          }}
          className="min-h-[34px] px-2.5 rounded-xl bg-white/12 text-white/80 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          title="Выделить всё фото"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Всё</span>
        </button>
      </div>

      {/* Interactive Crop Stage */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden"
        style={{ touchAction: 'none' }}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {loadedImg && baseSize ? (
          <div
            className="relative overflow-hidden rounded-lg bg-black shadow-2xl"
            style={{ width: `${renderW}px`, height: `${renderH}px`, touchAction: 'none' }}
          >
            <canvas
              ref={canvasRef}
              style={{ width: `${renderW}px`, height: `${renderH}px` }}
              className="block pointer-events-none select-none"
            />

            {/* Fine alignment grid when straightening */}
            {isStraightening && (
              <div className="absolute inset-0 pointer-events-none">
                {[1, 2, 3, 4, 5].map((n) => (
                  <React.Fragment key={n}>
                    <div
                      style={{ left: `${(n / 6) * 100}%` }}
                      className={`absolute top-0 bottom-0 w-px ${
                        n === 3 ? 'bg-[#A4C6E9]/70' : 'bg-white/25'
                      }`}
                    />
                    <div
                      style={{ top: `${(n / 6) * 100}%` }}
                      className={`absolute left-0 right-0 h-px ${
                        n === 3 ? 'bg-[#A4C6E9]/70' : 'bg-white/25'
                      }`}
                    />
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* Crop Selection Rectangle + Scrim */}
            <div
              onPointerDown={(e) => startDrag('move', e)}
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
                touchAction: 'none',
              }}
              className="absolute border-2 border-white cursor-move"
            >
              {/* Rule-of-thirds grid */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
                <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
                <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
                <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
              </div>

              {/* Corner Handles (with generous touch hitboxes) */}
              <div
                onPointerDown={(e) => startDrag('nw', e)}
                style={{ touchAction: 'none' }}
                className="absolute -top-4 -left-4 w-9 h-9 flex items-center justify-center cursor-nwse-resize"
              >
                <span className="w-4 h-4 border-t-[3px] border-l-[3px] border-[#A4C6E9] rounded-tl-sm" />
              </div>
              <div
                onPointerDown={(e) => startDrag('ne', e)}
                style={{ touchAction: 'none' }}
                className="absolute -top-4 -right-4 w-9 h-9 flex items-center justify-center cursor-nesw-resize"
              >
                <span className="w-4 h-4 border-t-[3px] border-r-[3px] border-[#A4C6E9] rounded-tr-sm" />
              </div>
              <div
                onPointerDown={(e) => startDrag('sw', e)}
                style={{ touchAction: 'none' }}
                className="absolute -bottom-4 -left-4 w-9 h-9 flex items-center justify-center cursor-nesw-resize"
              >
                <span className="w-4 h-4 border-b-[3px] border-l-[3px] border-[#A4C6E9] rounded-bl-sm" />
              </div>
              <div
                onPointerDown={(e) => startDrag('se', e)}
                style={{ touchAction: 'none' }}
                className="absolute -bottom-4 -right-4 w-9 h-9 flex items-center justify-center cursor-nwse-resize"
              >
                <span className="w-4 h-4 border-b-[3px] border-r-[3px] border-[#A4C6E9] rounded-br-sm" />
              </div>

              {/* Edge Handles */}
              <div
                onPointerDown={(e) => startDrag('n', e)}
                style={{ touchAction: 'none' }}
                className="absolute -top-3 left-6 right-6 h-6 flex items-center justify-center cursor-ns-resize"
              >
                <span className="w-8 h-1 rounded-full bg-white/85" />
              </div>
              <div
                onPointerDown={(e) => startDrag('s', e)}
                style={{ touchAction: 'none' }}
                className="absolute -bottom-3 left-6 right-6 h-6 flex items-center justify-center cursor-ns-resize"
              >
                <span className="w-8 h-1 rounded-full bg-white/85" />
              </div>
              <div
                onPointerDown={(e) => startDrag('w', e)}
                style={{ touchAction: 'none' }}
                className="absolute -left-3 top-6 bottom-6 w-6 flex items-center justify-center cursor-ew-resize"
              >
                <span className="h-8 w-1 rounded-full bg-white/85" />
              </div>
              <div
                onPointerDown={(e) => startDrag('e', e)}
                style={{ touchAction: 'none' }}
                className="absolute -right-3 top-6 bottom-6 w-6 flex items-center justify-center cursor-ew-resize"
              >
                <span className="h-8 w-1 rounded-full bg-white/85" />
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-white/70">Загрузка фото…</div>
        )}
      </div>

      {/* Rotate, Flip & Straighten Controls */}
      <div className="px-4 py-2.5 border-t border-white/10 bg-black/70 space-y-2">
        <div className="flex items-center justify-between gap-2 max-w-md mx-auto">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!loadedImg}
              onClick={() => handleRotate90(270)}
              className="min-h-[38px] px-2.5 rounded-xl bg-white/12 hover:bg-white/22 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
              aria-label="Повернуть на 90° влево"
              title="Повернуть влево"
            >
              <RotateCcw className="w-4 h-4" />
              <span>-90°</span>
            </button>
            <button
              type="button"
              disabled={!loadedImg}
              onClick={() => handleRotate90(90)}
              className="min-h-[38px] px-2.5 rounded-xl bg-white/12 hover:bg-white/22 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
              aria-label="Повернуть на 90° вправо"
              title="Повернуть вправо"
            >
              <RotateCw className="w-4 h-4" />
              <span>+90°</span>
            </button>
            <button
              type="button"
              disabled={!loadedImg}
              onClick={handleFlipH}
              className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 transition-colors ${
                transform.flipH
                  ? 'bg-[#838BCC] text-white'
                  : 'bg-white/12 hover:bg-white/22 text-white'
              }`}
              aria-label="Отразить по горизонтали"
              title="Отразить по горизонтали"
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span>Зеркало</span>
            </button>
          </div>

          <button
            type="button"
            disabled={Math.abs(transform.straightenDeg) < 0.05}
            onClick={() => setTransform((prev) => ({ ...prev, straightenDeg: 0 }))}
            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
              Math.abs(transform.straightenDeg) >= 0.05
                ? 'bg-[#838BCC]/35 text-[#A4C6E9] hover:bg-[#838BCC]/55'
                : 'text-white/55'
            }`}
            title="Сбросить наклон"
          >
            {formatStraightenAngle(transform.straightenDeg)}
          </button>
        </div>

        <div className="flex items-center gap-2.5 max-w-md mx-auto">
          <span className="text-[11px] text-white/60 whitespace-nowrap shrink-0">
            Выровнять
          </span>
          <input
            type="range"
            min={-45}
            max={45}
            step={0.5}
            value={transform.straightenDeg}
            disabled={!loadedImg}
            onPointerDown={() => setIsStraightening(true)}
            onPointerUp={() => setIsStraightening(false)}
            onPointerCancel={() => setIsStraightening(false)}
            onBlur={() => setIsStraightening(false)}
            onChange={(e) =>
              setTransform((prev) => ({
                ...prev,
                straightenDeg: Number(e.target.value),
              }))
            }
            aria-label="Выровнять угол фото"
            className="flex-1 accent-[#838BCC] h-2 cursor-pointer"
          />
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-4 py-3 pb-safe border-t border-white/10 grid grid-cols-2 gap-2.5 bg-black/85">
        <button
          type="button"
          disabled={!dataUrl || isProcessing}
          onClick={() => void handleConfirmStep(false)}
          className="min-h-[46px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold disabled:opacity-45"
        >
          Без обрезки
        </button>
        <button
          type="button"
          disabled={!dataUrl || isProcessing}
          onClick={() => void handleConfirmStep(true)}
          className="min-h-[46px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          <Check className="w-4 h-4" />
          <span>{isProcessing ? 'Обработка…' : 'Обрезать'}</span>
        </button>
      </div>
    </div>
  );
};
