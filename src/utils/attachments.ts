import { createId } from '../db/storage';
import { PurchaseAttachment } from '../types';
import { compressImageFile } from './image';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export async function readAttachmentFile(file: File): Promise<PurchaseAttachment> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`Файл «${file.name}» больше 15 МБ`);
  }

  if (file.type.startsWith('image/')) {
    const compressedDataUrl = await compressImageFile(file, 1400, 0.84);
    return {
      id: createId('att'),
      name: file.name || 'image.jpg',
      mimeType: 'image/jpeg',
      size: Math.round((compressedDataUrl.length * 3) / 4),
      dataUrl: compressedDataUrl,
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Не удалось прочитать файл «${file.name}»`));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Некорректный формат файла'));
      }
    };
    reader.readAsDataURL(file);
  });

  return {
    id: createId('att'),
    name: file.name || 'file',
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function openOrDownloadAttachment(
  att: PurchaseAttachment,
  onPreviewImage?: (dataUrl: string, title: string) => void
): void {
  if (att.mimeType.startsWith('image/') && onPreviewImage) {
    onPreviewImage(att.dataUrl, att.name);
    return;
  }

  const androidBridge = (
    window as unknown as {
      AndroidBridge?: {
        openFile?: (filename: string, mimeType: string, base64Content: string) => void;
      };
    }
  ).AndroidBridge;

  if (androidBridge?.openFile) {
    const commaIdx = att.dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? att.dataUrl.slice(commaIdx + 1) : att.dataUrl;
    androidBridge.openFile(att.name, att.mimeType || 'application/octet-stream', base64);
    return;
  }

  try {
    const [header, b64] = att.dataUrl.split(',');
    const mimeMatch = header?.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : att.mimeType || 'application/octet-stream';
    const binary = atob(b64 || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);

    if (mime === 'application/pdf' || mime.startsWith('text/')) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = att.name;
      link.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch {
    const link = document.createElement('a');
    link.href = att.dataUrl;
    link.download = att.name;
    link.click();
  }
}
