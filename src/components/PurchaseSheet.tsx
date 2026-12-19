import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Baby,
  Camera,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  Feather,
  FileText,
  Layers,
  Link2,
  Paperclip,
  Plus,
  Ruler,
  Star,
  StickyNote,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { sortSizeChart } from '../db/storage';
import {
  Category,
  Currency,
  PurchaseAttachment,
  PurchaseItem,
  PurchaseStatus,
  PurchaseUrgency,
  SizeChartEntry,
} from '../types';
import { AGE_PRESETS, formatAgeLimit, parseAgeInput } from '../utils/age';
import {
  formatFileSize,
  openOrDownloadAttachment,
  readAttachmentFile,
} from '../utils/attachments';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import { getItemPhotos, sanitizeExternalUrl } from '../utils/image';
import { calculateUnitPrice, formatUnitPrice, parseUnitCount } from '../utils/units';
import { useBackLayer } from '../utils/backNavigation';
import { ImageCropModal } from './ImageCropModal';

interface SuggestionInputProps {
  icon: React.ReactNode;
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  suggestions: string[];
  listId: string;
}

const SuggestionInput: React.FC<SuggestionInputProps> = ({
  icon,
  value,
  onChange,
  placeholder,
  suggestions,
}) => {
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredSuggestions = suggestions
    .filter((s) => {
      if (!value.trim()) return true;
      return (
        s.toLowerCase().includes(value.trim().toLowerCase()) &&
        s.toLowerCase() !== value.trim().toLowerCase()
      );
    })
    .slice(0, 8);

  return (
    <div ref={containerRef} className="relative scroll-mt-4 scroll-mb-12">
      {focused && filteredSuggestions.length > 0 && (
        <div className="mb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {filteredSuggestions.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(item);
                setFocused(false);
              }}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#FADCFE]/55 hover:bg-[#FADCFE]/85 text-xs font-medium text-[#232642] whitespace-nowrap shrink-0"
            >
              {item}
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        {icon}
        <input
          type="text"
          autoComplete="off"
          value={value}
          onFocus={() => {
            setFocused(true);
            window.setTimeout(() => {
              containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 220);
          }}
          onBlur={() => window.setTimeout(() => setFocused(false), 150)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] transition-colors"
        />
      </div>
    </div>
  );
};

interface PurchaseSheetProps {
  isOpen: boolean;
  initialItem: PurchaseItem | null;
  allItems?: PurchaseItem[];
  defaultStatus: PurchaseStatus;
  defaultCategoryId?: string;
  categories: Category[];
  currencies: Currency[];
  sizeChart: SizeChartEntry[];
  availableSizes: string[];
  availableMaterials: string[];
  availablePurposes: string[];
  availableBrands: string[];
  availableStores: string[];
  secondaryCurrencyForRub: string;
  onClose: () => void;
  onSave: (
    item: Omit<PurchaseItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<void>;
  onToggleArchive?: (item: PurchaseItem) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPreviewPhoto: (photos: string[], title: string, initialIndex?: number) => void;
}

export const PurchaseSheet: React.FC<PurchaseSheetProps> = ({
  isOpen,
  initialItem,
  allItems = [],
  defaultStatus,
  defaultCategoryId,
  categories,
  currencies,
  sizeChart,
  availableSizes,
  availableMaterials,
  availablePurposes,
  availableBrands,
  availableStores,
  secondaryCurrencyForRub,
  onClose,
  onSave,
  onToggleArchive,
  onDelete,
  onPreviewPhoto,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const autoFilledSizeRef = useRef<string | null>(null);
  const autoFilledAgeRef = useRef<string | null>(null);

  const [title, setTitle] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [currencyCode, setCurrencyCode] = useState('RUB');
  const [categoryId, setCategoryId] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [size, setSize] = useState('');
  const [quantity, setQuantity] = useState('');
  const [material, setMaterial] = useState('');
  const [purpose, setPurpose] = useState('');
  const [brand, setBrand] = useState('');
  const [store, setStore] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [rating, setRating] = useState<number | undefined>(undefined);
  const [attachments, setAttachments] = useState<PurchaseAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [status, setStatus] = useState<PurchaseStatus>(defaultStatus);
  const [urgency, setUrgency] = useState<PurchaseUrgency | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [cropFiles, setCropFiles] = useState<File[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Copy-from-existing search dropdown state (for new items)
  const [copyQuery, setCopyQuery] = useState('');
  const [isCopyDropdownOpen, setIsCopyDropdownOpen] = useState(false);
  const [copiedFromTitle, setCopiedFromTitle] = useState<string | null>(null);
  const copyContainerRef = useRef<HTMLDivElement>(null);

  useBackLayer(isOpen, onClose);
  useBackLayer(isOpen && isCopyDropdownOpen, () => setIsCopyDropdownOpen(false));
  useBackLayer(isOpen && confirmDelete, () => setConfirmDelete(false));

  useEffect(() => {
    if (!isCopyDropdownOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        copyContainerRef.current &&
        !copyContainerRef.current.contains(e.target as Node)
      ) {
        setIsCopyDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [isCopyDropdownOpen]);

  useEffect(() => {
    if (!isOpen) return;
    autoFilledSizeRef.current = null;
    autoFilledAgeRef.current = null;
    setConfirmDelete(false);
    setAttachmentError('');
    setCopyQuery('');
    setIsCopyDropdownOpen(false);
    setCopiedFromTitle(null);
    setCropFiles(null);
    if (initialItem) {
      setTitle(initialItem.title);
      setPriceInput(initialItem.price !== null ? String(initialItem.price) : '');
      setCurrencyCode(initialItem.currencyCode || 'RUB');
      setCategoryId(initialItem.categoryId || categories[0]?.id || '');
      setAgeInput(formatAgeLimit(initialItem.ageMonths, initialItem.ageLabel));
      setSize(initialItem.size || '');
      setQuantity(initialItem.quantity || '');
      setMaterial(initialItem.material || '');
      setPurpose(initialItem.purpose || '');
      setBrand(initialItem.brand || '');
      setStore(initialItem.store || '');
      setLink(initialItem.link || '');
      setNote(initialItem.note || '');
      setRating(initialItem.rating);
      setAttachments(initialItem.attachments || []);
      setPhotos(getItemPhotos(initialItem));
      setStatus(initialItem.status);
      setUrgency(initialItem.urgency);
    } else {
      setTitle('');
      setPriceInput('');
      setCurrencyCode('RUB');
      setCategoryId(defaultCategoryId || categories[0]?.id || '');
      setAgeInput('');
      setSize('');
      setQuantity('');
      setMaterial('');
      setPurpose('');
      setBrand('');
      setStore('');
      setLink('');
      setNote('');
      setRating(undefined);
      setAttachments([]);
      setPhotos([]);
      setStatus(defaultStatus);
      setUrgency(undefined);
    }
  }, [isOpen, initialItem, defaultStatus, defaultCategoryId, categories]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const currencyMap = useMemo(
    () => new Map(currencies.map((c) => [c.code, c])),
    [currencies]
  );

  const copyCandidates = useMemo(() => {
    const q = copyQuery.trim().toLowerCase();
    const sorted = [...allItems].sort((a, b) => b.createdAt - a.createdAt);
    if (!q) return sorted.slice(0, 25);
    return sorted
      .filter((item) => {
        const catName = categoryMap.get(item.categoryId)?.name || '';
        const hay = `${item.title} ${catName} ${item.brand || ''} ${item.store || ''} ${item.size || ''} ${item.material || ''} ${item.purpose || ''} ${item.ageLabel || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 25);
  }, [allItems, copyQuery, categoryMap]);

  if (!isOpen) return null;

  const handleCopyFromItem = (source: PurchaseItem) => {
    autoFilledSizeRef.current = null;
    autoFilledAgeRef.current = null;
    setTitle(source.title);
    setPriceInput(source.price !== null ? String(source.price) : '');
    setCurrencyCode(source.currencyCode || 'RUB');
    setCategoryId(source.categoryId || categories[0]?.id || '');
    setAgeInput(formatAgeLimit(source.ageMonths, source.ageLabel));
    setSize(source.size || '');
    setQuantity(source.quantity || '');
    setMaterial(source.material || '');
    setPurpose(source.purpose || '');
    setBrand(source.brand || '');
    setStore(source.store || '');
    setLink(source.link || '');
    setNote(source.note || '');
    setRating(source.rating);
    setAttachments(source.attachments ? source.attachments.map((a) => ({ ...a })) : []);
    setPhotos(getItemPhotos(source));
    setUrgency(source.urgency);
    setCopiedFromTitle(source.title);
    setCopyQuery(source.title);
    setIsCopyDropdownOpen(false);
  };

  const norm = (val: string) => val.trim().toLowerCase();
  const sortedSizeChart = sortSizeChart(sizeChart);
  const selectedCategoryObj = categories.find((c) => c.id === categoryId);
  const isClothesCategory =
    selectedCategoryObj?.id === 'cat_clothes' ||
    norm(selectedCategoryObj?.name || '') === 'одежда';

  const handleSizeChange = (nextSize: string) => {
    setSize(nextSize);
    autoFilledSizeRef.current = null;
    if (!isClothesCategory) return;

    const trimmed = nextSize.trim();
    if (!trimmed) {
      if (autoFilledAgeRef.current && norm(ageInput) === norm(autoFilledAgeRef.current)) {
        setAgeInput('');
      }
      autoFilledAgeRef.current = null;
      return;
    }

    const match = sortedSizeChart.find(
      (entry) => entry.size.trim() && norm(entry.size) === norm(trimmed)
    );
    if (match?.ageLabel.trim()) {
      const canOverwriteAge =
        !ageInput.trim() ||
        (autoFilledAgeRef.current !== null && norm(ageInput) === norm(autoFilledAgeRef.current));
      if (canOverwriteAge) {
        setAgeInput(match.ageLabel);
        autoFilledAgeRef.current = match.ageLabel;
      }
    }
  };

  const handleAgeChange = (nextAge: string) => {
    setAgeInput(nextAge);
    autoFilledAgeRef.current = null;
    if (!isClothesCategory) return;

    const trimmed = nextAge.trim();
    if (!trimmed) {
      if (autoFilledSizeRef.current && norm(size) === norm(autoFilledSizeRef.current)) {
        setSize('');
      }
      autoFilledSizeRef.current = null;
      return;
    }

    const match = sortedSizeChart.find(
      (entry) => entry.ageLabel.trim() && norm(entry.ageLabel) === norm(trimmed)
    );
    if (match?.size.trim()) {
      const canOverwriteSize =
        !size.trim() ||
        (autoFilledSizeRef.current !== null && norm(size) === norm(autoFilledSizeRef.current));
      if (canOverwriteSize) {
        setSize(match.size);
        autoFilledSizeRef.current = match.size;
      }
    }
  };

  const mergedSizeSuggestions = Array.from(
    new Set([...sortedSizeChart.map((e) => e.size.trim()).filter(Boolean), ...availableSizes])
  ).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));

  const mergedAgePresets = Array.from(
    new Set([
      ...sortedSizeChart.map((e) => e.ageLabel.trim()).filter(Boolean),
      ...AGE_PRESETS.map((p) => p.label),
    ])
  );

  const parsedPrice = priceInput.trim() === '' ? null : Number(priceInput.replace(',', '.'));
  const validPrice =
    parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null;

  const parsedAge = parseAgeInput(ageInput);

  const activeCurrency = currencies.find((c) => c.code === currencyCode) ?? {
    code: currencyCode,
    symbol: '₽',
    name: 'Рубль',
    rateToRub: 1,
  };

  const secondaryConversion =
    validPrice !== null && validPrice > 0
      ? getSecondaryConversion(validPrice, currencyCode, currencies, secondaryCurrencyForRub)
      : null;

  const parsedUnits = parseUnitCount(quantity);
  const unitPrice = calculateUnitPrice(validPrice, quantity);
  const secondaryUnitPrice =
    secondaryConversion && parsedUnits && parsedUnits > 0
      ? secondaryConversion.amount / parsedUnits
      : null;

  const safeLink = sanitizeExternalUrl(link);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setCropFiles(files);
  };

  const handleCropComplete = (croppedList: string[]) => {
    setCropFiles(null);
    if (croppedList.length > 0) {
      setPhotos((prev) => [...prev, ...croppedList]);
    }
  };

  const handleAttachmentsSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachmentError('');
    try {
      const added: PurchaseAttachment[] = [];
      for (const file of files) {
        const att = await readAttachmentFile(file);
        added.push(att);
      }
      setAttachments((prev) => [...prev, ...added]);
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Не удалось прикрепить файл');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async (overrideStatus?: PurchaseStatus) => {
    const finalStatus = overrideStatus ?? status;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setIsSaving(true);
    try {
      await onSave({
        id: initialItem?.id,
        createdAt: initialItem?.createdAt,
        purchasedAt:
          finalStatus === 'actual'
            ? initialItem?.purchasedAt ?? Date.now()
            : undefined,
        archived: finalStatus === 'actual' ? initialItem?.archived : undefined,
        archivedAt: finalStatus === 'actual' ? initialItem?.archivedAt : undefined,
        status: finalStatus,
        title: trimmedTitle,
        price: validPrice,
        currencyCode,
        categoryId: categoryId || categories[0]?.id || '',
        ageMonths: parsedAge.ageMonths,
        ageLabel: parsedAge.ageLabel,
        size: size.trim() || undefined,
        quantity: quantity.trim() || undefined,
        material: material.trim() || undefined,
        purpose: purpose.trim() || undefined,
        brand: brand.trim() || undefined,
        store: store.trim() || undefined,
        link: link.trim() || undefined,
        note: note.trim() || undefined,
        rating,
        urgency: finalStatus === 'planned' ? urgency : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        photoDataUrl: photos[0],
        photos: photos.length > 0 ? photos : undefined,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmedDelete = async () => {
    if (!initialItem) return;
    setIsSaving(true);
    try {
      await onDelete(initialItem.id);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const activeCategory = categories.find((c) => c.id === categoryId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle for mobile */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#B8AEE3]/35">
          <div className="flex items-center gap-1 p-1 bg-[#B8AEE3]/25 rounded-xl">
            <button
              type="button"
              onClick={() => setStatus('planned')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                status === 'planned'
                  ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                  : 'text-[#5D6182] hover:text-[#232642]'
              }`}
            >
              Планируется
            </button>
            <button
              type="button"
              onClick={() => setStatus('actual')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                status === 'actual'
                  ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                  : 'text-[#5D6182] hover:text-[#232642]'
              }`}
            >
              Покупка
            </button>
          </div>

          <div className="flex items-center gap-1">
            {initialItem && status === 'actual' && onToggleArchive && (
              <button
                type="button"
                onClick={async () => {
                  await onToggleArchive(initialItem);
                  onClose();
                }}
                title={initialItem.archived ? 'Вернуть из архива' : 'Перенести в архив'}
                aria-label={initialItem.archived ? 'Вернуть из архива' : 'Перенести в архив'}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                  initialItem.archived
                    ? 'bg-[#FADCFE]/60 text-[#838BCC]'
                    : 'text-[#5D6182] hover:bg-[#B8AEE3]/20 hover:text-[#232642]'
                }`}
              >
                {initialItem.archived ? (
                  <ArchiveRestore className="w-4 h-4" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
              </button>
            )}
            {initialItem && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-red-50 hover:text-red-600 transition-colors"
                aria-label="Удалить покупку"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
              aria-label="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Delete Confirmation Banner */}
        {confirmDelete && initialItem && (
          <div className="px-4 py-2.5 bg-red-50 border-b border-red-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-red-900 truncate">
              Точно удалить «{initialItem.title}»?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[36px] px-3 rounded-lg bg-white border border-red-200 text-xs font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmedDelete}
                className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {/* Copy from existing purchase searchable dropdown (new items only) */}
          {!initialItem && allItems.length > 0 && (
            <div ref={copyContainerRef} className="relative">
              <div className="relative">
                <Copy className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={copyQuery}
                  onFocus={() => setIsCopyDropdownOpen(true)}
                  onChange={(e) => {
                    setCopyQuery(e.target.value);
                    setIsCopyDropdownOpen(true);
                    setCopiedFromTitle(null);
                  }}
                  placeholder="Скопировать из существующей покупки…"
                  className="w-full min-h-[42px] pl-10 pr-16 py-2 rounded-xl bg-[#FADCFE]/20 border border-[#B8AEE3]/45 text-xs sm:text-sm text-[#232642] placeholder:text-[#5D6182]/70 focus:outline-none focus:border-[#838BCC]"
                />
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                  {copyQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setCopyQuery('');
                        setCopiedFromTitle(null);
                      }}
                      aria-label="Очистить поиск шаблона"
                      className="min-h-[34px] min-w-[30px] flex items-center justify-center text-[#5D6182] hover:text-[#232642]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsCopyDropdownOpen((prev) => !prev)}
                    aria-label="Открыть список покупок для копирования"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center text-[#5D6182] hover:text-[#232642]"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        isCopyDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {copiedFromTitle && !isCopyDropdownOpen && (
                <p className="mt-1 px-1 text-[11px] text-[#838BCC] font-medium truncate">
                  Скопировано: {copiedFromTitle} — отредактируйте нужные поля
                </p>
              )}

              {isCopyDropdownOpen && (
                <div className="mt-1.5 max-h-56 overflow-y-auto rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/60 shadow-xl divide-y divide-[#B8AEE3]/25 z-20">
                  {copyCandidates.length === 0 ? (
                    <div className="px-4 py-4 text-center text-xs text-[#5D6182]">
                      Подходящих покупок не найдено
                    </div>
                  ) : (
                    copyCandidates.map((cand) => {
                      const cover = getItemPhotos(cand)[0];
                      const cat = categoryMap.get(cand.categoryId);
                      const cur = currencyMap.get(cand.currencyCode);
                      const sub = [
                        cand.status === 'planned' ? 'План' : 'Покупка',
                        cand.size?.trim(),
                        cand.brand?.trim(),
                        cand.store?.trim(),
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => handleCopyFromItem(cand)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#FADCFE]/25 transition-colors"
                        >
                          <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#FADCFE]/45 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0">
                            {cover ? (
                              <img
                                src={cover}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-sm leading-none">{cat?.emoji || '🛍️'}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#232642] truncate">
                              {cand.title}
                            </div>
                            <div className="text-[11px] text-[#5D6182] truncate">{sub}</div>
                          </div>
                          {cand.price !== null && cand.price > 0 && cur && (
                            <span className="text-xs font-semibold text-[#232642] tabular-nums shrink-0">
                              {formatMoney(cand.price, cur.symbol)}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* Photo + Title Row + Carousel Strip */}
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={handlePhotoSelect}
              />
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (photos.length > 0) {
                      onPreviewPhoto(photos, title || 'Фото товара', 0);
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="w-16 h-16 rounded-2xl bg-[#FADCFE]/45 border border-[#B8AEE3]/45 overflow-hidden flex items-center justify-center active:scale-95 transition-transform"
                  aria-label={photos.length > 0 ? 'Открыть фото' : 'Прикрепить фото'}
                >
                  {photos[0] ? (
                    <img
                      src={photos[0]}
                      alt={title || 'Фото товара'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-0.5 text-[#5D6182]">
                      <Camera className="w-5 h-5 text-[#838BCC]" />
                      <span className="text-[10px] font-medium">Фото</span>
                    </div>
                  )}
                </button>
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#FEFDF9] border border-[#B8AEE3]/60 shadow-sm flex items-center justify-center text-[#232642]"
                    aria-label="Добавить ещё фото"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#838BCC]" />
                  </button>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Наименование товара"
                  autoFocus={!initialItem}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-[16px] font-medium text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] transition-colors"
                />
              </div>
            </div>

            {photos.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {photos.map((src, idx) => (
                  <div key={`${idx}-${src.slice(0, 24)}`} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreviewPhoto(photos, title || 'Фото товара', idx)}
                      className="w-14 h-14 rounded-xl overflow-hidden border border-[#B8AEE3]/50 block"
                      aria-label={`Открыть фото ${idx + 1}`}
                    >
                      <img
                        src={src}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-[#232642]/75 text-[9px] font-semibold text-white leading-tight">
                        1
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((_, pIdx) => pIdx !== idx))
                      }
                      aria-label={`Удалить фото ${idx + 1}`}
                      className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#232642]/80 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-14 h-14 rounded-xl border border-dashed border-[#B8AEE3] bg-[#FEFDF9] hover:bg-[#FADCFE]/25 flex flex-col items-center justify-center gap-0.5 text-[#5D6182] shrink-0"
                  aria-label="Добавить фото в карусель"
                >
                  <Plus className="w-4 h-4 text-[#838BCC]" />
                  <span className="text-[10px] font-medium">Ещё</span>
                </button>
              </div>
            )}
          </div>

          {/* Price + Currency + Live Conversion + Auto Unit Price */}
          <div className="rounded-2xl bg-[#FADCFE]/28 border border-[#B8AEE3]/45 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="Стоимость"
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-lg font-semibold tabular-nums text-[#232642] placeholder:text-sm placeholder:font-normal placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />

              {/* Currency Selector */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[55%]">
                {currencies.map((cur) => {
                  const selected = cur.code === currencyCode;
                  return (
                    <button
                      key={cur.code}
                      type="button"
                      onClick={() => setCurrencyCode(cur.code)}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9] shadow-xs'
                          : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/30'
                      }`}
                    >
                      {cur.symbol}
                    </button>
                  );
                })}
              </div>
            </div>

            {secondaryConversion && (
              <div className="flex items-center gap-2 px-1 text-sm text-[#5D6182]">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#838BCC] shrink-0" />
                <span className="tabular-nums font-semibold text-[#232642]">
                  {formatMoney(secondaryConversion.amount, secondaryConversion.currency.symbol)}
                </span>
                <span className="text-xs text-[#5D6182] truncate">
                  ({secondaryConversion.currency.name})
                </span>
              </div>
            )}

            {unitPrice !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FEFDF9]/85 border border-[#B8AEE3]/40 text-xs">
                <span className="font-medium text-[#5D6182]">Цена за ед.</span>
                <span className="font-semibold text-[#232642] tabular-nums">
                  {formatUnitPrice(unitPrice, activeCurrency.symbol)}
                  {secondaryUnitPrice !== null && secondaryConversion
                    ? ` · ≈ ${formatUnitPrice(
                        secondaryUnitPrice,
                        secondaryConversion.currency.symbol
                      )}`
                    : ''}
                </span>
              </div>
            )}
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9] shadow-xs'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                    }`}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
            {!activeCategory && categories.length === 0 && (
              <p className="text-xs text-[#5D6182]">Добавьте категории в настройках</p>
            )}
          </div>

          {/* When to Buy / Priority Clock (Planned purchases) */}
          {status === 'planned' && (
            <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#5D6182]">
                  Когда купить
                </span>
                {urgency && (
                  <button
                    type="button"
                    onClick={() => setUrgency(undefined)}
                    className="text-xs text-[#5D6182] hover:text-[#232642]"
                  >
                    Сбросить
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'soon' as PurchaseUrgency,
                      label: 'В ближайшее время',
                      iconClass: 'text-red-500',
                      activeClass: 'bg-red-50 border-red-300 text-red-700',
                    },
                    {
                      id: 'upcoming' as PurchaseUrgency,
                      label: 'Вскоре',
                      iconClass: 'text-amber-500',
                      activeClass: 'bg-amber-50 border-amber-300 text-amber-700',
                    },
                    {
                      id: 'later' as PurchaseUrgency,
                      label: 'В дальнейшем',
                      iconClass: 'text-emerald-600',
                      activeClass: 'bg-emerald-50 border-emerald-300 text-emerald-700',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = urgency === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setUrgency((prev) => (prev === opt.id ? undefined : opt.id))
                      }
                      className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-[11px] font-semibold leading-tight flex flex-col items-center justify-center gap-1 text-center transition-colors ${
                        selected
                          ? opt.activeClass
                          : 'bg-white border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      <Clock className={`w-4 h-4 shrink-0 ${opt.iconClass}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Size & Units (Единиц) */}
          <div className="grid grid-cols-2 gap-2.5">
            <SuggestionInput
              icon={
                <Ruler className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              }
              value={size}
              onChange={handleSizeChange}
              placeholder="Размер"
              suggestions={mergedSizeSuggestions}
              listId="size-suggestions"
            />

            <div className="relative">
              <Layers className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Единиц"
                className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] transition-colors"
              />
            </div>
          </div>

          {/* Material & Purpose (Назначение) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SuggestionInput
              icon={
                <Feather className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              }
              value={material}
              onChange={setMaterial}
              placeholder="Материал"
              suggestions={availableMaterials}
              listId="material-suggestions"
            />

            <SuggestionInput
              icon={
                <ClipboardList className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              }
              value={purpose}
              onChange={setPurpose}
              placeholder="Назначение"
              suggestions={availablePurposes}
              listId="purpose-suggestions"
            />
          </div>

          {/* Brand & Store */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SuggestionInput
              icon={
                <Tag className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              }
              value={brand}
              onChange={setBrand}
              placeholder="Бренд"
              suggestions={availableBrands}
              listId="brand-suggestions"
            />

            <SuggestionInput
              icon={
                <Store className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-[22px] -translate-y-1/2 pointer-events-none" />
              }
              value={store}
              onChange={setStore}
              placeholder="Магазин"
              suggestions={availableStores}
              listId="store-suggestions"
            />
          </div>

          {/* Child Age Usage Limit (static label, bidirectional sizeChart auto-fill + freeform input) */}
          <div className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-[#232642] font-medium min-w-0">
                <Baby className="w-4 h-4 text-[#838BCC] shrink-0" />
                <span className="leading-snug">
                  До какого возраста планируется использовать
                </span>
              </div>
              {ageInput.trim() && (
                <button
                  type="button"
                  onClick={() => handleAgeChange('')}
                  className="text-xs text-[#5D6182] hover:text-[#232642] px-2 py-1 shrink-0"
                >
                  Очистить
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {mergedAgePresets.map((label) => {
                const selected = norm(ageInput) === norm(label);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => handleAgeChange(selected ? '' : label)}
                    className={`min-h-[38px] px-2.5 py-1 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/30'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={ageInput}
              onChange={(e) => handleAgeChange(e.target.value)}
              placeholder="Возраст или срок, например: до 1 года"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
          </div>

          {/* Product Link */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="Ссылка на товар"
                className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] transition-colors"
              />
            </div>
            {safeLink && (
              <a
                href={safeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 rounded-xl bg-[#B8AEE3]/25 hover:bg-[#B8AEE3]/40 text-[#232642] inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4 text-[#838BCC]" />
                <span>Открыть</span>
              </a>
            )}
          </div>

          {/* Product Rating (1 to 5 stars) */}
          <div className="rounded-2xl bg-[#B8AEE3]/15 border border-[#B8AEE3]/45 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-[#232642] font-medium">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                <span>Оценка</span>
              </div>
              {rating !== undefined && (
                <button
                  type="button"
                  onClick={() => setRating(undefined)}
                  className="text-xs text-[#5D6182] hover:text-[#232642] px-2 py-0.5"
                >
                  Сбросить
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => {
                const selected = rating === value;
                const filled = rating !== undefined && value <= rating;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(selected ? undefined : value)}
                    aria-label={`Оценка ${value}`}
                    className={`min-h-[40px] rounded-xl flex items-center justify-center gap-1 text-xs font-semibold tabular-nums transition-colors ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9] shadow-xs'
                        : filled
                          ? 'bg-amber-50 border border-amber-300 text-amber-700'
                          : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-amber-50/60'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        selected
                          ? 'fill-amber-300 text-amber-300'
                          : filled
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-[#B8AEE3]'
                      }`}
                    />
                    <span>{value}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note (Примечание) + File Attachments */}
          <div className="space-y-2">
            <div className="relative">
              <StickyNote className="w-4 h-4 text-[#838BCC] absolute left-3.5 top-3.5 pointer-events-none" />
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Примечание"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] transition-colors resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                accept="*/*"
                className="hidden"
                onChange={handleAttachmentsSelect}
              />
              <button
                type="button"
                onClick={() => attachmentInputRef.current?.click()}
                className="min-h-[40px] px-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/50 hover:bg-[#FADCFE]/25 text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5"
              >
                <Paperclip className="w-3.5 h-3.5 text-[#838BCC]" />
                <span>Прикрепить файл</span>
              </button>
              {attachmentError && (
                <span className="text-xs text-red-600 truncate">{attachmentError}</span>
              )}
            </div>

            {attachments.length > 0 && (
              <div className="space-y-1.5">
                {attachments.map((att) => {
                  const isImage = att.mimeType.startsWith('image/');
                  return (
                    <div
                      key={att.id}
                      className="flex items-center gap-2.5 p-1.5 rounded-xl bg-white border border-[#B8AEE3]/40"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          openOrDownloadAttachment(att, (dataUrl, attTitle) =>
                            onPreviewPhoto([dataUrl], attTitle, 0)
                          )
                        }
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                      >
                        {isImage ? (
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-[#B8AEE3]/40"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-[#FADCFE]/45 flex items-center justify-center shrink-0 text-[#838BCC]">
                            <FileText className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#232642] truncate">
                            {att.name}
                          </div>
                          <div className="text-[11px] text-[#5D6182] tabular-nums">
                            {formatFileSize(att.size)}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                        }
                        aria-label={`Удалить файл ${att.name}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] flex items-center gap-2.5">
          {initialItem && status === 'planned' && (
            <button
              type="button"
              disabled={!title.trim() || isSaving}
              onClick={() => handleSave('actual')}
              className="min-h-[48px] px-4 rounded-xl border border-[#838BCC] text-[#232642] bg-[#FADCFE]/45 hover:bg-[#FADCFE]/75 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-[#838BCC]" />
              <span>Покупка</span>
            </button>
          )}

          <button
            type="button"
            disabled={!title.trim() || isSaving}
            onClick={() => handleSave()}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-45"
          >
            <span>{isSaving ? 'Сохранение…' : initialItem ? 'Сохранить' : 'Добавить'}</span>
          </button>
        </div>
      </div>

      <ImageCropModal
        files={cropFiles}
        onComplete={handleCropComplete}
        onCancel={() => setCropFiles(null)}
      />
    </div>
  );
};
