import * as XLSX from 'xlsx';
import { DEFAULT_TODO_LISTS } from '../db/storage';
import {
  AppSettings,
  Category,
  Currency,
  HospitalItem,
  HospitalItemStatus,
  HospitalListConfig,
  NoteItem,
  PurchaseItem,
  TodoItem,
} from '../types';
import { formatAgeLimit } from './age';
import { convertToRub, formatMoney } from './currency';
import { getItemPhotos } from './image';
import { formatShortDateLabel, getRecurrenceShortLabel } from './todoRecurrence';
import { calculateUnitPrice, formatCompactUnits, formatUnitPrice } from './units';

export type ExportScope =
  | 'planned'
  | 'actual'
  | 'todos'
  | 'notes'
  | `hospital:${string}`;

export interface ExportDataset {
  items: PurchaseItem[];
  todos: TodoItem[];
  hospitalItems: HospitalItem[];
  notes?: NoteItem[];
  settings: AppSettings;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function shareOrDownloadBinaryFile(
  filename: string,
  mimeType: string,
  bytes: Uint8Array
): Promise<'android' | 'webshare' | 'download'> {
  const androidBridge = (
    window as unknown as {
      AndroidBridge?: {
        shareFile?: (name: string, mime: string, base64: string) => void;
      };
    }
  ).AndroidBridge;

  if (androidBridge?.shareFile) {
    androidBridge.shareFile(filename, mimeType, uint8ToBase64(bytes));
    return 'android';
  }

  try {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const file = new File([buffer], filename, { type: mimeType });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title: filename });
      return 'webshare';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'webshare';
    }
  }

  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return 'download';
}

function buildPurchaseRows(
  items: PurchaseItem[],
  categories: Category[],
  currencies: Currency[]
) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const curMap = new Map(currencies.map((c) => [c.code, c]));

  return items.map((item) => {
    const cat = catMap.get(item.categoryId);
    const cur = curMap.get(item.currencyCode);
    const rub = convertToRub(item.price, item.currencyCode, currencies);
    const unitPrice = calculateUnitPrice(item.price, item.quantity);
    const ageText = formatAgeLimit(item.ageMonths, item.ageLabel);
    const unitsText = formatCompactUnits(item.quantity);

    return {
      item,
      categoryLabel: cat ? `${cat.emoji} ${cat.name}` : 'Без категории',
      priceLabel:
        item.price !== null && item.price > 0
          ? formatMoney(item.price, cur?.symbol || item.currencyCode)
          : '—',
      rubValue: rub !== null && rub > 0 ? Math.round(rub * 100) / 100 : null,
      unitPriceLabel:
        unitPrice !== null && cur ? formatUnitPrice(unitPrice, cur.symbol) : '',
      unitsText: unitsText || '',
      ageText: ageText || '',
      currencySymbol: cur?.symbol || item.currencyCode,
    };
  });
}

function sanitizeSheetName(name: string, usedNames: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Список';
  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = ` ${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

export function buildExcelBytes(
  scopes: ExportScope[],
  dataset: ExportDataset,
  options: { includeArchived?: boolean } = {}
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();
  const hospitalLists = dataset.settings.hospitalLists || [];

  for (const scope of scopes) {
    if (scope === 'planned' || scope === 'actual') {
      const filtered = dataset.items.filter((i) => {
        if (i.status !== scope) return false;
        if (scope === 'actual' && !options.includeArchived && i.archived) return false;
        return true;
      });
      const rows = buildPurchaseRows(
        filtered,
        dataset.settings.categories,
        dataset.settings.currencies
      );
      const aoa: (string | number)[][] = [
        [
          'Наименование',
          'Категория',
          'Цена',
          'Валюта',
          'В рублях (₽)',
          'Единиц',
          'Цена за ед.',
          'Размер',
          'Возраст',
          'Материал',
          'Назначение',
          'Бренд',
          'Магазин',
          'Оценка',
          ...(scope === 'actual' ? ['Статус'] : []),
          'Ссылка',
          'Примечание',
        ],
      ];

      for (const r of rows) {
        const it = r.item;
        aoa.push([
          it.title,
          r.categoryLabel,
          it.price !== null && it.price > 0 ? it.price : '',
          r.currencySymbol,
          r.rubValue !== null ? r.rubValue : '',
          r.unitsText,
          r.unitPriceLabel,
          it.size || '',
          r.ageText,
          it.material || '',
          it.purpose || '',
          it.brand || '',
          it.store || '',
          it.rating !== undefined ? it.rating : '',
          ...(scope === 'actual' ? [it.archived ? 'В архиве' : 'Актуально'] : []),
          it.link || '',
          it.note || '',
        ]);
      }

      const totalRub = rows.reduce((sum, r) => sum + (r.rubValue ?? 0), 0);
      if (totalRub > 0) {
        aoa.push([]);
        aoa.push(['Итого (₽):', '', '', '', Math.round(totalRub * 100) / 100]);
      }

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 28 },
        { wch: 18 },
        { wch: 11 },
        { wch: 8 },
        { wch: 14 },
        { wch: 10 },
        { wch: 13 },
        { wch: 10 },
        { wch: 13 },
        { wch: 14 },
        { wch: 18 },
        { wch: 14 },
        { wch: 16 },
        { wch: 8 },
        ...(scope === 'actual' ? [{ wch: 12 }] : []),
        { wch: 26 },
        { wch: 28 },
      ];
      const title = scope === 'planned' ? 'Планируемые' : 'Фактические';
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(title, usedSheetNames));
    } else if (scope === 'todos') {
      const todoLists = dataset.settings.todoLists?.length
        ? dataset.settings.todoLists
        : DEFAULT_TODO_LISTS;
      const listNameMap = new Map(todoLists.map((l) => [l.id, l.name]));
      const curMap = new Map(dataset.settings.currencies.map((c) => [c.code, c]));
      const filteredTodos = dataset.todos.filter((t) =>
        options.includeArchived ? true : !t.archived
      );

      const aoa: (string | number)[][] = [
        [
          'Статус',
          'Список',
          'Раздел',
          'Задача',
          'Дедлайн',
          'Дата выполнения',
          'Повтор',
          'План. стоимость',
          'Валюта (план)',
          'План в рублях (₽)',
          'Потрачено факт.',
          'Валюта (факт)',
          'Факт в рублях (₽)',
          'Архив',
          'Комментарий',
        ],
      ];

      let totalTodoPlannedRub = 0;
      let totalTodoActualRub = 0;
      for (const t of filteredTodos) {
        const listId = t.listId || todoLists[0]?.id || 'short';
        const listName = listNameMap.get(listId) || 'Краткосрочные';
        const curCode = t.currencyCode || 'RUB';
        const cur = curMap.get(curCode);
        const hasPrice = t.price !== null && t.price !== undefined && t.price > 0;
        const rub = hasPrice
          ? convertToRub(t.price ?? null, curCode, dataset.settings.currencies)
          : null;
        const rubVal = rub !== null && rub > 0 ? Math.round(rub * 100) / 100 : '';
        if (typeof rubVal === 'number') totalTodoPlannedRub += rubVal;

        const actualCurCode = t.actualCurrencyCode || curCode;
        const actualCur = curMap.get(actualCurCode);
        const hasActualPrice =
          t.actualPrice !== null && t.actualPrice !== undefined && t.actualPrice > 0;
        const actualRub = hasActualPrice
          ? convertToRub(t.actualPrice ?? null, actualCurCode, dataset.settings.currencies)
          : null;
        const actualRubVal =
          actualRub !== null && actualRub > 0 ? Math.round(actualRub * 100) / 100 : '';
        if (typeof actualRubVal === 'number') totalTodoActualRub += actualRubVal;

        aoa.push([
          t.done ? 'Выполнено' : 'Активно',
          listName,
          t.section?.trim() || 'Общее',
          t.text,
          t.deadline || '',
          t.completedAt || '',
          getRecurrenceShortLabel(t.recurrence) || '',
          hasPrice && t.price ? t.price : '',
          hasPrice ? cur?.symbol || curCode : '',
          rubVal,
          hasActualPrice && t.actualPrice ? t.actualPrice : '',
          hasActualPrice ? actualCur?.symbol || actualCurCode : '',
          actualRubVal,
          t.archived ? 'В архиве' : '',
          t.comment || '',
        ]);
      }

      if (totalTodoPlannedRub > 0 || totalTodoActualRub > 0) {
        aoa.push([]);
        aoa.push([
          'Итого (₽):',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          totalTodoPlannedRub > 0 ? Math.round(totalTodoPlannedRub * 100) / 100 : '',
          '',
          '',
          totalTodoActualRub > 0 ? Math.round(totalTodoActualRub * 100) / 100 : '',
        ]);
      }

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 12 },
        { wch: 18 },
        { wch: 20 },
        { wch: 36 },
        { wch: 13 },
        { wch: 15 },
        { wch: 14 },
        { wch: 14 },
        { wch: 10 },
        { wch: 15 },
        { wch: 14 },
        { wch: 10 },
        { wch: 15 },
        { wch: 11 },
        { wch: 26 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName('Список дел', usedSheetNames));
    } else if (scope === 'notes') {
      const notesList = dataset.notes || [];
      const aoa: string[][] = [['Закреплено', 'Заголовок', 'Текст', 'Обновлено']];
      for (const n of notesList) {
        aoa.push([
          n.pinned ? 'Да' : '',
          n.title || '',
          n.content || '',
          new Date(n.updatedAt).toLocaleDateString('ru-RU'),
        ]);
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 11 }, { wch: 28 }, { wch: 52 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName('Заметки', usedSheetNames));
    } else if (scope.startsWith('hospital:')) {
      const listId = scope.slice('hospital:'.length);
      const listMeta: HospitalListConfig | undefined = hospitalLists.find(
        (l) => l.id === listId
      );
      const listItems = dataset.hospitalItems
        .filter((h) => (h.country ?? 'russia') === listId)
        .sort((a, b) => a.order - b.order);

      const sectionOrder = dataset.settings.hospitalSections?.[listId] || [];
      const orderIdx = new Map(sectionOrder.map((sec, i) => [sec, i]));
      const sorted = [...listItems].sort((a, b) => {
        const idxA = orderIdx.get(a.category) ?? 9999;
        const idxB = orderIdx.get(b.category) ?? 9999;
        if (idxA !== idxB) return idxA - idxB;
        return a.order - b.order;
      });

      const aoa: string[][] = [
        ['Статус', 'Раздел', 'Пункт', 'Количество', 'Когда купить', 'Важность', 'Комментарий'],
      ];
      const statusLabels: Record<HospitalItemStatus, string> = {
        packed: 'Собрано',
        partial: 'Частично собрано',
        not_needed: 'Не требуется',
        none: 'Нет',
      };
      for (const h of sorted) {
        aoa.push([
          statusLabels[getHospitalStatus(h)],
          h.category,
          h.title,
          h.quantity || '',
          h.whenToBuy || '',
          h.importance || '',
          h.comment || '',
        ]);
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 10 },
        { wch: 24 },
        { wch: 32 },
        { wch: 12 },
        { wch: 18 },
        { wch: 18 },
        { wch: 28 },
      ];
      XLSX.utils.book_append_sheet(
        wb,
        ws,
        sanitizeSheetName(listMeta?.name || 'В роддом', usedSheetNames)
      );
    }
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

function getHospitalStatus(item: HospitalItem): HospitalItemStatus {
  if (
    item.status === 'partial' ||
    item.status === 'packed' ||
    item.status === 'not_needed' ||
    item.status === 'none'
  ) {
    return item.status;
  }
  return item.packed ? 'packed' : 'none';
}

// --- Pure Canvas A4 -> PDF Builder (Full Cyrillic & Emoji support, 100% offline) ---

const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 68;
const MARGIN_TOP = 72;
const MARGIN_BOTTOM = 76;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (res: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    const timer = window.setTimeout(() => done(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      done(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function drawRoundedThumbnail(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius = 8
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  ctx.save();
  traceRoundedRect(ctx, x, y, size, size, radius);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, size, size);

  const scale = Math.max(size / iw, size / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const dx = x + (size - drawW) / 2;
  const dy = y + (size - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  ctx.strokeStyle = '#B8AEE3';
  ctx.lineWidth = 1.5;
  traceRoundedRect(ctx, x, y, size, size, radius);
  ctx.stroke();
}

function drawHospitalCheckbox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  status: HospitalItemStatus
) {
  const size = 22;
  traceRoundedRect(ctx, x, y, size, size, 5);
  if (status === 'packed') {
    ctx.fillStyle = '#838BCC';
    ctx.fill();
    ctx.strokeStyle = '#FEFDF9';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 5.5, y + 11.5);
    ctx.lineTo(x + 9.5, y + 15.5);
    ctx.lineTo(x + 16.5, y + 6.5);
    ctx.stroke();
  } else if (status === 'partial') {
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 11);
    ctx.lineTo(x + 16, y + 11);
    ctx.stroke();
  } else if (status === 'not_needed') {
    ctx.fillStyle = '#F4F3F8';
    ctx.fill();
    ctx.strokeStyle = '#B8AEE3';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = '#8C90AB';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6);
    ctx.lineTo(x + 16, y + 16);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#B8AEE3';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function createPdfPageCanvas(pageNum: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FEFDF9';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle top bar accent
  ctx.fillStyle = '#838BCC';
  ctx.fillRect(0, 0, PAGE_W, 10);

  // Footer
  ctx.fillStyle = '#8C90AB';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Малыш', MARGIN_X, PAGE_H - 34);
  ctx.textAlign = 'right';
  ctx.fillText(`Стр. ${pageNum}`, PAGE_W - MARGIN_X, PAGE_H - 34);
  ctx.textAlign = 'left';

  return { canvas, ctx };
}

function assembleJpegPagesToPdf(jpegPages: Uint8Array[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteOffset += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const offsets: number[] = [0]; // index 0 = free obj
  const pageCount = jpegPages.length;
  // Obj 1: Catalog
  // Obj 2: Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   imageObj = 5 + i * 3

  const pageObjIds = jpegPages.map((_, i) => 3 + i * 3);

  offsets[1] = byteOffset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteOffset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  jpegPages.forEach((jpegBytes, i) => {
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imageId = 5 + i * 3;

    // A4 in points: 595.28 x 841.89
    const wPt = '595.28';
    const hPt = '841.89';

    offsets[pageId] = byteOffset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    const streamCmd = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentId] = byteOffset;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
    );

    offsets[imageId] = byteOffset;
    pushStr(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = byteOffset;
  const totalObjs = 2 + pageCount * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjs; id += 1) {
    const off = String(offsets[id] ?? 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}

export async function buildPdfBytes(
  scopes: ExportScope[],
  dataset: ExportDataset,
  options: { includeArchived?: boolean } = {}
): Promise<Uint8Array> {
  const purchaseMap = new Map(dataset.items.map((i) => [i.id, i]));
  const imageSrcsToLoad = new Set<string>();

  for (const scope of scopes) {
    if (scope === 'planned' || scope === 'actual') {
      for (const item of dataset.items) {
        if (item.status !== scope) continue;
        if (scope === 'actual' && !options.includeArchived && item.archived) continue;
        const cover = getItemPhotos(item)[0];
        if (cover) imageSrcsToLoad.add(cover);
      }
    } else if (scope.startsWith('hospital:')) {
      const listId = scope.slice('hospital:'.length);
      for (const h of dataset.hospitalItems) {
        if ((h.country ?? 'russia') !== listId) continue;
        for (const pid of h.linkedPurchaseIds || []) {
          const p = purchaseMap.get(pid);
          const cover = p ? getItemPhotos(p)[0] : undefined;
          if (cover) {
            imageSrcsToLoad.add(cover);
            break;
          }
        }
      }
    }
  }

  const loadedImages = new Map<string, HTMLImageElement>();
  if (imageSrcsToLoad.size > 0) {
    const entries = await Promise.all(
      Array.from(imageSrcsToLoad).map(async (src) => [src, await loadImage(src)] as const)
    );
    for (const [src, img] of entries) {
      if (img) loadedImages.set(src, img);
    }
  }

  const pages: HTMLCanvasElement[] = [];
  let pageNum = 1;
  let page = createPdfPageCanvas(pageNum);
  pages.push(page.canvas);
  let y = MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE_H - MARGIN_BOTTOM) {
      pageNum += 1;
      page = createPdfPageCanvas(pageNum);
      pages.push(page.canvas);
      y = MARGIN_TOP;
    }
  };

  const drawMainHeader = (title: string, subtitle?: string) => {
    ensureSpace(88);
    const { ctx } = page;
    ctx.fillStyle = '#232642';
    ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(title, MARGIN_X, y + 32);
    y += 44;
    if (subtitle) {
      ctx.fillStyle = '#5D6182';
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(subtitle, MARGIN_X, y + 18);
      y += 30;
    }
    ctx.strokeStyle = '#B8AEE3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y + 6);
    ctx.lineTo(PAGE_W - MARGIN_X, y + 6);
    ctx.stroke();
    y += 26;
  };

  const dateLabel = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const hospitalLists = dataset.settings.hospitalLists || [];

  scopes.forEach((scope, scopeIdx) => {
    if (scopeIdx > 0) {
      ensureSpace(140);
      y += 18;
    }

    if (scope === 'planned' || scope === 'actual') {
      const filtered = dataset.items.filter((i) => {
        if (i.status !== scope) return false;
        if (scope === 'actual' && !options.includeArchived && i.archived) return false;
        return true;
      });
      const rows = buildPurchaseRows(
        filtered,
        dataset.settings.categories,
        dataset.settings.currencies
      );
      const totalRub = rows.reduce((sum, r) => sum + (r.rubValue ?? 0), 0);
      const heading = scope === 'planned' ? 'Планируемые покупки' : 'Фактические покупки';
      const subParts = [`${rows.length} шт`, dateLabel];
      if (totalRub > 0) subParts.push(`Итого: ${formatMoney(totalRub, '₽')}`);
      drawMainHeader(heading, subParts.join(' · '));

      if (rows.length === 0) {
        ensureSpace(44);
        page.ctx.fillStyle = '#5D6182';
        page.ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
        page.ctx.fillText('Список пуст', MARGIN_X, y + 24);
        y += 44;
      } else {
        rows.forEach((r, idx) => {
          const it = r.item;
          const details: string[] = [r.categoryLabel];
          if (r.unitsText) details.push(r.unitsText);
          if (r.unitPriceLabel) details.push(`${r.unitPriceLabel}/ед`);
          if (it.size?.trim()) details.push(`размер ${it.size.trim()}`);
          if (r.ageText) details.push(r.ageText);
          if (it.material?.trim()) details.push(it.material.trim());
          if (it.purpose?.trim()) details.push(it.purpose.trim());
          if (it.brand?.trim()) details.push(it.brand.trim());
          if (it.store?.trim()) details.push(it.store.trim());
          if (it.rating !== undefined && it.rating >= 1) details.push(`★ ${it.rating}`);
          if (it.archived) details.push('Архив');

          const coverSrc = getItemPhotos(it)[0];
          const thumbImg = coverSrc ? loadedImages.get(coverSrc) ?? null : null;
          const hasPrice = it.price !== null && it.price > 0;
          const thumbSize = 56;
          const priceColW = hasPrice ? 200 : 0;
          const rightColW =
            priceColW + (thumbImg ? thumbSize + (hasPrice ? 14 : 0) : 0) + (hasPrice || thumbImg ? 18 : 0);
          const textColW = CONTENT_W - rightColW;

          page.ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
          const titleLines = wrapCanvasText(page.ctx, `${idx + 1}. ${it.title}`, textColW);
          page.ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
          const detailLines = details.length
            ? wrapCanvasText(page.ctx, details.join(' · '), textColW)
            : [];
          const noteLines = it.note?.trim()
            ? wrapCanvasText(page.ctx, `Заметка: ${it.note.trim()}`, textColW)
            : [];
          const linkLines = it.link?.trim()
            ? wrapCanvasText(page.ctx, it.link.trim(), textColW)
            : [];

          const textHeight =
            20 +
            titleLines.length * 31 +
            (detailLines.length ? detailLines.length * 25 + 6 : 0) +
            (noteLines.length ? noteLines.length * 25 + 6 : 0) +
            (linkLines.length ? linkLines.length * 24 + 4 : 0) +
            16;
          const rowHeight = Math.max(textHeight, thumbImg ? thumbSize + 28 : 0);

          ensureSpace(rowHeight);
          const { ctx } = page;

          if (idx % 2 === 0) {
            ctx.fillStyle = '#F6F7FC';
            ctx.fillRect(MARGIN_X - 10, y, CONTENT_W + 20, rowHeight - 6);
          }

          let cy = y + 28;
          ctx.fillStyle = '#232642';
          ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
          for (const line of titleLines) {
            ctx.fillText(line, MARGIN_X, cy);
            cy += 31;
          }

          // Small square thumbnail directly left of price
          if (thumbImg) {
            const thumbX = hasPrice
              ? PAGE_W - MARGIN_X - priceColW - thumbSize - 12
              : PAGE_W - MARGIN_X - thumbSize;
            const thumbY = y + 11;
            drawRoundedThumbnail(ctx, thumbImg, thumbX, thumbY, thumbSize, 8);
          }

          // Price on the right
          if (hasPrice) {
            ctx.textAlign = 'right';
            ctx.fillStyle = '#232642';
            ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.fillText(r.priceLabel, PAGE_W - MARGIN_X, y + 28);
            if (it.currencyCode !== 'RUB' && r.rubValue !== null) {
              ctx.fillStyle = '#5D6182';
              ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
              ctx.fillText(`≈ ${formatMoney(r.rubValue, '₽')}`, PAGE_W - MARGIN_X, y + 54);
            }
            ctx.textAlign = 'left';
          }

          if (detailLines.length > 0) {
            cy += 4;
            ctx.fillStyle = '#5D6182';
            ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
            for (const line of detailLines) {
              ctx.fillText(line, MARGIN_X + 18, cy);
              cy += 25;
            }
          }

          if (noteLines.length > 0) {
            cy += 4;
            ctx.fillStyle = '#3C4063';
            ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
            for (const line of noteLines) {
              ctx.fillText(line, MARGIN_X + 18, cy);
              cy += 25;
            }
          }

          if (linkLines.length > 0) {
            cy += 2;
            ctx.fillStyle = '#6E76BF';
            ctx.font = '400 18px "Plus Jakarta Sans", system-ui, sans-serif';
            for (const line of linkLines) {
              ctx.fillText(line, MARGIN_X + 18, cy);
              cy += 24;
            }
          }

          y += rowHeight;
        });
      }
    } else if (scope === 'todos') {
      const todoLists = dataset.settings.todoLists?.length
        ? dataset.settings.todoLists
        : DEFAULT_TODO_LISTS;
      const curMap = new Map(dataset.settings.currencies.map((c) => [c.code, c]));
      const filteredTodos = dataset.todos.filter((t) =>
        options.includeArchived ? true : !t.archived
      );
      const doneCount = filteredTodos.filter((t) => t.done).length;
      const totalTodoRub = filteredTodos.reduce((sum, t) => {
        const rub = convertToRub(
          t.price ?? null,
          t.currencyCode || 'RUB',
          dataset.settings.currencies
        );
        return sum + (rub ?? 0);
      }, 0);
      const totalTodoActualRub = filteredTodos.reduce((sum, t) => {
        const rub = convertToRub(
          t.actualPrice ?? null,
          t.actualCurrencyCode || t.currencyCode || 'RUB',
          dataset.settings.currencies
        );
        return sum + (rub ?? 0);
      }, 0);

      const subParts = [
        `Всего: ${filteredTodos.length}`,
        `Выполнено: ${doneCount}`,
        dateLabel,
      ];
      if (totalTodoActualRub > 0) {
        subParts.push(`Факт: ${formatMoney(totalTodoActualRub, '₽')}`);
      }
      if (totalTodoRub > 0) {
        subParts.push(`План: ${formatMoney(totalTodoRub, '₽')}`);
      }

      drawMainHeader('Список дел', subParts.join(' · '));

      if (filteredTodos.length === 0) {
        ensureSpace(44);
        page.ctx.fillStyle = '#5D6182';
        page.ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
        page.ctx.fillText('Задач пока нет', MARGIN_X, y + 24);
        y += 44;
      } else {
        const fallbackListId = todoLists[0]?.id || 'short';
        for (const list of todoLists) {
          const itemsInList = filteredTodos.filter(
            (t) => (t.listId || fallbackListId) === list.id
          );
          if (itemsInList.length === 0) continue;

          ensureSpace(58);
          page.ctx.fillStyle = '#232642';
          page.ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
          page.ctx.fillText(list.name, MARGIN_X, y + 26);
          y += 38;

          const secOrder = [...(dataset.settings.todoSections?.[list.id] || [])];
          const seenSecs = new Set(secOrder);
          for (const t of itemsInList) {
            const sec = t.section?.trim() || 'Общее';
            if (!seenSecs.has(sec)) {
              seenSecs.add(sec);
              secOrder.push(sec);
            }
          }

          for (const sec of secOrder) {
            const secItems = itemsInList.filter(
              (t) => (t.section?.trim() || 'Общее') === sec
            );
            if (secItems.length === 0) continue;

            ensureSpace(58);
            const { ctx } = page;
            ctx.fillStyle = '#DFF8FA';
            ctx.fillRect(MARGIN_X - 10, y, CONTENT_W + 20, 42);
            ctx.fillStyle = '#232642';
            ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.fillText(sec, MARGIN_X + 4, y + 29);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#5D6182';
            ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
            const secDone = secItems.filter((t) => t.done).length;
            ctx.fillText(`${secDone}/${secItems.length}`, PAGE_W - MARGIN_X - 4, y + 29);
            ctx.textAlign = 'left';
            y += 50;

            for (const todo of secItems) {
              const curCode = todo.currencyCode || 'RUB';
              const cur = curMap.get(curCode);
              const hasPrice =
                todo.price !== null && todo.price !== undefined && todo.price > 0;
              const actualCurCode = todo.actualCurrencyCode || curCode;
              const actualCur = curMap.get(actualCurCode);
              const hasActualPrice =
                todo.actualPrice !== null &&
                todo.actualPrice !== undefined &&
                todo.actualPrice > 0;

              const displayPrice = hasActualPrice
                ? todo.actualPrice!
                : hasPrice
                  ? todo.price!
                  : null;
              const displayCur = hasActualPrice ? actualCur : cur;
              const displayCode = hasActualPrice ? actualCurCode : curCode;
              const rub =
                displayPrice !== null
                  ? convertToRub(displayPrice, displayCode, dataset.settings.currencies)
                  : null;
              const hasAnyPrice = displayPrice !== null;
              const priceColW = hasAnyPrice ? 210 : 0;
              const textWidth = CONTENT_W - 56 - (hasAnyPrice ? priceColW + 14 : 0);

              const recLabel = getRecurrenceShortLabel(todo.recurrence);
              const metaParts: string[] = [];
              if (todo.deadline?.trim()) metaParts.push(`до ${todo.deadline.trim()}`);
              if (todo.done && todo.completedAt?.trim()) {
                metaParts.push(`выполн. ${formatShortDateLabel(todo.completedAt.trim())}`);
              }
              if (recLabel) metaParts.push(recLabel);
              if (todo.archived) metaParts.push('Архив');
              if (todo.comment?.trim()) metaParts.push(todo.comment.trim());

              page.ctx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
              const titleLines = wrapCanvasText(page.ctx, todo.text, textWidth);
              page.ctx.font = '400 19px "Plus Jakarta Sans", system-ui, sans-serif';
              const metaLines = metaParts.length
                ? wrapCanvasText(page.ctx, metaParts.join(' · '), textWidth)
                : [];

              const hRow = Math.max(
                14 +
                  titleLines.length * 29 +
                  (metaLines.length ? metaLines.length * 24 + 4 : 0) +
                  10,
                hasAnyPrice ? 66 : 48
              );
              ensureSpace(hRow);
              const rCtx = page.ctx;

              drawHospitalCheckbox(rCtx, MARGIN_X + 4, y + 9, todo.done ? 'packed' : 'none');

              if (hasAnyPrice && displayPrice !== null) {
                rCtx.textAlign = 'right';
                rCtx.fillStyle = '#232642';
                rCtx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
                const prefix = hasActualPrice ? 'факт ' : '';
                rCtx.fillText(
                  `${prefix}${formatMoney(displayPrice, displayCur?.symbol || displayCode)}`,
                  PAGE_W - MARGIN_X,
                  y + 26
                );
                if (hasActualPrice && hasPrice && todo.price) {
                  rCtx.fillStyle = '#5D6182';
                  rCtx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
                  rCtx.fillText(
                    `план ${formatMoney(todo.price, cur?.symbol || curCode)}`,
                    PAGE_W - MARGIN_X,
                    y + 50
                  );
                } else if (displayCode !== 'RUB' && rub !== null && rub > 0) {
                  rCtx.fillStyle = '#5D6182';
                  rCtx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
                  rCtx.fillText(`≈ ${formatMoney(rub, '₽')}`, PAGE_W - MARGIN_X, y + 50);
                }
                rCtx.textAlign = 'left';
              }

              rCtx.fillStyle = todo.done ? '#7A7E9E' : '#232642';
              rCtx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
              let cy = y + 26;
              for (const line of titleLines) {
                rCtx.fillText(line, MARGIN_X + 42, cy);
                cy += 29;
              }

              if (metaLines.length > 0) {
                cy += 2;
                rCtx.fillStyle = '#5D6182';
                rCtx.font = '400 19px "Plus Jakarta Sans", system-ui, sans-serif';
                for (const line of metaLines) {
                  rCtx.fillText(line, MARGIN_X + 42, cy);
                  cy += 24;
                }
              }

              y += hRow;
            }
            y += 10;
          }
          y += 8;
        }
      }
    } else if (scope === 'notes') {
      const notesList = [...(dataset.notes || [])].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
      drawMainHeader('Заметки', `Всего: ${notesList.length} · ${dateLabel}`);
      if (notesList.length === 0) {
        ensureSpace(44);
        page.ctx.fillStyle = '#5D6182';
        page.ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
        page.ctx.fillText('Заметок пока нет', MARGIN_X, y + 24);
        y += 44;
      } else {
        notesList.forEach((n, idx) => {
          const title = `${idx + 1}. ${n.title.trim() || 'Без названия'}${n.pinned ? ' (закреплено)' : ''}`;
          page.ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
          const titleLines = wrapCanvasText(page.ctx, title, CONTENT_W);
          page.ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
          const bodyParagraphs = (n.content || '').split('\n');
          const bodyLines: string[] = [];
          for (const para of bodyParagraphs) {
            if (!para.trim()) {
              bodyLines.push('');
            } else {
              bodyLines.push(...wrapCanvasText(page.ctx, para, CONTENT_W - 18));
            }
          }
          const hRow = 20 + titleLines.length * 30 + bodyLines.length * 26 + 18;
          ensureSpace(hRow);
          const { ctx } = page;
          if (idx % 2 === 0) {
            ctx.fillStyle = '#F6F7FC';
            ctx.fillRect(MARGIN_X - 10, y, CONTENT_W + 20, hRow - 6);
          }
          let cy = y + 28;
          ctx.fillStyle = '#232642';
          ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
          for (const line of titleLines) {
            ctx.fillText(line, MARGIN_X, cy);
            cy += 30;
          }
          if (bodyLines.length > 0) {
            cy += 4;
            ctx.fillStyle = '#5D6182';
            ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
            for (const line of bodyLines) {
              if (line) ctx.fillText(line, MARGIN_X + 18, cy);
              cy += 26;
            }
          }
          y += hRow;
        });
      }
    } else if (scope.startsWith('hospital:')) {
      const listId = scope.slice('hospital:'.length);
      const listMeta = hospitalLists.find((l) => l.id === listId);
      const listItems = dataset.hospitalItems
        .filter((h) => (h.country ?? 'russia') === listId)
        .sort((a, b) => a.order - b.order);

      const packedCount = listItems.filter((i) => getHospitalStatus(i) === 'packed').length;
      drawMainHeader(
        listMeta?.name || 'В роддом',
        `Собрано ${packedCount} из ${listItems.length} · ${dateLabel}`
      );

      const sectionOrder = [...(dataset.settings.hospitalSections?.[listId] || [])];
      const seen = new Set(sectionOrder);
      for (const h of listItems) {
        if (h.category && !seen.has(h.category)) {
          seen.add(h.category);
          sectionOrder.push(h.category);
        }
      }

      if (listItems.length === 0) {
        ensureSpace(44);
        page.ctx.fillStyle = '#5D6182';
        page.ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
        page.ctx.fillText('Список пуст', MARGIN_X, y + 24);
        y += 44;
      } else {
        for (const sec of sectionOrder) {
          const secItems = listItems.filter((h) => h.category === sec);
          if (secItems.length === 0) continue;

          ensureSpace(64);
          const { ctx } = page;
          ctx.fillStyle = '#E5F0FA';
          ctx.fillRect(MARGIN_X - 10, y, CONTENT_W + 20, 44);
          ctx.fillStyle = '#232642';
          ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(sec, MARGIN_X + 4, y + 30);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#5D6182';
          ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
          const secDone = secItems.filter((i) => getHospitalStatus(i) === 'packed').length;
          ctx.fillText(`${secDone}/${secItems.length}`, PAGE_W - MARGIN_X - 4, y + 30);
          ctx.textAlign = 'left';
          y += 52;

          for (const h of secItems) {
            const st = getHospitalStatus(h);
            const notes = [h.quantity, h.whenToBuy, h.importance, h.comment]
              .map((s) => s?.trim())
              .filter(Boolean)
              .join(' · ');

            let linkedImg: HTMLImageElement | null = null;
            for (const pid of h.linkedPurchaseIds || []) {
              const p = purchaseMap.get(pid);
              const cover = p ? getItemPhotos(p)[0] : undefined;
              const loaded = cover ? loadedImages.get(cover) : undefined;
              if (loaded) {
                linkedImg = loaded;
                break;
              }
            }

            const hospThumbSize = 44;
            const textWidth = CONTENT_W - 56 - (linkedImg ? hospThumbSize + 16 : 0);

            page.ctx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
            const titleLines = wrapCanvasText(page.ctx, h.title, textWidth);
            page.ctx.font = '400 19px "Plus Jakarta Sans", system-ui, sans-serif';
            const noteLines = notes ? wrapCanvasText(page.ctx, notes, textWidth) : [];
            const hasStatusCaption = st !== 'none';

            const textRowH =
              12 +
              titleLines.length * 29 +
              (hasStatusCaption ? 23 : 0) +
              (noteLines.length ? noteLines.length * 24 + 4 : 0) +
              10;
            const hRow = Math.max(textRowH, linkedImg ? hospThumbSize + 18 : 0);
            ensureSpace(hRow);
            const rCtx = page.ctx;

            drawHospitalCheckbox(rCtx, MARGIN_X + 4, y + 9, st);

            if (linkedImg) {
              drawRoundedThumbnail(
                rCtx,
                linkedImg,
                PAGE_W - MARGIN_X - hospThumbSize,
                y + 6,
                hospThumbSize,
                7
              );
            }

            rCtx.fillStyle =
              st === 'packed' || st === 'not_needed' ? '#7A7E9E' : '#232642';
            rCtx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
            let cy = y + 26;
            for (const line of titleLines) {
              rCtx.fillText(line, MARGIN_X + 42, cy);
              cy += 29;
            }

            if (hasStatusCaption) {
              rCtx.fillStyle =
                st === 'packed' ? '#059669' : st === 'partial' ? '#D97706' : '#8C90AB';
              rCtx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
              const statusText =
                st === 'packed'
                  ? 'Собрано'
                  : st === 'partial'
                    ? 'Частично собрано'
                    : 'Не требуется';
              rCtx.fillText(statusText, MARGIN_X + 42, cy);
              cy += 23;
            }

            if (noteLines.length > 0) {
              cy += 2;
              rCtx.fillStyle = '#5D6182';
              rCtx.font = '400 19px "Plus Jakarta Sans", system-ui, sans-serif';
              for (const line of noteLines) {
                rCtx.fillText(line, MARGIN_X + 42, cy);
                cy += 24;
              }
            }
            y += hRow;
          }
          y += 12;
        }
      }
    }
  });

  const jpegPages = pages.map((canvas) => {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const b64 = dataUrl.split(',')[1] || '';
    return base64ToUint8(b64);
  });

  return assembleJpegPagesToPdf(jpegPages);
}
