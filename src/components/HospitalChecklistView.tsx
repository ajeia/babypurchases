import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  GripVertical,
  Layers,
  Link2,
  ListPlus,
  Menu,
  Minus,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  Currency,
  HospitalCountry,
  HospitalItem,
  HospitalItemStatus,
  HospitalListConfig,
  PurchaseItem,
  PurchaseUrgency,
} from '../types';
import { formatAgeLimit } from '../utils/age';
import { formatFileSize, openOrDownloadAttachment } from '../utils/attachments';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import { getItemPhotos, sanitizeExternalUrl } from '../utils/image';
import { calculateUnitPrice, formatUnitPrice, parseUnitCount } from '../utils/units';
import { useBackLayer } from '../utils/backNavigation';

interface HospitalChecklistViewProps {
  items: HospitalItem[];
  hospitalLists: HospitalListConfig[];
  hospitalSections: Record<string, string[]>;
  collapsedSections: Record<string, boolean>;
  strikethroughPacked: boolean;
  purchaseItems: PurchaseItem[];
  purchaseCategories: Category[];
  purchaseCurrencies?: Currency[];
  secondaryCurrencyForRub?: string;
  onChangeCollapsedSections: (next: Record<string, boolean>) => Promise<void>;
  onToggleStrikethroughPacked: () => Promise<void>;
  onUpdateLists: (nextLists: HospitalListConfig[]) => Promise<void>;
  onDeleteList: (listId: string) => Promise<void>;
  onBack?: () => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
  onTogglePacked: (id: string) => Promise<void>;
  onSaveItem: (
    item: Omit<HospitalItem, 'id' | 'order'> & { id?: string; order?: number }
  ) => Promise<void>;
  onReorderItems?: (
    country: HospitalCountry,
    orderedCountryItems: HospitalItem[]
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onCopyToPlanned: (item: HospitalItem) => Promise<PurchaseItem>;
  onAddList: (name: string) => Promise<HospitalListConfig | null>;
  onAddSection: (country: HospitalCountry, name: string) => Promise<void>;
  onRenameSection: (country: HospitalCountry, oldName: string, newName: string) => Promise<void>;
  onDeleteSection: (country: HospitalCountry, sectionName: string) => Promise<void>;
  onPreviewPurchasePhoto?: (photos: string[], title: string, photoTitles?: string[]) => void;
  onOpenPurchaseEditor?: (purchase: PurchaseItem) => void;
}

const SWIPE_THRESHOLD = 82;
const MAX_SWIPE = 128;

export function getHospitalStatus(item: HospitalItem): HospitalItemStatus {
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

function formatQty(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return /^\d+([.,]\d+)?$/.test(trimmed) ? `${trimmed} шт` : trimmed;
}

interface HospitalRowProps {
  item: HospitalItem;
  strikethroughPacked: boolean;
  linkedPurchases: PurchaseItem[];
  purchaseCategoryMap: Map<string, Category>;
  rowRef?: (el: HTMLDivElement | null) => void;
  isDragged?: boolean;
  dragOffsetY?: number;
  onStartReorderDrag?: (e: React.PointerEvent<HTMLButtonElement>, item: HospitalItem) => void;
  onMoveReorderDrag?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onEndReorderDrag?: (e: React.PointerEvent<HTMLButtonElement>, cancelled?: boolean) => void;
  onToggle: (id: string) => void;
  onEdit: (item: HospitalItem) => void;
  onRequestDelete: (item: HospitalItem) => void;
  onOpenLinkedPurchases: (purchases: PurchaseItem[]) => void;
}

const HospitalRow: React.FC<HospitalRowProps> = ({
  item,
  strikethroughPacked,
  linkedPurchases,
  purchaseCategoryMap,
  rowRef,
  isDragged = false,
  dragOffsetY = 0,
  onStartReorderDrag,
  onMoveReorderDrag,
  onEndReorderDrag,
  onToggle,
  onEdit,
  onRequestDelete,
  onOpenLinkedPurchases,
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
    if (isDragged) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    didSwipeRef.current = false;
    dragOffsetRef.current = 0;
    startRef.current = { x: e.clientX, y: e.clientY, active: true, lockedAxis: null };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragged) return;
    if (!startRef.current.active) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;

    if (startRef.current.lockedAxis === null) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dy) >= Math.abs(dx) || dx >= 0) {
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
      const clamped = Math.max(-MAX_SWIPE, Math.min(0, dx));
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
    if (offset <= -SWIPE_THRESHOLD) {
      onRequestDelete(item);
    }
  };

  const status = getHospitalStatus(item);
  const isPacked = status === 'packed';
  const qty = formatQty(item.quantity);
  const notes = [item.whenToBuy, item.importance, item.comment]
    .map((s) => s?.trim())
    .filter(Boolean) as string[];

  const firstLinked = linkedPurchases[0];
  const linkedPhotoEntries = linkedPurchases.flatMap((p) =>
    getItemPhotos(p).map((src) => ({ src, title: p.title }))
  );
  const firstLinkedPhoto = linkedPhotoEntries[0]?.src;
  const firstLinkedCat = firstLinked ? purchaseCategoryMap.get(firstLinked.categoryId) : undefined;

  const statusMeta =
    status === 'packed'
      ? { label: 'Собрано', className: 'font-medium text-emerald-600' }
      : status === 'partial'
        ? { label: 'Частично собрано', className: 'font-medium text-amber-600' }
        : status === 'not_needed'
          ? { label: 'Не требуется', className: 'font-medium text-[#8C90AB]' }
          : null;

  return (
    <div
      ref={rowRef}
      style={
        isDragged
          ? { transform: `translateY(${dragOffsetY}px)` }
          : undefined
      }
      className={
        isDragged
          ? 'relative z-30 overflow-visible rounded-xl bg-[#FEFDF9] shadow-lg ring-1 ring-[#838BCC]/55 opacity-95'
          : 'relative overflow-hidden border-b border-[#B8AEE3]/30 last:border-b-0'
      }
    >
      {dragOffset < 0 && !isDragged && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 right-0 flex items-center justify-end gap-1.5 px-4 transition-colors ${
            dragOffset <= -SWIPE_THRESHOLD ? 'bg-red-600 text-white' : 'bg-red-100 text-red-700'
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
          if (isDragged) return;
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          onEdit(item);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onEdit(item);
          }
        }}
        style={{
          transform: dragOffset !== 0 && !isDragged ? `translateX(${dragOffset}px)` : undefined,
          transition:
            isDragging || isDragged ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          touchAction: 'pan-y',
        }}
        className={`relative flex items-center gap-2 px-2.5 py-1.5 min-h-[44px] bg-[#FEFDF9] hover:bg-[#FADCFE]/18 active:bg-[#FADCFE]/25 cursor-pointer select-none ${
          isDragged ? 'rounded-xl' : ''
        } ${status === 'not_needed' ? 'opacity-70' : ''}`}
      >
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(item.id);
          }}
          aria-label={isPacked ? 'Отметить несобранным' : 'Отметить собранным'}
          className="min-h-[36px] min-w-[34px] flex items-center justify-center shrink-0"
        >
          <span
            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
              status === 'packed'
                ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                : status === 'partial'
                  ? 'bg-amber-50 border-amber-400 text-amber-600'
                  : status === 'not_needed'
                    ? 'bg-[#F4F3F8] border-[#B8AEE3]/70 text-[#8C90AB]'
                    : 'bg-white border-[#B8AEE3] hover:border-[#838BCC]'
            }`}
          >
            {status === 'packed' && <Check className="w-3 h-3 stroke-[2.5]" />}
            {status === 'partial' && <Minus className="w-3 h-3 stroke-[2.5]" />}
            {status === 'not_needed' && <Ban className="w-3 h-3" />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[13.5px] font-medium leading-snug ${
                isPacked
                  ? strikethroughPacked
                    ? 'line-through text-[#5D6182]'
                    : 'text-[#5D6182]'
                  : status === 'not_needed'
                    ? 'text-[#7A7E9E]'
                    : 'text-[#232642]'
              }`}
            >
              {item.title}
            </span>
            {qty && (
              <span className="text-[11.5px] font-semibold text-[#838BCC] tabular-nums whitespace-nowrap shrink-0">
                {qty}
              </span>
            )}
          </div>
          {(statusMeta || notes.length > 0) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-[3px] gap-y-0 text-[11px] text-[#5D6182] leading-tight">
              {statusMeta && <span className={statusMeta.className}>{statusMeta.label}</span>}
              {notes.map((notePart, idx) => (
                <React.Fragment key={`${notePart}-${idx}`}>
                  {(statusMeta || idx > 0) && (
                    <span aria-hidden="true" className="text-[#9095B0]">
                      ·
                    </span>
                  )}
                  <span className="break-words">{notePart}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* Linked purchase popup trigger on the right */}
        {firstLinked && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenLinkedPurchases(linkedPurchases);
            }}
            aria-label={`Посмотреть привязанную покупку: ${firstLinked.title}`}
            title={firstLinked.title}
            className="relative w-9 h-9 rounded-lg overflow-hidden bg-[#FADCFE]/40 border border-[#B8AEE3]/50 hover:border-[#838BCC] flex items-center justify-center shrink-0 transition-colors"
          >
            {firstLinkedPhoto ? (
              <img
                src={firstLinkedPhoto}
                alt={firstLinked.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm leading-none">{firstLinkedCat?.emoji || '🛍️'}</span>
            )}
            {linkedPurchases.length > 1 && (
              <span className="absolute bottom-0 right-0 px-1 rounded-tl-md bg-[#232642]/80 text-[9px] font-bold text-[#FEFDF9] tabular-nums leading-tight">
                +{linkedPurchases.length - 1}
              </span>
            )}
          </button>
        )}

        {onStartReorderDrag && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartReorderDrag(e, item);
            }}
            onPointerMove={(e) => {
              if (isDragged && onMoveReorderDrag) {
                e.stopPropagation();
                onMoveReorderDrag(e);
              }
            }}
            onPointerUp={(e) => {
              if (isDragged && onEndReorderDrag) {
                e.stopPropagation();
                onEndReorderDrag(e, false);
              }
            }}
            onPointerCancel={(e) => {
              if (isDragged && onEndReorderDrag) {
                e.stopPropagation();
                onEndReorderDrag(e, true);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Перетащить: ${item.title}`}
            title="Потяните, чтобы изменить порядок"
            style={{ touchAction: 'none' }}
            className={`min-h-[36px] min-w-[28px] -mr-1 flex items-center justify-center rounded-lg shrink-0 transition-colors ${
              isDragged
                ? 'text-[#838BCC] cursor-grabbing'
                : 'text-[#8C90AB]/65 hover:text-[#838BCC] cursor-grab'
            }`}
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export const HospitalChecklistView: React.FC<HospitalChecklistViewProps> = ({
  items,
  hospitalLists,
  hospitalSections,
  collapsedSections,
  strikethroughPacked,
  purchaseItems,
  purchaseCategories,
  purchaseCurrencies = [],
  secondaryCurrencyForRub = 'THB',
  onChangeCollapsedSections,
  onToggleStrikethroughPacked,
  onUpdateLists,
  onDeleteList,
  onBack,
  onRegisterBackHandler,
  onTogglePacked,
  onSaveItem,
  onReorderItems,
  onDeleteItem,
  onCopyToPlanned,
  onAddList,
  onAddSection,
  onRenameSection,
  onDeleteSection,
  onPreviewPurchasePhoto,
  onOpenPurchaseEditor,
}) => {
  const visibleLists = useMemo(() => {
    const visible = hospitalLists.filter((l) => !l.hidden);
    return visible.length > 0 ? visible : hospitalLists;
  }, [hospitalLists]);

  const [country, setCountry] = useState<HospitalCountry>(visibleLists[0]?.id || 'russia');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [hidePacked, setHidePacked] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Unified + menu state
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isAddListModalOpen, setIsAddListModalOpen] = useState(false);

  // Hospital Settings gear modal + list delete confirmation
  const [isListSettingsOpen, setIsListSettingsOpen] = useState(false);
  const [pendingDeleteList, setPendingDeleteList] = useState<HospitalListConfig | null>(null);

  // Section create / rename state
  const [newSectionName, setNewSectionName] = useState('');
  const [isAddSectionModalOpen, setIsAddSectionModalOpen] = useState(false);
  const [renamingSection, setRenamingSection] = useState<{
    oldName: string;
    value: string;
  } | null>(null);
  const [pendingDeleteSection, setPendingDeleteSection] = useState<string | null>(null);

  // Edit/Add item modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HospitalItem | null>(null);
  const [formCategory, setFormCategory] = useState('');
  const [formCustomCategory, setFormCustomCategory] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formWhenToBuy, setFormWhenToBuy] = useState('');
  const [formImportance, setFormImportance] = useState('');
  const [formComment, setFormComment] = useState('');
  const [formStatus, setFormStatus] = useState<HospitalItemStatus>('none');
  const [formLinkedPurchaseIds, setFormLinkedPurchaseIds] = useState<string[]>([]);
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Purchase link picker modal
  const [isPurchasePickerOpen, setIsPurchasePickerOpen] = useState(false);
  const [purchasePickerSearch, setPurchasePickerSearch] = useState('');
  const [purchasePickerStatus, setPurchasePickerStatus] = useState<'all' | 'planned' | 'actual'>(
    'all'
  );
  const [purchasePickerCategoryId, setPurchasePickerCategoryId] = useState<string>('all');

  // Linked purchase quick-view popup modal
  const [linkedPurchasePopup, setLinkedPurchasePopup] = useState<{
    list: PurchaseItem[];
    index: number;
  } | null>(null);

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<HospitalItem | null>(null);

  // Drag-and-drop reorder state
  const [dragState, setDragState] = useState<{
    itemId: string;
    sourceCategory: string;
    offsetY: number;
    targetCategory: string;
    targetIndex: number;
  } | null>(null);
  const dragSessionRef = useRef<{
    itemId: string;
    sourceCategory: string;
    startDocY: number;
    lastClientY: number;
    offsetY: number;
    targetCategory: string;
    targetIndex: number;
  } | null>(null);
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!visibleLists.some((l) => l.id === country) && visibleLists[0]) {
      setCountry(visibleLists[0].id);
    }
  }, [visibleLists, country]);

  useBackLayer(isDrawerOpen, () => setIsDrawerOpen(false));
  useBackLayer(isAddMenuOpen, () => setIsAddMenuOpen(false));
  useBackLayer(isAddListModalOpen, () => setIsAddListModalOpen(false));
  useBackLayer(isAddSectionModalOpen, () => setIsAddSectionModalOpen(false));
  useBackLayer(Boolean(renamingSection), () => setRenamingSection(null));
  useBackLayer(isEditorOpen, () => setIsEditorOpen(false));
  useBackLayer(isPurchasePickerOpen, () => setIsPurchasePickerOpen(false));
  useBackLayer(isListSettingsOpen, () => setIsListSettingsOpen(false));
  useBackLayer(Boolean(linkedPurchasePopup), () => setLinkedPurchasePopup(null));
  useBackLayer(Boolean(pendingDelete), () => setPendingDelete(null));
  useBackLayer(Boolean(pendingDeleteList), () => setPendingDeleteList(null));
  useBackLayer(Boolean(pendingDeleteSection), () => setPendingDeleteSection(null));

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => false);
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler]);

  const purchaseMap = useMemo(
    () => new Map(purchaseItems.map((p) => [p.id, p])),
    [purchaseItems]
  );

  const purchaseCategoryMap = useMemo(
    () => new Map(purchaseCategories.map((c) => [c.id, c])),
    [purchaseCategories]
  );

  const countryItems = useMemo(
    () => items.filter((item) => (item.country ?? 'russia') === country),
    [items, country]
  );

  const categories = useMemo(() => {
    const base = [...(hospitalSections[country] || [])];
    const seen = new Set(base);
    for (const item of countryItems) {
      const cat = item.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        base.push(cat);
      }
    }
    return base;
  }, [hospitalSections, country, countryItems]);

  const packedCount = useMemo(
    () => countryItems.filter((i) => getHospitalStatus(i) === 'packed').length,
    [countryItems]
  );

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = countryItems.filter((item) => {
      const st = getHospitalStatus(item);
      if (hidePacked && (st === 'packed' || st === 'not_needed')) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.whenToBuy || ''} ${item.importance || ''} ${item.comment || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const groups = new Map<string, HospitalItem[]>();
    for (const cat of categories) {
      groups.set(cat, []);
    }
    for (const item of filtered) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }

    return Array.from(groups.entries()).filter(([cat, list]) => {
      if (list.length > 0) return true;
      const totalInCat = countryItems.filter((i) => i.category === cat).length;
      const matchesSelected = selectedCategory === 'all' || selectedCategory === cat;
      return totalInCat === 0 && !q && matchesSelected;
    });
  }, [countryItems, categories, search, selectedCategory, hidePacked]);

  const computeDropTarget = (
    clientY: number,
    draggedId: string,
    offsetY: number,
    fallbackCategory: string
  ): { targetCategory: string; targetIndex: number } => {
    const expanded = groupedSections.filter(
      ([cat]) => !collapsedSections[`${country}::${cat}`]
    );
    if (expanded.length === 0) {
      return { targetCategory: fallbackCategory, targetIndex: 0 };
    }

    let chosenCat = expanded[0][0];
    let chosenList = expanded[0][1];
    let bestDist = Infinity;

    for (const [cat, list] of expanded) {
      const secEl = sectionRefs.current.get(cat);
      if (!secEl) continue;
      const rect = secEl.getBoundingClientRect();
      const dist =
        clientY < rect.top
          ? rect.top - clientY
          : clientY > rect.bottom
            ? clientY - rect.bottom
            : 0;
      if (dist < bestDist) {
        bestDist = dist;
        chosenCat = cat;
        chosenList = list;
      }
    }

    let targetIndex = chosenList.length;
    for (let i = 0; i < chosenList.length; i += 1) {
      const rowEl = rowRefs.current.get(chosenList[i].id);
      if (!rowEl) continue;
      const rect = rowEl.getBoundingClientRect();
      const baseTop = chosenList[i].id === draggedId ? rect.top - offsetY : rect.top;
      const midY = baseTop + rect.height / 2;
      if (clientY < midY) {
        targetIndex = i;
        break;
      }
    }

    return { targetCategory: chosenCat, targetIndex };
  };

  useEffect(() => {
    if (!dragState) return;
    let rafId = 0;
    const step = () => {
      const session = dragSessionRef.current;
      if (!session) return;
      const cy = session.lastClientY;
      const edge = 76;
      let delta = 0;
      if (cy < edge) {
        delta = -Math.max(2, Math.ceil(((edge - cy) / edge) * 14));
      } else if (cy > window.innerHeight - edge) {
        delta = Math.max(2, Math.ceil(((cy - (window.innerHeight - edge)) / edge) * 14));
      }
      if (delta !== 0) {
        window.scrollBy(0, delta);
        const nextOffsetY = cy + window.scrollY - session.startDocY;
        session.offsetY = nextOffsetY;
        const nextTarget = computeDropTarget(
          cy,
          session.itemId,
          nextOffsetY,
          session.sourceCategory
        );
        session.targetCategory = nextTarget.targetCategory;
        session.targetIndex = nextTarget.targetIndex;
        setDragState({
          itemId: session.itemId,
          sourceCategory: session.sourceCategory,
          offsetY: nextOffsetY,
          targetCategory: nextTarget.targetCategory,
          targetIndex: nextTarget.targetIndex,
        });
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  });

  const handleStartReorderDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    item: HospitalItem
  ) => {
    if (!onReorderItems) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if unsupported
    }

    const sectionList =
      groupedSections.find(([cat]) => cat === item.category)?.[1] ?? [];
    const initialIdx = Math.max(
      0,
      sectionList.findIndex((x) => x.id === item.id)
    );
    const startDocY = e.clientY + window.scrollY;
    const session = {
      itemId: item.id,
      sourceCategory: item.category,
      startDocY,
      lastClientY: e.clientY,
      offsetY: 0,
      targetCategory: item.category,
      targetIndex: initialIdx,
    };
    dragSessionRef.current = session;
    setDragState({
      itemId: session.itemId,
      sourceCategory: session.sourceCategory,
      offsetY: 0,
      targetCategory: session.targetCategory,
      targetIndex: session.targetIndex,
    });
  };

  const handleMoveReorderDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current;
    if (!session) return;
    const nextOffsetY = e.clientY + window.scrollY - session.startDocY;
    session.lastClientY = e.clientY;
    session.offsetY = nextOffsetY;
    const nextTarget = computeDropTarget(
      e.clientY,
      session.itemId,
      nextOffsetY,
      session.sourceCategory
    );
    session.targetCategory = nextTarget.targetCategory;
    session.targetIndex = nextTarget.targetIndex;
    setDragState({
      itemId: session.itemId,
      sourceCategory: session.sourceCategory,
      offsetY: nextOffsetY,
      targetCategory: nextTarget.targetCategory,
      targetIndex: nextTarget.targetIndex,
    });
  };

  const handleEndReorderDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    cancelled = false
  ) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if unsupported
    }
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    setDragState(null);
    if (cancelled || !session || !onReorderItems) return;

    const sortedCountry = [...countryItems].sort((a, b) => a.order - b.order);
    const draggedItem = sortedCountry.find((it) => it.id === session.itemId);
    if (!draggedItem) return;

    const targetList =
      groupedSections.find(([cat]) => cat === session.targetCategory)?.[1] ?? [];
    const currentIdxInTarget = targetList.findIndex((it) => it.id === draggedItem.id);
    if (
      session.targetCategory === draggedItem.category &&
      currentIdxInTarget >= 0 &&
      (session.targetIndex === currentIdxInTarget ||
        session.targetIndex === currentIdxInTarget + 1)
    ) {
      return;
    }

    const remaining = sortedCountry.filter((it) => it.id !== draggedItem.id);
    const updatedDragged: HospitalItem =
      session.targetCategory !== draggedItem.category
        ? { ...draggedItem, category: session.targetCategory }
        : draggedItem;

    let insertAt = remaining.length;
    const anchorItem =
      session.targetIndex < targetList.length ? targetList[session.targetIndex] : null;
    if (anchorItem && anchorItem.id !== draggedItem.id) {
      const pos = remaining.findIndex((it) => it.id === anchorItem.id);
      if (pos >= 0) insertAt = pos;
    } else if (session.targetIndex > 0) {
      for (let i = Math.min(session.targetIndex - 1, targetList.length - 1); i >= 0; i -= 1) {
        const candidate = targetList[i];
        if (candidate && candidate.id !== draggedItem.id) {
          const pos = remaining.findIndex((it) => it.id === candidate.id);
          if (pos >= 0) {
            insertAt = pos + 1;
            break;
          }
        }
      }
    } else if (targetList.length > 0) {
      const firstOther = targetList.find((it) => it.id !== draggedItem.id);
      if (firstOther) {
        const pos = remaining.findIndex((it) => it.id === firstOther.id);
        if (pos >= 0) insertAt = pos;
      }
    }

    const nextOrdered = [
      ...remaining.slice(0, insertAt),
      updatedDragged,
      ...remaining.slice(insertAt),
    ];
    void onReorderItems(country, nextOrdered);
  };

  const filteredPurchasesForPicker = useMemo(() => {
    const q = purchasePickerSearch.trim().toLowerCase();
    return purchaseItems.filter((p) => {
      if (purchasePickerStatus !== 'all' && p.status !== purchasePickerStatus) return false;
      if (purchasePickerCategoryId !== 'all' && p.categoryId !== purchasePickerCategoryId) {
        return false;
      }
      if (q) {
        const catName = purchaseCategoryMap.get(p.categoryId)?.name || '';
        const hay = `${p.title} ${catName} ${p.brand || ''} ${p.store || ''} ${p.size || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    purchaseItems,
    purchasePickerSearch,
    purchasePickerStatus,
    purchasePickerCategoryId,
    purchaseCategoryMap,
  ]);

  const handleSelectCountry = (nextCountry: HospitalCountry) => {
    if (nextCountry === country) return;
    setCountry(nextCountry);
    setSelectedCategory('all');
    setSearch('');
  };

  const toggleSectionCollapse = (categoryName: string) => {
    const key = `${country}::${categoryName}`;
    const next = { ...collapsedSections };
    if (next[key]) {
      delete next[key];
    } else {
      next[key] = true;
    }
    void onChangeCollapsedSections(next);
  };

  const allCollapsed =
    groupedSections.length > 0 &&
    groupedSections.every(([cat]) => Boolean(collapsedSections[`${country}::${cat}`]));

  const handleToggleCollapseAll = () => {
    const target = !allCollapsed;
    const next = { ...collapsedSections };
    for (const [cat] of groupedSections) {
      const key = `${country}::${cat}`;
      if (target) {
        next[key] = true;
      } else {
        delete next[key];
      }
    }
    void onChangeCollapsedSections(next);
  };

  const handleCreateSection = async (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return false;
    await onAddSection(country, trimmed);
    setNewSectionName('');
    return true;
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    const created = await onAddList(trimmed);
    setNewListName('');
    setIsAddListModalOpen(false);
    if (created) {
      setCountry(created.id);
      setSelectedCategory('all');
      setSearch('');
    }
  };

  const handleConfirmRenameSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingSection) return;
    const oldName = renamingSection.oldName;
    const nextName = renamingSection.value.trim();
    setRenamingSection(null);
    if (!nextName || nextName === oldName) return;

    await onRenameSection(country, oldName, nextName);
    if (selectedCategory === oldName) {
      setSelectedCategory(nextName);
    }
    const oldKey = `${country}::${oldName}`;
    const newKey = `${country}::${nextName}`;
    if (oldKey in collapsedSections) {
      const next = { ...collapsedSections, [newKey]: collapsedSections[oldKey] };
      delete next[oldKey];
      void onChangeCollapsedSections(next);
    }
  };

  const openEditor = (item: HospitalItem | null, presetCategory?: string) => {
    setCopiedNotice(false);
    setEditingItem(item);
    if (item) {
      setFormCategory(item.category);
      setFormCustomCategory('');
      setFormTitle(item.title);
      setFormQuantity(item.quantity || '');
      setFormWhenToBuy(item.whenToBuy || '');
      setFormImportance(item.importance || '');
      setFormComment(item.comment || '');
      setFormStatus(getHospitalStatus(item));
      setFormLinkedPurchaseIds(item.linkedPurchaseIds ? [...item.linkedPurchaseIds] : []);
    } else {
      const fallbackCat =
        presetCategory ||
        (selectedCategory !== 'all' ? selectedCategory : categories[0] || '');
      setFormCategory(fallbackCat);
      setFormCustomCategory('');
      setFormTitle('');
      setFormQuantity('');
      setFormWhenToBuy('');
      setFormImportance('');
      setFormComment('');
      setFormStatus('none');
      setFormLinkedPurchaseIds([]);
    }
    setIsEditorOpen(true);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formTitle.trim();
    if (!trimmed) return;

    const chosenCategory =
      formCategory === '__new__'
        ? formCustomCategory.trim() || 'Общее'
        : formCategory.trim() || formCustomCategory.trim() || 'Общее';

    if (!categories.includes(chosenCategory)) {
      await onAddSection(country, chosenCategory);
    }

    const validLinkedIds = formLinkedPurchaseIds.filter((id) => purchaseMap.has(id));

    await onSaveItem({
      id: editingItem?.id,
      order: editingItem?.order,
      country: editingItem?.country ?? country,
      packed: formStatus === 'packed',
      status: formStatus,
      category: chosenCategory,
      title: trimmed,
      quantity: formQuantity.trim() || undefined,
      whenToBuy: formWhenToBuy.trim() || undefined,
      importance: formImportance.trim() || undefined,
      comment: formComment.trim() || undefined,
      linkedPurchaseIds: validLinkedIds.length > 0 ? validLinkedIds : undefined,
    });
    setIsEditorOpen(false);
  };

  const toggleLinkedPurchase = (purchaseId: string) => {
    setFormLinkedPurchaseIds((prev) =>
      prev.includes(purchaseId) ? prev.filter((id) => id !== purchaseId) : [...prev, purchaseId]
    );
  };

  const drawerContent = (
    <div className="flex flex-col h-full bg-[#FEFDF9]">
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[#B8AEE3]/35">
        <span className="font-display text-base font-semibold text-[#232642]">Разделы</span>
        <button
          type="button"
          onClick={() => setIsDrawerOpen(false)}
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
          aria-label="Закрыть панель разделов"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Add new section inside Drawer */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await handleCreateSection(newSectionName);
        }}
        className="px-2.5 pt-2.5 pb-1 flex items-center gap-1.5"
      >
        <input
          type="text"
          value={newSectionName}
          onChange={(e) => setNewSectionName(e.target.value)}
          placeholder="Новый раздел"
          className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-white border border-[#B8AEE3]/45 text-xs text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
        />
        <button
          type="submit"
          disabled={!newSectionName.trim()}
          aria-label="Добавить раздел"
          className="min-h-[40px] min-w-[40px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center disabled:opacity-45 shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
            setIsDrawerOpen(false);
          }}
          className={`w-full min-h-[48px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#838BCC] text-[#FEFDF9]'
              : 'text-[#232642] hover:bg-[#A4C6E9]/25'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers
              className={`w-4 h-4 shrink-0 ${
                selectedCategory === 'all' ? 'text-[#FEFDF9]' : 'text-[#838BCC]'
              }`}
            />
            <span className="text-sm font-semibold">Все разделы</span>
          </div>
          <span className="text-xs font-semibold tabular-nums shrink-0">
            {packedCount}/{countryItems.length}
          </span>
        </button>

        <div className="my-2 border-t border-[#B8AEE3]/30" />

        {categories.length === 0 ? (
          <p className="px-3 py-4 text-xs text-[#5D6182] text-center">
            Разделов пока нет. Добавьте первый раздел выше.
          </p>
        ) : (
          categories.map((cat) => {
            const catItems = countryItems.filter((i) => i.category === cat);
            const catDone = catItems.filter((i) => getHospitalStatus(i) === 'packed').length;
            const isSelected = selectedCategory === cat;
            return (
              <div
                key={cat}
                className={`w-full min-h-[48px] rounded-xl flex items-center justify-between gap-1 transition-colors ${
                  isSelected
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'text-[#232642] hover:bg-[#A4C6E9]/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setIsDrawerOpen(false);
                  }}
                  className="flex-1 min-w-0 min-h-[48px] pl-3 pr-1 py-2 flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-sm font-medium leading-snug break-words">{cat}</span>
                  <span
                    className={`text-xs font-semibold tabular-nums shrink-0 ${
                      isSelected ? 'text-[#FEFDF9]' : 'text-[#5D6182]'
                    }`}
                  >
                    {catDone}/{catItems.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenamingSection({ oldName: cat, value: cat });
                  }}
                  aria-label={`Переименовать раздел ${cat}`}
                  className={`min-h-[40px] min-w-[34px] flex items-center justify-center rounded-lg shrink-0 ${
                    isSelected
                      ? 'text-[#FEFDF9]/85 hover:bg-white/15'
                      : 'text-[#5D6182] hover:text-[#232642] hover:bg-[#B8AEE3]/25'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeleteSection(cat);
                  }}
                  aria-label={`Удалить раздел ${cat}`}
                  className={`min-h-[40px] min-w-[34px] mr-1 flex items-center justify-center rounded-lg shrink-0 ${
                    isSelected
                      ? 'text-[#FEFDF9]/85 hover:bg-white/15'
                      : 'text-[#5D6182] hover:text-red-600 hover:bg-red-50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const visibleCount = groupedSections.reduce((acc, [, list]) => acc + list.length, 0);
  const visiblePackedCount = groupedSections.reduce(
    (acc, [, list]) => acc + list.filter((i) => getHospitalStatus(i) === 'packed').length,
    0
  );

  const activeListName = hospitalLists.find((l) => l.id === country)?.name || 'Список';

  return (
    <div className="space-y-3">
      {/* Top Sub-view Header: Drawer + Icon-only Back Arrow on left, Settings Gear + Single "+" menu button on right */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#232642] hover:bg-[#B8AEE3]/20 shrink-0"
            aria-label="Открыть разделы"
          >
            <Menu className="w-5 h-5" />
          </button>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl shrink-0"
              aria-label="Назад"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsListSettingsOpen(true)}
            aria-label="Настройки списков в роддом"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#B8AEE3]/20 flex items-center justify-center active:scale-95 transition-transform"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsAddMenuOpen((prev) => !prev)}
              aria-label="Добавить список, раздел или пункт"
              aria-expanded={isAddMenuOpen}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Plus className="w-5 h-5" />
            </button>

            {isAddMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsAddMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-44 z-50 rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-xl py-1.5 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      setNewListName('');
                      setIsAddListModalOpen(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#FADCFE]/30"
                  >
                    <ListPlus className="w-4 h-4 text-[#838BCC] shrink-0" />
                    <span>Список</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      setNewSectionName('');
                      setIsAddSectionModalOpen(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#FADCFE]/30"
                  >
                    <FolderPlus className="w-4 h-4 text-[#838BCC] shrink-0" />
                    <span>Раздел</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      openEditor(null);
                    }}
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#FADCFE]/35"
                  >
                    <Plus className="w-4 h-4 text-[#838BCC] shrink-0" />
                    <span>Пункт</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Country / Checklist Switcher */}
      <div
        className={
          visibleLists.length <= 2
            ? 'grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#B8AEE3]/25'
            : 'flex items-center gap-1 p-1 rounded-2xl bg-[#B8AEE3]/25 overflow-x-auto no-scrollbar'
        }
      >
        {visibleLists.map((list) => (
          <button
            key={list.id}
            type="button"
            onClick={() => handleSelectCountry(list.id)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              visibleLists.length <= 2 ? 'truncate' : 'shrink-0'
            } ${
              country === list.id
                ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                : 'text-[#5D6182] hover:text-[#232642]'
            }`}
          >
            {list.name}
          </button>
        ))}
      </div>

      {/* Mobile / Tablet Slide-out Left Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="absolute inset-0 bg-[#232642]/40 backdrop-blur-xs"
          onClick={() => setIsDrawerOpen(false)}
        />
        <aside
          className={`relative w-[82vw] max-w-[320px] h-full shadow-2xl transition-transform duration-200 ease-out ${
            isDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {drawerContent}
        </aside>
      </div>

      <div className="lg:flex lg:items-stretch lg:rounded-2xl lg:border lg:border-[#B8AEE3]/40 lg:bg-[#FEFDF9] lg:overflow-hidden lg:min-h-[calc(100dvh-220px)]">
        {/* Desktop Docked Left Sidebar */}
        <aside className="hidden lg:block w-68 shrink-0 border-r border-[#B8AEE3]/35 bg-[#FEFDF9] rounded-l-2xl overflow-hidden">
          {drawerContent}
        </aside>

        {/* Main Column */}
        <div className="flex-1 min-w-0 lg:p-5 space-y-2.5">
          {/* Compact Search + Hide-Packed Toggle Row */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по списку"
                className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Очистить поиск"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5D6182]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setHidePacked((prev) => !prev)}
              aria-label={hidePacked ? 'Показать собранные' : 'Скрыть собранные'}
              title={hidePacked ? 'Показать собранные' : 'Скрыть собранные'}
              className={`min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                hidePacked
                  ? 'bg-[#838BCC] text-[#FEFDF9]'
                  : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
              }`}
            >
              {hidePacked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {/* Compact Summary Line with clickable section selector + collapse all */}
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-[#5D6182] min-w-0">
            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="lg:hidden inline-flex items-center gap-1 font-semibold text-[#838BCC] hover:underline text-left"
              >
                <span>{selectedCategory === 'all' ? 'Все разделы' : selectedCategory}</span>
                <span aria-hidden="true" className="text-[#9095B0]">
                  ·
                </span>
              </button>
              <span className="tabular-nums">
                Собрано {visiblePackedCount} из {visibleCount}
                {hidePacked && ' · скрыты'}
              </span>
            </div>

            {groupedSections.length > 1 && (
              <button
                type="button"
                onClick={handleToggleCollapseAll}
                className="text-xs font-semibold text-[#838BCC] hover:underline whitespace-nowrap shrink-0"
              >
                {allCollapsed ? 'Развернуть все' : 'Свернуть все'}
              </button>
            )}
          </div>

          {/* Grouped Cards */}
          {groupedSections.length === 0 ? (
            <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] px-6 py-10 text-center space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#232642]">
                  {countryItems.length === 0
                    ? `«${activeListName}» пока пуст`
                    : 'Ничего не найдено'}
                </p>
                <p className="text-xs text-[#5D6182]">
                  {countryItems.length === 0
                    ? 'Создайте свой раздел или добавьте первый пункт'
                    : 'Измените поиск, раздел или покажите собранные пункты'}
                </p>
              </div>
              {countryItems.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNewSectionName('');
                      setIsAddSectionModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-4 h-4 text-[#838BCC]" />
                    <span>Новый раздел</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(null)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#838BCC] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Добавить пункт</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {groupedSections.map(([categoryName, list]) => {
                const sectionDone = list.filter((i) => getHospitalStatus(i) === 'packed').length;
                const isCollapsed = Boolean(collapsedSections[`${country}::${categoryName}`]);
                const isDragSourceSection = dragState?.sourceCategory === categoryName;
                const isDropTargetSection = dragState?.targetCategory === categoryName;
                return (
                  <section
                    key={categoryName}
                    ref={(el) => {
                      if (el) sectionRefs.current.set(categoryName, el);
                      else sectionRefs.current.delete(categoryName);
                    }}
                    className={`rounded-2xl border bg-[#FEFDF9] ${
                      dragState ? 'overflow-visible' : 'overflow-hidden'
                    } ${isDragSourceSection ? 'relative z-20' : ''} ${
                      isDropTargetSection ? 'border-[#838BCC]' : 'border-[#B8AEE3]/40'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleSectionCollapse(categoryName)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSectionCollapse(categoryName);
                        }
                      }}
                      className={`px-3 py-1.5 bg-[#A4C6E9]/38 flex items-center justify-between gap-2 cursor-pointer select-none rounded-t-2xl ${
                        isCollapsed ? 'rounded-b-2xl' : 'border-b border-[#A4C6E9]/55'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4 text-[#838BCC] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#838BCC] shrink-0" />
                        )}
                        <h3 className="font-display text-xs font-semibold text-[#232642] leading-snug truncate">
                          {categoryName}
                        </h3>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="text-[11px] font-semibold text-[#5D6182] tabular-nums mr-1">
                          {sectionDone}/{list.length}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditor(null, categoryName);
                          }}
                          aria-label={`Добавить пункт в раздел ${categoryName}`}
                          title="Добавить в раздел"
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#838BCC] hover:bg-white/60"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingSection({ oldName: categoryName, value: categoryName });
                          }}
                          aria-label={`Переименовать раздел ${categoryName}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#232642] hover:bg-white/60"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteSection(categoryName);
                          }}
                          aria-label={`Удалить раздел ${categoryName}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-white/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {!isCollapsed && (
                      <div>
                        {list.length === 0 ? (
                          <div>
                            {isDropTargetSection && dragState?.targetIndex === 0 && (
                              <div className="h-0.5 bg-[#838BCC] relative z-40 pointer-events-none mx-2 rounded-full">
                                <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-[#838BCC]" />
                              </div>
                            )}
                            <div className="px-3.5 py-3 flex items-center justify-between gap-2 text-xs text-[#5D6182]">
                              <span>В разделе пока нет пунктов</span>
                              <button
                                type="button"
                                onClick={() => openEditor(null, categoryName)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#A4C6E9]/45 hover:bg-[#A4C6E9]/70 text-[#232642] font-semibold inline-flex items-center gap-1 shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Добавить</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {list.map((item, idx) => {
                              const linkedPurchases = (item.linkedPurchaseIds || [])
                                .map((id) => purchaseMap.get(id))
                                .filter((p): p is PurchaseItem => Boolean(p));
                              const showLineBefore =
                                isDropTargetSection &&
                                dragState?.targetIndex === idx &&
                                dragState.itemId !== item.id &&
                                list[idx - 1]?.id !== dragState.itemId;
                              return (
                                <React.Fragment key={item.id}>
                                  {showLineBefore && (
                                    <div className="h-0.5 bg-[#838BCC] relative z-40 pointer-events-none mx-2 rounded-full">
                                      <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-[#838BCC]" />
                                    </div>
                                  )}
                                  <HospitalRow
                                    item={item}
                                    strikethroughPacked={strikethroughPacked}
                                    linkedPurchases={linkedPurchases}
                                    purchaseCategoryMap={purchaseCategoryMap}
                                    rowRef={(el) => {
                                      if (el) rowRefs.current.set(item.id, el);
                                      else rowRefs.current.delete(item.id);
                                    }}
                                    isDragged={dragState?.itemId === item.id}
                                    dragOffsetY={
                                      dragState?.itemId === item.id ? dragState.offsetY : 0
                                    }
                                    onStartReorderDrag={
                                      onReorderItems ? handleStartReorderDrag : undefined
                                    }
                                    onMoveReorderDrag={handleMoveReorderDrag}
                                    onEndReorderDrag={handleEndReorderDrag}
                                    onToggle={onTogglePacked}
                                    onEdit={(it) => openEditor(it)}
                                    onRequestDelete={setPendingDelete}
                                    onOpenLinkedPurchases={(listOfPurchases) =>
                                      setLinkedPurchasePopup({ list: listOfPurchases, index: 0 })
                                    }
                                  />
                                </React.Fragment>
                              );
                            })}
                            {isDropTargetSection &&
                              dragState?.targetIndex === list.length &&
                              list[list.length - 1]?.id !== dragState.itemId && (
                                <div className="h-0.5 bg-[#838BCC] relative z-40 pointer-events-none mx-2 rounded-full">
                                  <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-[#838BCC]" />
                                </div>
                              )}
                          </>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add List Modal */}
      {isAddListModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setIsAddListModalOpen(false)}
        >
          <form
            onSubmit={handleCreateList}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Новый список
              </h3>
              <button
                type="button"
                onClick={() => setIsAddListModalOpen(false)}
                className="min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="Например: В отпуск"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsAddListModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={!newListName.trim()}
                className="min-h-[42px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Создать
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Section Modal */}
      {isAddSectionModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setIsAddSectionModalOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await handleCreateSection(newSectionName);
              if (ok) setIsAddSectionModalOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Новый раздел
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSectionModalOpen(false)}
                className="min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              placeholder="Название раздела"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsAddSectionModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={!newSectionName.trim()}
                className="min-h-[42px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Создать
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Section Modal */}
      {renamingSection && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setRenamingSection(null)}
        >
          <form
            onSubmit={handleConfirmRenameSection}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Переименовать раздел
              </h3>
              <button
                type="button"
                onClick={() => setRenamingSection(null)}
                className="min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={renamingSection.value}
              onChange={(e) =>
                setRenamingSection((prev) =>
                  prev ? { ...prev, value: e.target.value } : null
                )
              }
              placeholder="Название раздела"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRenamingSection(null)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={!renamingSection.value.trim()}
                className="min-h-[42px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Editor Modal */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
          onClick={() => setIsEditorOpen(false)}
        >
          <form
            onSubmit={handleSaveEditor}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                {editingItem ? 'Редактировать пункт' : 'Новый пункт'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {/* Item Status Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#B8AEE3]/20 rounded-xl">
                {(
                  [
                    { id: 'none', label: 'Не собрано', activeClass: 'bg-[#FEFDF9] text-[#232642] shadow-xs' },
                    { id: 'partial', label: 'Частично', activeClass: 'bg-amber-50 text-amber-700 border border-amber-300 shadow-xs' },
                    { id: 'packed', label: 'Собрано', activeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-300 shadow-xs' },
                    { id: 'not_needed', label: 'Не требуется', activeClass: 'bg-[#FEFDF9] text-[#5D6182] shadow-xs' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setFormStatus(st.id)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap truncate ${
                      formStatus === st.id
                        ? st.activeClass
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {categories.length > 0 ? (
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC]"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__new__">+ Новый раздел…</option>
                </select>
              ) : null}

              {(categories.length === 0 || formCategory === '__new__') && (
                <input
                  type="text"
                  value={formCustomCategory}
                  onChange={(e) => setFormCustomCategory(e.target.value)}
                  placeholder="Название раздела (например: Документы)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                />
              )}

              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Предмет"
                className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm font-medium text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={formQuantity}
                  onChange={(e) => setFormQuantity(e.target.value)}
                  placeholder="Количество"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                />
                <input
                  type="text"
                  value={formWhenToBuy}
                  onChange={(e) => setFormWhenToBuy(e.target.value)}
                  placeholder="Когда купить"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                />
              </div>

              <input
                type="text"
                value={formImportance}
                onChange={(e) => setFormImportance(e.target.value)}
                placeholder="Насколько нужно / детали"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />

              <textarea
                rows={2}
                value={formComment}
                onChange={(e) => setFormComment(e.target.value)}
                placeholder="Комментарий"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] resize-none"
              />

              {/* Linked Purchases (Planned / Actual) */}
              <div className="rounded-xl border border-[#B8AEE3]/40 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Связанные покупки
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPurchasePickerSearch('');
                      setPurchasePickerStatus('all');
                      setPurchasePickerCategoryId('all');
                      setIsPurchasePickerOpen(true);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#FADCFE]/45 hover:bg-[#FADCFE]/75 text-xs font-semibold text-[#232642] inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#838BCC]" />
                    <span>Привязать</span>
                  </button>
                </div>

                {formLinkedPurchaseIds.length > 0 && (
                  <div className="space-y-1.5">
                    {formLinkedPurchaseIds.map((pid) => {
                      const p = purchaseMap.get(pid);
                      if (!p) return null;
                      const pPhotos = getItemPhotos(p);
                      const cover = pPhotos[0];
                      const cat = purchaseCategoryMap.get(p.categoryId);
                      return (
                        <div
                          key={pid}
                          className="flex items-center gap-2 p-1.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/35"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setLinkedPurchasePopup({ list: [p], index: 0 })
                            }
                            className="flex-1 min-w-0 flex items-center gap-2 text-left hover:bg-[#FADCFE]/20 rounded-lg p-0.5 transition-colors"
                          >
                            <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#FADCFE]/45 flex items-center justify-center shrink-0">
                              {cover ? (
                                <img
                                  src={cover}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-sm">{cat?.emoji || '🛍️'}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-[#232642] truncate">
                                {p.title}
                              </div>
                              <div className="text-[11px] text-[#5D6182]">
                                {p.status === 'planned' ? 'Планируемые' : 'Фактические'}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLinkedPurchase(pid)}
                            aria-label={`Отвязать ${p.title}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {editingItem && (
                <button
                  type="button"
                  onClick={async () => {
                    const created = await onCopyToPlanned(editingItem);
                    setFormLinkedPurchaseIds((prev) =>
                      prev.includes(created.id) ? prev : [...prev, created.id]
                    );
                    setCopiedNotice(true);
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FADCFE]/45 hover:bg-[#FADCFE]/70 text-xs font-semibold text-[#232642] flex items-center justify-center gap-2 transition-colors"
                >
                  <ShoppingBag className="w-4 h-4 text-[#838BCC]" />
                  <span>
                    {copiedNotice
                      ? 'Добавлено и привязано к «Планируемым»!'
                      : 'Скопировать в «Планируемые»'}
                  </span>
                </button>
              )}
            </div>

            <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] flex items-center gap-2">
              {editingItem && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditorOpen(false);
                    setPendingDelete(editingItem);
                  }}
                  className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center"
                  aria-label="Удалить пункт"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={!formTitle.trim()}
                className="flex-1 min-h-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                {editingItem ? 'Сохранить' : 'Добавить'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Purchase Picker Modal for Linking */}
      {isPurchasePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs"
          onClick={() => setIsPurchasePickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Привязать покупку
              </h3>
              <button
                type="button"
                onClick={() => setIsPurchasePickerOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 space-y-2 border-b border-[#B8AEE3]/25">
              <div className="relative">
                <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={purchasePickerSearch}
                  onChange={(e) => setPurchasePickerSearch(e.target.value)}
                  placeholder="Поиск по покупкам"
                  className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                />
                {purchasePickerSearch && (
                  <button
                    type="button"
                    onClick={() => setPurchasePickerSearch('')}
                    aria-label="Очистить поиск"
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Все' },
                    { id: 'planned', label: 'Планируемые' },
                    { id: 'actual', label: 'Фактические' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setPurchasePickerStatus(st.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                      purchasePickerStatus === st.id
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#5D6182]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {purchaseCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setPurchasePickerCategoryId('all')}
                    className={`min-h-[32px] px-2.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      purchasePickerCategoryId === 'all'
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#5D6182]'
                    }`}
                  >
                    Все категории
                  </button>
                  {purchaseCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setPurchasePickerCategoryId((prev) =>
                          prev === cat.id ? 'all' : cat.id
                        )
                      }
                      className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        purchasePickerCategoryId === cat.id
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#B8AEE3]/25">
              {filteredPurchasesForPicker.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-[#5D6182]">
                  Подходящих покупок не найдено
                </div>
              ) : (
                filteredPurchasesForPicker.map((p) => {
                  const selected = formLinkedPurchaseIds.includes(p.id);
                  const cover = getItemPhotos(p)[0];
                  const cat = purchaseCategoryMap.get(p.categoryId);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleLinkedPurchase(p.id)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        selected ? 'bg-[#A4C6E9]/25' : 'hover:bg-[#A4C6E9]/15'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border-[#B8AEE3]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#A4C6E9]/25 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0">
                        {cover ? (
                          <img
                            src={cover}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base">{cat?.emoji || '🛍️'}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#232642] truncate">
                          {p.title}
                        </div>
                        <div className="text-xs text-[#5D6182] truncate">
                          {p.status === 'planned' ? 'Планируемые' : 'Фактические'}
                          {cat ? ` · ${cat.emoji} ${cat.name}` : ''}
                          {p.brand ? ` · ${p.brand}` : ''}
                          {p.store ? ` · ${p.store}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9]">
              <button
                type="button"
                onClick={() => setIsPurchasePickerOpen(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
              >
                Готово ({formLinkedPurchaseIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hospital Settings Modal (lists sorting/hiding/deleting + strikethrough toggle) */}
      {isListSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs"
          onClick={() => setIsListSettingsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Настройки списков
              </h3>
              <button
                type="button"
                onClick={() => setIsListSettingsOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-4">
              {/* Strikethrough Toggle */}
              <div className="rounded-2xl bg-white border border-[#B8AEE3]/45 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#232642]">
                    Зачёркивать собранные
                  </div>
                  <div className="text-xs text-[#5D6182] mt-0.5">
                    Отмеченные галочкой пункты перечёркиваются
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={strikethroughPacked}
                  onClick={() => void onToggleStrikethroughPacked()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    strikethroughPacked ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      strikethroughPacked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Manage Lists (Sort, Hide/Show, Delete with Confirmation) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Списки ({hospitalLists.length})
                  </span>
                </div>

                <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                  {hospitalLists.map((list, idx) => {
                    const listCount = items.filter(
                      (i) => (i.country ?? 'russia') === list.id
                    ).length;
                    const visibleCountTotal = hospitalLists.filter((l) => !l.hidden).length;
                    const cannotHide = !list.hidden && visibleCountTotal <= 1;
                    const cannotDelete = hospitalLists.length <= 1;

                    return (
                      <div
                        key={list.id}
                        className="flex items-center gap-2 px-3 py-2.5 bg-[#FEFDF9]"
                      >
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-sm font-medium truncate ${
                              list.hidden ? 'text-[#5D6182]' : 'text-[#232642]'
                            }`}
                          >
                            {list.name}
                          </div>
                          <div className="text-[11px] text-[#5D6182] tabular-nums">
                            {listCount} пунктов
                            {list.hidden ? ' · Скрыт' : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const copy = [...hospitalLists];
                              const [moved] = copy.splice(idx, 1);
                              copy.splice(idx - 1, 0, moved);
                              void onUpdateLists(copy);
                            }}
                            aria-label={`Поднять список ${list.name}`}
                            className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === hospitalLists.length - 1}
                            onClick={() => {
                              const copy = [...hospitalLists];
                              const [moved] = copy.splice(idx, 1);
                              copy.splice(idx + 1, 0, moved);
                              void onUpdateLists(copy);
                            }}
                            aria-label={`Опустить список ${list.name}`}
                            className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={cannotHide}
                            onClick={() => {
                              const next = hospitalLists.map((l) =>
                                l.id === list.id ? { ...l, hidden: !l.hidden } : l
                              );
                              void onUpdateLists(next);
                            }}
                            aria-label={list.hidden ? `Показать ${list.name}` : `Скрыть ${list.name}`}
                            title={list.hidden ? 'Показать список' : 'Скрыть список'}
                            className={`min-h-[38px] min-w-[36px] flex items-center justify-center rounded-lg disabled:opacity-25 ${
                              list.hidden
                                ? 'text-[#5D6182] hover:bg-[#FADCFE]/35'
                                : 'text-[#838BCC] hover:bg-[#FADCFE]/35'
                            }`}
                          >
                            {list.hidden ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={cannotDelete}
                            onClick={() => setPendingDeleteList(list)}
                            aria-label={`Удалить список ${list.name}`}
                            className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50 disabled:opacity-25"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete List Confirmation Modal */}
      {pendingDeleteList && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteList(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить список?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                Вы уверены, что хотите удалить «{pendingDeleteList.name}»?
              </p>
              <p className="text-xs text-[#5D6182] leading-relaxed">
                Все пункты из этого списка будут перемещены в корзину.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteList(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const listId = pendingDeleteList.id;
                  setPendingDeleteList(null);
                  await onDeleteList(listId);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Section Confirmation Modal */}
      {pendingDeleteSection && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteSection(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить раздел?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                «{pendingDeleteSection}»
              </p>
              <p className="text-xs text-[#5D6182] leading-relaxed">
                {(() => {
                  const count = countryItems.filter(
                    (i) => i.category === pendingDeleteSection
                  ).length;
                  return count > 0
                    ? `Пунктов в разделе: ${count} — они будут перемещены в корзину.`
                    : 'Раздел будет удалён из текущего списка.';
                })()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteSection(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const secName = pendingDeleteSection;
                  setPendingDeleteSection(null);
                  if (selectedCategory === secName) {
                    setSelectedCategory('all');
                  }
                  await onDeleteSection(country, secName);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Item Confirmation Modal ("Удалить?" Да / Нет) */}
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
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                «{pendingDelete.title}»
              </p>
              <p className="text-xs text-[#5D6182]">
                Пункт будет перемещён в корзину.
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
                  await onDeleteItem(id);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Linked Purchase Quick-View Popup Modal */}
      {linkedPurchasePopup &&
        linkedPurchasePopup.list[linkedPurchasePopup.index] &&
        (() => {
          const activePurchase = linkedPurchasePopup.list[linkedPurchasePopup.index];
          const pPhotos = getItemPhotos(activePurchase);
          const pCat = purchaseCategoryMap.get(activePurchase.categoryId);
          const pCur = purchaseCurrencies.find((c) => c.code === activePurchase.currencyCode) ?? {
            code: activePurchase.currencyCode,
            symbol: activePurchase.currencyCode === 'RUB' ? '₽' : activePurchase.currencyCode,
            name: activePurchase.currencyCode,
            rateToRub: 1,
          };
          const hasPrice = activePurchase.price !== null && activePurchase.price > 0;
          const secondary =
            hasPrice && purchaseCurrencies.length > 0
              ? getSecondaryConversion(
                  activePurchase.price,
                  activePurchase.currencyCode,
                  purchaseCurrencies,
                  secondaryCurrencyForRub
                )
              : null;
          const unitPrice = hasPrice
            ? calculateUnitPrice(activePurchase.price, activePurchase.quantity)
            : null;
          const parsedUnits = parseUnitCount(activePurchase.quantity);
          const secondaryUnitPrice =
            secondary && parsedUnits && parsedUnits > 0
              ? secondary.amount / parsedUnits
              : null;
          const safeLink = sanitizeExternalUrl(activePurchase.link);
          const ageText = formatAgeLimit(activePurchase.ageMonths, activePurchase.ageLabel);

          const urgencyMeta: Record<
            PurchaseUrgency,
            { label: string; badgeClass: string }
          > = {
            soon: {
              label: 'В ближайшее время',
              badgeClass: 'bg-red-50 border-red-200 text-red-700',
            },
            upcoming: {
              label: 'Вскоре',
              badgeClass: 'bg-amber-50 border-amber-200 text-amber-700',
            },
            later: {
              label: 'В дальнейшем',
              badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
            },
          };
          const urgencyInfo =
            activePurchase.status === 'planned' && activePurchase.urgency
              ? urgencyMeta[activePurchase.urgency]
              : null;

          const detailRows = [
            { label: 'Размер', value: activePurchase.size?.trim() },
            { label: 'Единиц', value: activePurchase.quantity?.trim() },
            { label: 'Материал', value: activePurchase.material?.trim() },
            { label: 'Назначение', value: activePurchase.purpose?.trim() },
            { label: 'Бренд', value: activePurchase.brand?.trim() },
            { label: 'Магазин', value: activePurchase.store?.trim() },
            { label: 'Возраст', value: ageText || undefined },
          ].filter((r): r is { label: string; value: string } => Boolean(r.value));

          return (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs sm:p-4"
              onClick={() => setLinkedPurchasePopup(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-2xl overflow-hidden"
              >
                <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
                  <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
                </div>

                {/* Header */}
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#B8AEE3]/35">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FADCFE]/55 text-xs font-semibold text-[#232642]">
                      {activePurchase.status === 'planned' ? 'Планируется' : 'Покупка'}
                    </span>
                    {pCat && (
                      <span className="text-xs font-medium text-[#5D6182] truncate">
                        {pCat.emoji} {pCat.name}
                      </span>
                    )}
                    {urgencyInfo && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${urgencyInfo.badgeClass}`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{urgencyInfo.label}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkedPurchasePopup(null)}
                    className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182] shrink-0"
                    aria-label="Закрыть"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Switcher when multiple purchases linked */}
                {linkedPurchasePopup.list.length > 1 && (
                  <div className="px-4 py-2 border-b border-[#B8AEE3]/25 bg-[#FADCFE]/18 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {linkedPurchasePopup.list.map((lp, idx) => (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          setLinkedPurchasePopup((prev) =>
                            prev ? { ...prev, index: idx } : null
                          )
                        }
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          linkedPurchasePopup.index === idx
                            ? 'bg-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                        }`}
                      >
                        {lp.title}
                      </button>
                    ))}
                  </div>
                )}

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
                  <div className="flex items-start gap-3">
                    {pPhotos.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (onPreviewPurchasePhoto) {
                            onPreviewPurchasePhoto(pPhotos, activePurchase.title);
                          }
                        }}
                        className="w-18 h-18 rounded-2xl overflow-hidden border border-[#B8AEE3]/50 bg-[#FADCFE]/35 shrink-0"
                        aria-label={`Открыть фото: ${activePurchase.title}`}
                      >
                        <img
                          src={pPhotos[0]}
                          alt={activePurchase.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-[#FADCFE]/45 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0 text-2xl">
                        {pCat?.emoji || '🛍️'}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-display text-base font-semibold text-[#232642] leading-snug break-words">
                        {activePurchase.title}
                      </h3>
                      {hasPrice && activePurchase.price !== null && (
                        <div className="space-y-0.5">
                          <div className="text-lg font-bold text-[#232642] tabular-nums">
                            {formatMoney(activePurchase.price, pCur.symbol)}
                            {secondary && (
                              <span className="ml-2 text-xs font-medium text-[#5D6182]">
                                ≈ {formatMoney(secondary.amount, secondary.currency.symbol)}
                              </span>
                            )}
                          </div>
                          {unitPrice !== null && (
                            <div className="text-xs text-[#5D6182] tabular-nums">
                              Цена за ед.: {formatUnitPrice(unitPrice, pCur.symbol)}
                              {secondaryUnitPrice !== null && secondary
                                ? ` · ≈ ${formatUnitPrice(
                                    secondaryUnitPrice,
                                    secondary.currency.symbol
                                  )}`
                                : ''}
                            </div>
                          )}
                        </div>
                      )}
                      {activePurchase.rating !== undefined &&
                        activePurchase.rating >= 1 &&
                        activePurchase.rating <= 5 && (
                          <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span>{activePurchase.rating} / 5</span>
                          </div>
                        )}
                    </div>
                  </div>

                  {pPhotos.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                      {pPhotos.map((src, idx) => (
                        <button
                          key={`${idx}-${src.slice(0, 20)}`}
                          type="button"
                          onClick={() => {
                            if (onPreviewPurchasePhoto) {
                              onPreviewPurchasePhoto(
                                [src, ...pPhotos.filter((_, pIdx) => pIdx !== idx)],
                                activePurchase.title
                              );
                            }
                          }}
                          className="w-14 h-14 rounded-xl overflow-hidden border border-[#B8AEE3]/45 shrink-0"
                          aria-label={`Фото ${idx + 1}`}
                        >
                          <img
                            src={src}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {detailRows.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {detailRows.map((row) => (
                        <div
                          key={row.label}
                          className="rounded-xl bg-white border border-[#B8AEE3]/35 px-3 py-2"
                        >
                          <div className="text-[11px] font-medium text-[#5D6182]">
                            {row.label}
                          </div>
                          <div className="text-xs font-semibold text-[#232642] break-words mt-0.5">
                            {row.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#A4C6E9]/30 hover:bg-[#A4C6E9]/45 border border-[#A4C6E9]/60 text-xs font-semibold text-[#232642] flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Link2 className="w-4 h-4 text-[#838BCC] shrink-0" />
                        <span className="truncate">Открыть ссылку на товар</span>
                      </span>
                      <ExternalLink className="w-4 h-4 text-[#838BCC] shrink-0" />
                    </a>
                  )}

                  {activePurchase.note?.trim() && (
                    <div className="rounded-xl bg-white border border-[#B8AEE3]/35 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-[#5D6182]">
                        Примечание
                      </div>
                      <p className="text-xs text-[#232642] whitespace-pre-wrap break-words leading-relaxed">
                        {activePurchase.note}
                      </p>
                    </div>
                  )}

                  {activePurchase.attachments && activePurchase.attachments.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#5D6182] flex items-center gap-1">
                        <Paperclip className="w-3.5 h-3.5 text-[#838BCC]" />
                        <span>Вложения</span>
                      </div>
                      {activePurchase.attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() =>
                            openOrDownloadAttachment(att, (dataUrl, attTitle) => {
                              if (onPreviewPurchasePhoto) {
                                onPreviewPurchasePhoto([dataUrl], attTitle);
                              }
                            })
                          }
                          className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#B8AEE3]/35 text-left"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#FADCFE]/45 flex items-center justify-center shrink-0 text-[#838BCC]">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[#232642] truncate">
                              {att.name}
                            </div>
                            <div className="text-[11px] text-[#5D6182] tabular-nums">
                              {formatFileSize(att.size)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div
                  className={`px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] ${
                    onOpenPurchaseEditor ? 'grid grid-cols-2 gap-2.5' : ''
                  }`}
                >
                  {onOpenPurchaseEditor && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkedPurchasePopup(null);
                        setIsEditorOpen(false);
                        onOpenPurchaseEditor(activePurchase);
                      }}
                      className="min-h-[44px] px-3 rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642] inline-flex items-center justify-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#838BCC]" />
                      <span>Редактировать</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLinkedPurchasePopup(null)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
                  >
                    Вернуться к списку
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
