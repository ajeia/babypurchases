export interface NormalizedCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PhotoTransform {
  rotate90: 0 | 90 | 180 | 270;
  straightenDeg: number;
  flipH: boolean;
}

export const DEFAULT_PHOTO_TRANSFORM: PhotoTransform = {
  rotate90: 0,
  straightenDeg: 0,
  flipH: false,
};

export function getTransformedBaseSize(
  natW: number,
  natH: number,
  transform: PhotoTransform
): { w: number; h: number } {
  const isQuarter = transform.rotate90 === 90 || transform.rotate90 === 270;
  return {
    w: isQuarter ? natH : natW,
    h: isQuarter ? natW : natH,
  };
}

export function getStraightenAutoScale(
  baseW: number,
  baseH: number,
  straightenDeg: number
): number {
  if (!straightenDeg || baseW <= 0 || baseH <= 0) return 1;
  const rad = (straightenDeg * Math.PI) / 180;
  const aspectMax = Math.max(baseW / baseH, baseH / baseW);
  return Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)) * aspectMax;
}

export function drawTransformedPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  baseW: number,
  baseH: number,
  scale: number,
  transform: PhotoTransform
): void {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const autoScale = getStraightenAutoScale(baseW, baseH, transform.straightenDeg);

  ctx.save();
  ctx.translate((baseW * scale) / 2, (baseH * scale) / 2);
  if (transform.straightenDeg !== 0) {
    ctx.rotate((transform.straightenDeg * Math.PI) / 180);
    ctx.scale(autoScale, autoScale);
  }
  if (transform.flipH) {
    ctx.scale(-1, 1);
  }
  if (transform.rotate90 !== 0) {
    ctx.rotate((transform.rotate90 * Math.PI) / 180);
  }
  ctx.drawImage(
    img,
    (-natW * scale) / 2,
    (-natH * scale) / 2,
    natW * scale,
    natH * scale
  );
  ctx.restore();
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения'));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Некорректный формат файла'));
        return;
      }
      resolve(dataUrl);
    };
    reader.readAsDataURL(file);
  });
}

export function cropAndCompressImage(
  dataUrl: string,
  crop: NormalizedCrop | null,
  maxDimension = 1280,
  quality = 0.82,
  transform: PhotoTransform = DEFAULT_PHOTO_TRANSFORM
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Не удалось декодировать изображение'));
    img.onload = () => {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const { w: baseW, h: baseH } = getTransformedBaseSize(natW, natH, transform);

      const sx = crop ? Math.max(0, Math.min(baseW - 1, Math.round(crop.x * baseW))) : 0;
      const sy = crop ? Math.max(0, Math.min(baseH - 1, Math.round(crop.y * baseH))) : 0;
      const sw = crop
        ? Math.max(1, Math.min(baseW - sx, Math.round(crop.w * baseW)))
        : baseW;
      const sh = crop
        ? Math.max(1, Math.min(baseH - sy, Math.round(crop.h * baseH)))
        : baseH;

      const scale = Math.min(1, maxDimension / Math.max(sw, sh));
      const targetW = Math.max(1, Math.round(sw * scale));
      const targetH = Math.max(1, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.save();
      ctx.translate(-sx * scale, -sy * scale);
      drawTransformedPhoto(ctx, img, baseW, baseH, scale, transform);
      ctx.restore();

      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  });
}

export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  return cropAndCompressImage(dataUrl, null, maxDimension, quality);
}

export function sanitizeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getItemPhotos(item: { photoDataUrl?: string; photos?: string[] }): string[] {
  if (Array.isArray(item.photos) && item.photos.length > 0) {
    return item.photos.filter(Boolean);
  }
  if (item.photoDataUrl) {
    return [item.photoDataUrl];
  }
  return [];
}
