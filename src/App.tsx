import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Baby,
  CalendarClock,
  CalendarDays,
  Droplets,
  Footprints,
  HeartPulse,
  LayoutGrid,
  Lightbulb,
  ListTodo,
  Menu,
  MessageSquareText,
  Pencil,
  Plus,
  Scale,
  Search,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Undo2,
  X,
} from 'lucide-react';
import { AppWishesView } from './components/AppWishesView';
import { BloodPressureView } from './components/BloodPressureView';
import { CalendarView } from './components/CalendarView';
import { CategoryDrawer } from './components/CategoryDrawer';
import { CompareView } from './components/CompareView';
import { DeadlinesView } from './components/DeadlinesView';
import {
  countActiveFilters,
  EMPTY_FILTER,
  FilterSheet,
  SortSheet,
} from './components/FilterSortSheets';
import { HospitalChecklistView } from './components/HospitalChecklistView';
import { KicksTrackerView } from './components/KicksTrackerView';
import { NotesView } from './components/NotesView';
import { OtherTabView, OtherTool } from './components/OtherTabView';
import { PhotoLightbox } from './components/PhotoLightbox';
import { PurchaseRow } from './components/PurchaseRow';
import { PurchaseSheet } from './components/PurchaseSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  OtherSettingsSection,
  ParsedBackupPayload,
  PurchasesSettingsSection,
  SettingsView,
} from './components/SettingsView';
import { TodoChecklistView } from './components/TodoChecklistView';
import { TodoEditorModal } from './components/TodoEditorModal';
import { WaterTrackerView } from './components/WaterTrackerView';
import {
  clearTrashStore,
  createId,
  DEFAULT_HOSPITAL_LISTS,
  DEFAULT_SETTINGS,
  DEFAULT_TODO_LISTS,
  deleteHospitalItem,
  deleteHospitalItemsBatch,
  deleteCalendarEvent,
  deleteKickEntry,
  deleteNoteItem,
  deletePressureEntry,
  deletePurchaseItem,
  deleteTodoItem,
  deleteTodoItemsBatch,
  deleteTrashEntry,
  deleteWaterEntry,
  deleteWishItem,
  loadAllData,
  normalizeMainNavTabs,
  normalizeOtherToolsOrder,
  normalizePressureThreshold,
  normalizeStartTab,
  replaceAllData,
  saveHospitalItem,
  saveHospitalItemsBatch,
  saveCalendarEvent,
  saveKickEntry,
  saveNoteItem,
  savePressureEntry,
  savePurchaseItem,
  saveSettings,
  saveTodoItem,
  saveTodoItemsBatch,
  saveTrashEntriesBatch,
  saveTrashEntry,
  saveWaterEntry,
  saveWishItem,
  sortSizeChart,
} from './db/storage';
import {
  AppSettings,
  BloodPressureEntry,
  CalendarEvent,
  FilterState,
  HospitalCountry,
  HospitalItem,
  HospitalListConfig,
  KickEntry,
  MainTab,
  NoteItem,
  PurchaseItem,
  PurchaseUrgency,
  SortConfig,
  TodoItem,
  TodoListConfig,
  TodoListId,
  TrashEntry,
  WaterEntry,
  WishItem,
} from './types';
import {
  consumeLaunchTargetFromAndroid,
  consumePendingWidgetKicksFromAndroid,
  syncCalendarWidgetSnapshot,
  syncKicksWidgetSnapshot,
} from './utils/androidBridge';
import { convertFromRub, convertToRub, formatMoney } from './utils/currency';
import { getItemPhotos } from './utils/image';
import { useBackLayer } from './utils/backNavigation';
import {
  advanceDeadlineIso,
  formatShortDateLabel,
  getLocalTodayIso,
} from './utils/todoRecurrence';

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [hospitalItems, setHospitalItems] = useState<HospitalItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [pressureEntries, setPressureEntries] = useState<BloodPressureEntry[]>([]);
  const [waterEntries, setWaterEntries] = useState<WaterEntry[]>([]);
  const [kickEntries, setKickEntries] = useState<KickEntry[]>([]);
  const [wishes, setWishes] = useState<WishItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [trash, setTrash] = useState<TrashEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Dynamic navigation tabs (default: planned, actual, other)
  const [activeTab, setActiveTab] = useState<MainTab>('planned');
  const [activeOtherTool, setActiveOtherTool] = useState<OtherTool>('hub');

  // Category drawer selection for both Planned and Actual tabs ('all' or categoryId)
  const [plannedCategoryId, setPlannedCategoryId] = useState<string | 'all'>('all');
  const [actualCategoryId, setActualCategoryId] = useState<string | 'all'>('all');
  const [isCategoryDrawerOpen, setIsCategoryDrawerOpen] = useState(false);

  // Sort & filter state (independent for Planned and Actual tabs; Planned defaults to Priority)
  const [plannedSort, setPlannedSort] = useState<SortConfig>({
    field: 'priority',
    direction: 'asc',
  });
  const [actualSort, setActualSort] = useState<SortConfig>({
    field: 'createdAt',
    direction: 'desc',
  });
  const [plannedFilter, setPlannedFilter] = useState<FilterState>(EMPTY_FILTER);
  const [actualFilter, setActualFilter] = useState<FilterState>(EMPTY_FILTER);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);

  // Purchase edit / create sheet & read-only note popup
  const [isPurchaseSheetOpen, setIsPurchaseSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PurchaseItem | null>(null);
  const [viewingNoteItem, setViewingNoteItem] = useState<PurchaseItem | null>(null);

  // Swipe-left delete confirmation dialog
  const [pendingDeleteItem, setPendingDeleteItem] = useState<PurchaseItem | null>(null);

  // Swipe-to-actual, Archive & Todo completion toasts
  const [movedToast, setMovedToast] = useState<PurchaseItem | null>(null);
  const [archivedToast, setArchivedToast] = useState<{
    item: PurchaseItem;
    archived: boolean;
  } | null>(null);
  const [archivedTodoToast, setArchivedTodoToast] = useState<{
    todo: TodoItem;
    archived: boolean;
  } | null>(null);
  const [recurredTodoToast, setRecurredTodoToast] = useState<{
    completedTodo: TodoItem;
    nextTodo: TodoItem;
  } | null>(null);
  const [completedTodoToast, setCompletedTodoToast] = useState<TodoItem | null>(null);
  const [quickFactTodo, setQuickFactTodo] = useState<TodoItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const archiveToastTimerRef = useRef<number | null>(null);
  const archiveTodoToastTimerRef = useRef<number | null>(null);
  const recurredTodoToastTimerRef = useRef<number | null>(null);
  const completedTodoToastTimerRef = useRef<number | null>(null);

  // Photo lightbox
  const [lightboxItemId, setLightboxItemId] = useState<string | null>(null);
  const [standalonePhotoPreview, setStandalonePhotoPreview] = useState<{
    photos: string[];
    title: string;
    photoTitles?: string[];
    initialIndex?: number;
  } | null>(null);

  // Settings modal (separated between Purchases and Other)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsMode, setSettingsMode] = useState<'purchases' | 'other'>('purchases');
  const [purchasesSettingsSection, setPurchasesSettingsSection] =
    useState<PurchasesSettingsSection>('categories');
  const [otherSettingsSection, setOtherSettingsSection] =
    useState<OtherSettingsSection>('sections');

  useEffect(() => {
    loadAllData().then(
      ({
        items: loadedItems,
        todos: loadedTodos,
        hospitalItems: loadedHospital,
        notes: loadedNotes,
        pressureEntries: loadedPressure,
        waterEntries: loadedWater,
        kickEntries: loadedKicks,
        wishes: loadedWishes,
        calendarEvents: loadedCalendar,
        trash: loadedTrash,
        settings: loadedSettings,
      }) => {
        setItems(loadedItems);
        setTodos(loadedTodos);
        setHospitalItems(loadedHospital);
        setNotes(loadedNotes);
        setPressureEntries(loadedPressure);
        setWaterEntries(loadedWater);
        setKickEntries(loadedKicks);
        setWishes(loadedWishes);
        setCalendarEvents(loadedCalendar);
        setTrash(loadedTrash);
        setSettings(loadedSettings);
        const initialNavTabs = normalizeMainNavTabs(loadedSettings.mainNavTabs);
        const launchTarget = consumeLaunchTargetFromAndroid();
        if (launchTarget) {
          if (initialNavTabs.includes(launchTarget)) {
            setActiveTab(launchTarget);
          } else {
            setActiveTab('other');
            setActiveOtherTool(launchTarget);
          }
        } else {
          setActiveTab(normalizeStartTab(loadedSettings.startTab, initialNavTabs));
        }
        setIsLoaded(true);
      }
    );
  }, []);

  const mainNavTabs = useMemo(
    () => normalizeMainNavTabs(settings.mainNavTabs),
    [settings.mainNavTabs]
  );

  const openSectionFromWidget = useCallback(
    (target: 'kicks' | 'calendar') => {
      if (mainNavTabs.includes(target)) {
        setActiveTab(target);
      } else {
        setActiveTab('other');
        setActiveOtherTool(target);
      }
    },
    [mainNavTabs]
  );

  const syncPendingWidgetKicks = useCallback(async () => {
    const pending = consumePendingWidgetKicksFromAndroid();
    if (pending.length === 0) return;
    const created: KickEntry[] = pending.map((item) => ({
      id: createId('kick'),
      measuredAt: item.measuredAt,
      intensity: item.intensity,
      createdAt: item.measuredAt,
    }));
    await Promise.all(created.map((entry) => saveKickEntry(entry)));
    setKickEntries((prev) =>
      [...created, ...prev].sort((a, b) => b.measuredAt - a.measuredAt)
    );
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    void syncPendingWidgetKicks();

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncPendingWidgetKicks();
      }
    };

    const win = window as unknown as {
      __onWidgetSyncRequested?: () => void;
      __onWidgetLaunchTarget?: (target: string) => void;
    };
    win.__onWidgetSyncRequested = () => {
      void syncPendingWidgetKicks();
    };
    win.__onWidgetLaunchTarget = (target: string) => {
      if (target === 'kicks' || target === 'calendar') {
        openSectionFromWidget(target);
      }
    };

    window.addEventListener('focus', handleVisibleOrFocus);
    document.addEventListener('visibilitychange', handleVisibleOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibleOrFocus);
      document.removeEventListener('visibilitychange', handleVisibleOrFocus);
      if (win.__onWidgetSyncRequested) delete win.__onWidgetSyncRequested;
      if (win.__onWidgetLaunchTarget) delete win.__onWidgetLaunchTarget;
    };
  }, [isLoaded, syncPendingWidgetKicks, openSectionFromWidget]);

  useEffect(() => {
    if (!isLoaded) return;
    syncKicksWidgetSnapshot(kickEntries);
  }, [isLoaded, kickEntries]);

  useEffect(() => {
    if (!isLoaded) return;
    syncCalendarWidgetSnapshot(calendarEvents, todos);
  }, [isLoaded, calendarEvents, todos]);

  useEffect(() => {
    if (!mainNavTabs.includes(activeTab)) {
      setActiveTab('other');
    }
  }, [mainNavTabs, activeTab]);

  const purchaseViewMode: 'planned' | 'actual' | null =
    activeTab === 'planned' ||
    (activeTab === 'other' && activeOtherTool === 'planned')
      ? 'planned'
      : activeTab === 'actual' ||
          (activeTab === 'other' && activeOtherTool === 'actual')
        ? 'actual'
        : null;

  const categoryMap = useMemo(() => {
    return new Map(settings.categories.map((c) => [c.id, c]));
  }, [settings.categories]);

  const actualItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.status === 'actual' && (settings.showArchivedActual || !item.archived)
      ),
    [items, settings.showArchivedActual]
  );

  const plannedItems = useMemo(
    () => items.filter((item) => item.status === 'planned'),
    [items]
  );

  useBackLayer(activeTab === 'other' && activeOtherTool !== 'hub', () =>
    setActiveOtherTool('hub')
  );
  useBackLayer(Boolean(pendingDeleteItem), () => setPendingDeleteItem(null));
  useBackLayer(Boolean(viewingNoteItem), () => setViewingNoteItem(null));

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const trimmed = item.size?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  }, [items]);

  const availableMaterials = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const trimmed = item.material?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items]);

  const availablePurposes = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const trimmed = item.purpose?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const trimmed = item.brand?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items]);

  const availableStores = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const trimmed = item.store?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items]);

  const activeTabItems = useMemo(
    () => (purchaseViewMode === 'actual' ? actualItems : plannedItems),
    [purchaseViewMode, actualItems, plannedItems]
  );

  const filterAvailableSizes = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeTabItems) {
      const trimmed = item.size?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  }, [activeTabItems]);

  const filterAvailableMaterials = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeTabItems) {
      const trimmed = item.material?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [activeTabItems]);

  const filterAvailablePurposes = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeTabItems) {
      const trimmed = item.purpose?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [activeTabItems]);

  const filterAvailableBrands = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeTabItems) {
      const trimmed = item.brand?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [activeTabItems]);

  const filterAvailableStores = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeTabItems) {
      const trimmed = item.store?.trim();
      if (trimmed) set.add(trimmed);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [activeTabItems]);

  useEffect(() => {
    if (
      actualCategoryId !== 'all' &&
      !settings.categories.some((c) => c.id === actualCategoryId)
    ) {
      setActualCategoryId('all');
    }
    if (
      plannedCategoryId !== 'all' &&
      !settings.categories.some((c) => c.id === plannedCategoryId)
    ) {
      setPlannedCategoryId('all');
    }
  }, [actualCategoryId, plannedCategoryId, settings.categories]);

  const selectedCategoryId =
    purchaseViewMode === 'planned' ? plannedCategoryId : actualCategoryId;

  const setSelectedCategoryId = (id: string | 'all') => {
    if (purchaseViewMode === 'planned') {
      setPlannedCategoryId(id);
    } else if (purchaseViewMode === 'actual') {
      setActualCategoryId(id);
    }
  };

  const sort = purchaseViewMode === 'actual' ? actualSort : plannedSort;
  const setSort = (next: SortConfig) => {
    if (purchaseViewMode === 'actual') {
      setActualSort(next);
    } else if (purchaseViewMode === 'planned') {
      setPlannedSort(next);
    }
  };

  const filter = purchaseViewMode === 'actual' ? actualFilter : plannedFilter;
  const setFilter = (next: FilterState) => {
    if (purchaseViewMode === 'actual') {
      setActualFilter(next);
    } else if (purchaseViewMode === 'planned') {
      setPlannedFilter(next);
    }
  };

  const visibleItems = useMemo(() => {
    if (!purchaseViewMode) return [];
    const base = purchaseViewMode === 'planned' ? plannedItems : actualItems;

    const minPrice = filter.minPriceRub.trim()
      ? Number(filter.minPriceRub.replace(',', '.'))
      : null;
    const maxPrice = filter.maxPriceRub.trim()
      ? Number(filter.maxPriceRub.replace(',', '.'))
      : null;
    const searchLower = filter.search.trim().toLowerCase();

    const filtered = base.filter((item) => {
      if (selectedCategoryId !== 'all') {
        if (item.categoryId !== selectedCategoryId) return false;
      }

      if (
        selectedCategoryId === 'all' &&
        filter.categoryIds.length > 0 &&
        !filter.categoryIds.includes(item.categoryId)
      ) {
        return false;
      }

      if (
        filter.currencyCodes.length > 0 &&
        !filter.currencyCodes.includes(item.currencyCode)
      ) {
        return false;
      }

      if (
        filter.sizes.length > 0 &&
        (!item.size || !filter.sizes.includes(item.size.trim()))
      ) {
        return false;
      }

      if (
        filter.materials.length > 0 &&
        (!item.material || !filter.materials.includes(item.material.trim()))
      ) {
        return false;
      }

      if (
        (filter.purposes?.length || 0) > 0 &&
        (!item.purpose || !filter.purposes.includes(item.purpose.trim()))
      ) {
        return false;
      }

      if (
        filter.brands.length > 0 &&
        (!item.brand || !filter.brands.includes(item.brand.trim()))
      ) {
        return false;
      }

      if (
        filter.stores.length > 0 &&
        (!item.store || !filter.stores.includes(item.store.trim()))
      ) {
        return false;
      }

      if (searchLower) {
        const hay = `${item.title} ${item.size || ''} ${item.quantity || ''} ${item.material || ''} ${item.purpose || ''} ${item.brand || ''} ${item.store || ''} ${item.ageLabel || ''} ${item.note || ''}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }

      if (filter.onlyWithPhoto && getItemPhotos(item).length === 0) return false;
      if (filter.onlyWithLink && !item.link) return false;
      if (filter.onlyWithPrice && (item.price === null || item.price <= 0)) return false;
      if (filter.onlyWithAttachments && (!item.attachments || item.attachments.length === 0)) {
        return false;
      }

      if (minPrice !== null && !Number.isNaN(minPrice)) {
        const rub = convertToRub(item.price, item.currencyCode, settings.currencies);
        if (rub === null || rub < minPrice) return false;
      }
      if (maxPrice !== null && !Number.isNaN(maxPrice)) {
        const rub = convertToRub(item.price, item.currencyCode, settings.currencies);
        if (rub === null || rub > maxPrice) return false;
      }

      if (filter.minAgeMonths !== null) {
        if (item.ageMonths === null || item.ageMonths < filter.minAgeMonths) return false;
      }
      if (filter.maxAgeMonths !== null) {
        if (item.ageMonths === null || item.ageMonths > filter.maxAgeMonths) return false;
      }

      if (filter.minRating !== null) {
        if (item.rating === undefined || item.rating < filter.minRating) return false;
      }

      if (
        purchaseViewMode === 'planned' &&
        (filter.urgencies?.length || 0) > 0 &&
        (!item.urgency || !filter.urgencies!.includes(item.urgency))
      ) {
        return false;
      }

      return true;
    });

    const dir = sort.direction === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      switch (sort.field) {
        case 'title':
          return a.title.localeCompare(b.title, 'ru') * dir;
        case 'priceRub': {
          const rubA = convertToRub(a.price, a.currencyCode, settings.currencies);
          const rubB = convertToRub(b.price, b.currencyCode, settings.currencies);
          if (rubA === null && rubB === null) return 0;
          if (rubA === null) return 1;
          if (rubB === null) return -1;
          return (rubA - rubB) * dir;
        }
        case 'category': {
          const nameA = categoryMap.get(a.categoryId)?.name || '';
          const nameB = categoryMap.get(b.categoryId)?.name || '';
          return nameA.localeCompare(nameB, 'ru') * dir;
        }
        case 'size': {
          const sizeA = a.size?.trim() || '';
          const sizeB = b.size?.trim() || '';
          if (!sizeA && !sizeB) return 0;
          if (!sizeA) return 1;
          if (!sizeB) return -1;
          return sizeA.localeCompare(sizeB, 'ru', { numeric: true }) * dir;
        }
        case 'quantity': {
          const qtyA = a.quantity?.trim() || '';
          const qtyB = b.quantity?.trim() || '';
          if (!qtyA && !qtyB) return 0;
          if (!qtyA) return 1;
          if (!qtyB) return -1;
          return qtyA.localeCompare(qtyB, 'ru', { numeric: true }) * dir;
        }
        case 'material': {
          const matA = a.material?.trim() || '';
          const matB = b.material?.trim() || '';
          if (!matA && !matB) return 0;
          if (!matA) return 1;
          if (!matB) return -1;
          return matA.localeCompare(matB, 'ru') * dir;
        }
        case 'purpose': {
          const purA = a.purpose?.trim() || '';
          const purB = b.purpose?.trim() || '';
          if (!purA && !purB) return 0;
          if (!purA) return 1;
          if (!purB) return -1;
          return purA.localeCompare(purB, 'ru') * dir;
        }
        case 'brand': {
          const brandA = a.brand?.trim() || '';
          const brandB = b.brand?.trim() || '';
          if (!brandA && !brandB) return 0;
          if (!brandA) return 1;
          if (!brandB) return -1;
          return brandA.localeCompare(brandB, 'ru') * dir;
        }
        case 'store': {
          const storeA = a.store?.trim() || '';
          const storeB = b.store?.trim() || '';
          if (!storeA && !storeB) return 0;
          if (!storeA) return 1;
          if (!storeB) return -1;
          return storeA.localeCompare(storeB, 'ru') * dir;
        }
        case 'ageMonths': {
          if (a.ageMonths === null && b.ageMonths === null) return 0;
          if (a.ageMonths === null) return 1;
          if (b.ageMonths === null) return -1;
          return (a.ageMonths - b.ageMonths) * dir;
        }
        case 'rating': {
          const rA = a.rating ?? null;
          const rB = b.rating ?? null;
          if (rA === null && rB === null) return 0;
          if (rA === null) return 1;
          if (rB === null) return -1;
          return (rA - rB) * dir;
        }
        case 'hasPhoto':
          return (
            ((getItemPhotos(a).length > 0 ? 1 : 0) -
              (getItemPhotos(b).length > 0 ? 1 : 0)) *
            dir
          );
        case 'hasLink':
          return ((a.link ? 1 : 0) - (b.link ? 1 : 0)) * dir;
        case 'hasAttachments':
          return (
            ((a.attachments && a.attachments.length > 0 ? 1 : 0) -
              (b.attachments && b.attachments.length > 0 ? 1 : 0)) *
            dir
          );
        case 'priority': {
          const rank = (u?: PurchaseUrgency): number =>
            u === 'soon' ? 0 : u === 'upcoming' ? 1 : u === 'later' ? 2 : 3;
          const ra = rank(a.urgency);
          const rb = rank(b.urgency);
          if (ra !== rb) {
            if (ra === 3) return 1;
            if (rb === 3) return -1;
            return (ra - rb) * dir;
          }
          return b.createdAt - a.createdAt;
        }
        case 'createdAt':
        default:
          return (a.createdAt - b.createdAt) * dir;
      }
    });
  }, [
    purchaseViewMode,
    plannedItems,
    actualItems,
    selectedCategoryId,
    filter,
    sort,
    settings.currencies,
    categoryMap,
  ]);

  const totalRub = useMemo(() => {
    return visibleItems.reduce((sum, item) => {
      const rub = convertToRub(item.price, item.currencyCode, settings.currencies);
      return sum + (rub ?? 0);
    }, 0);
  }, [visibleItems, settings.currencies]);

  const secondaryCurrency = useMemo(() => {
    return (
      settings.currencies.find((c) => c.code === settings.secondaryCurrencyForRub) ??
      settings.currencies.find((c) => c.code === 'THB') ??
      settings.currencies.find((c) => c.code !== 'RUB')
    );
  }, [settings.currencies, settings.secondaryCurrencyForRub]);

  const totalSecondary = useMemo(() => {
    if (!secondaryCurrency || totalRub <= 0) return null;
    return convertFromRub(totalRub, secondaryCurrency.code, settings.currencies);
  }, [totalRub, secondaryCurrency, settings.currencies]);

  const handleSavePurchase = async (
    draft: Omit<PurchaseItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => {
    const nextItem: PurchaseItem = {
      ...draft,
      id: draft.id || createId('item'),
      createdAt: draft.createdAt || Date.now(),
    };
    await savePurchaseItem(nextItem);
    setItems((prev) => {
      const exists = prev.some((i) => i.id === nextItem.id);
      return exists
        ? prev.map((i) => (i.id === nextItem.id ? nextItem : i))
        : [nextItem, ...prev];
    });
  };

  const handleMoveToActual = async (item: PurchaseItem) => {
    const updated: PurchaseItem = {
      ...item,
      status: 'actual',
      purchasedAt: item.purchasedAt ?? Date.now(),
    };
    await savePurchaseItem(updated);
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));

    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setMovedToast(item);
    toastTimerRef.current = window.setTimeout(() => {
      setMovedToast(null);
    }, 4000);
  };

  const handleUndoMoveToActual = async () => {
    if (!movedToast) return;
    const restored: PurchaseItem = {
      ...movedToast,
      status: 'planned',
      purchasedAt: undefined,
    };
    await savePurchaseItem(restored);
    setItems((prev) => prev.map((i) => (i.id === restored.id ? restored : i)));
    setMovedToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
  };

  const handleToggleArchivePurchase = async (item: PurchaseItem) => {
    const nextArchived = !item.archived;
    const updated: PurchaseItem = {
      ...item,
      archived: nextArchived || undefined,
      archivedAt: nextArchived ? Date.now() : undefined,
    };
    await savePurchaseItem(updated);
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));

    if (archiveToastTimerRef.current) {
      window.clearTimeout(archiveToastTimerRef.current);
    }
    setArchivedToast({ item: updated, archived: nextArchived });
    archiveToastTimerRef.current = window.setTimeout(() => {
      setArchivedToast(null);
    }, 4000);
  };

  const handleUndoArchiveToast = async () => {
    if (!archivedToast) return;
    const target = archivedToast.item;
    const prevArchived = !archivedToast.archived;
    const restored: PurchaseItem = {
      ...target,
      archived: prevArchived || undefined,
      archivedAt: prevArchived ? target.archivedAt : undefined,
    };
    await savePurchaseItem(restored);
    setItems((prev) => prev.map((i) => (i.id === restored.id ? restored : i)));
    setArchivedToast(null);
    if (archiveToastTimerRef.current) {
      window.clearTimeout(archiveToastTimerRef.current);
    }
  };

  const handleDeletePurchase = async (id: string) => {
    const target = items.find((i) => i.id === id);
    await deletePurchaseItem(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'purchase',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  const handleConfirmPendingDelete = async () => {
    if (!pendingDeleteItem) return;
    const id = pendingDeleteItem.id;
    setPendingDeleteItem(null);
    await handleDeletePurchase(id);
  };

  const handleUpdatePhotosFromLightbox = async (
    itemId: string,
    nextPhotos: string[]
  ) => {
    const target = items.find((i) => i.id === itemId);
    if (!target) return;
    const updated: PurchaseItem = {
      ...target,
      photos: nextPhotos.length > 0 ? nextPhotos : undefined,
      photoDataUrl: nextPhotos[0],
    };
    await savePurchaseItem(updated);
    setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
  };

  const handleSaveSettings = async (next: AppSettings) => {
    await saveSettings(next);
    setSettings(next);
  };

  const handleImportBackup = async (
    importMode: 'replace' | 'merge',
    payload: ParsedBackupPayload
  ) => {
    const {
      items: importedItems,
      settings: importedSettings = {},
      todos: importedTodos,
      hospitalItems: importedHospitalItems,
      notes: importedNotes,
      pressure: importedPressure,
      water: importedWater,
      kicks: importedKicks,
      wishes: importedWishes,
      calendar: importedCalendar,
      trash: importedTrash,
    } = payload;

    const hasPurchases = Array.isArray(importedItems);
    const hasTodos = Array.isArray(importedTodos);
    const hasHospital = Array.isArray(importedHospitalItems);
    const hasNotes = Array.isArray(importedNotes);
    const hasPressure = Array.isArray(importedPressure);
    const hasWater = Array.isArray(importedWater);
    const hasKicks = Array.isArray(importedKicks);
    const hasWishes = Array.isArray(importedWishes);
    const hasCalendar = Array.isArray(importedCalendar);
    const hasTrash = Array.isArray(importedTrash);

    if (importMode === 'replace') {
      const normalizedSettings: AppSettings = {
        ...settings,
        ...(hasPurchases
          ? {
              categories: importedSettings.categories?.length
                ? importedSettings.categories
                : DEFAULT_SETTINGS.categories,
              currencies: importedSettings.currencies?.length
                ? importedSettings.currencies
                : DEFAULT_SETTINGS.currencies,
              sizeChart: Array.isArray(importedSettings.sizeChart)
                ? sortSizeChart(importedSettings.sizeChart)
                : DEFAULT_SETTINGS.sizeChart,
              secondaryCurrencyForRub:
                importedSettings.secondaryCurrencyForRub ||
                DEFAULT_SETTINGS.secondaryCurrencyForRub,
              showArchivedActual: Boolean(importedSettings.showArchivedActual),
            }
          : {}),
        ...(hasTodos
          ? {
              showCompletedTodos: Boolean(importedSettings.showCompletedTodos),
              showArchivedTodos: Boolean(importedSettings.showArchivedTodos),
              todoStrikethroughDone: importedSettings.todoStrikethroughDone ?? true,
              todoLists:
                Array.isArray(importedSettings.todoLists) &&
                importedSettings.todoLists.length > 0
                  ? importedSettings.todoLists
                  : DEFAULT_TODO_LISTS,
              todoSections: {
                ...(importedSettings.todoSections || {}),
              },
              collapsedTodoSections:
                importedSettings.collapsedTodoSections &&
                typeof importedSettings.collapsedTodoSections === 'object'
                  ? importedSettings.collapsedTodoSections
                  : {},
            }
          : {}),
        ...(hasHospital
          ? {
              hospitalStrikethroughPacked:
                importedSettings.hospitalStrikethroughPacked ?? true,
              hospitalLists:
                Array.isArray(importedSettings.hospitalLists) &&
                importedSettings.hospitalLists.length > 0
                  ? importedSettings.hospitalLists
                  : DEFAULT_HOSPITAL_LISTS,
              hospitalSections: {
                ...(importedSettings.hospitalSections || {}),
              },
              collapsedHospitalSections:
                importedSettings.collapsedHospitalSections &&
                typeof importedSettings.collapsedHospitalSections === 'object'
                  ? importedSettings.collapsedHospitalSections
                  : {},
            }
          : {}),
        hiddenOtherTools: Array.isArray(importedSettings.hiddenOtherTools)
          ? importedSettings.hiddenOtherTools
          : settings.hiddenOtherTools,
        otherToolsOrder: Array.isArray(importedSettings.otherToolsOrder)
          ? normalizeOtherToolsOrder(importedSettings.otherToolsOrder)
          : settings.otherToolsOrder,
        mainNavTabs: Array.isArray(importedSettings.mainNavTabs)
          ? normalizeMainNavTabs(importedSettings.mainNavTabs)
          : settings.mainNavTabs,
        startTab: importedSettings.startTab
          ? normalizeStartTab(
              importedSettings.startTab,
              Array.isArray(importedSettings.mainNavTabs)
                ? normalizeMainNavTabs(importedSettings.mainNavTabs)
                : normalizeMainNavTabs(settings.mainNavTabs)
            )
          : settings.startTab,
        ...(hasWater
          ? {
              collapsedWaterDays:
                importedSettings.collapsedWaterDays &&
                typeof importedSettings.collapsedWaterDays === 'object'
                  ? importedSettings.collapsedWaterDays
                  : {},
            }
          : {}),
        ...(hasKicks
          ? {
              kicksSortDirection:
                importedSettings.kicksSortDirection === 'asc' ? 'asc' : 'desc',
              collapsedKickDays:
                importedSettings.collapsedKickDays &&
                typeof importedSettings.collapsedKickDays === 'object'
                  ? importedSettings.collapsedKickDays
                  : {},
            }
          : {}),
        ...(hasPressure
          ? (() => {
              const norm = normalizePressureThreshold(
                importedSettings.pressureThresholdSys,
                importedSettings.pressureThresholdDia
              );
              return {
                pressureThresholdSys: norm.sys,
                pressureThresholdDia: norm.dia,
              };
            })()
          : {}),
      };
      await replaceAllData(
        hasPurchases ? importedItems : undefined,
        normalizedSettings,
        hasTodos ? importedTodos : undefined,
        hasHospital ? importedHospitalItems : undefined,
        hasTrash ? importedTrash : undefined,
        hasNotes ? importedNotes : undefined,
        hasPressure ? importedPressure : undefined,
        hasWater ? importedWater : undefined,
        hasKicks ? importedKicks : undefined,
        hasWishes ? importedWishes : undefined,
        hasCalendar ? importedCalendar : undefined
      );
      if (hasPurchases && importedItems) setItems(importedItems);
      setSettings(normalizedSettings);
      if (hasTodos && importedTodos) setTodos(importedTodos);
      if (hasHospital && importedHospitalItems) {
        setHospitalItems([...importedHospitalItems].sort((a, b) => a.order - b.order));
      }
      if (hasNotes && importedNotes) {
        setNotes(
          [...importedNotes].sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            return b.updatedAt - a.updatedAt;
          })
        );
      }
      if (hasPressure && importedPressure) {
        setPressureEntries([...importedPressure].sort((a, b) => b.measuredAt - a.measuredAt));
      }
      if (hasWater && importedWater) {
        setWaterEntries([...importedWater].sort((a, b) => b.measuredAt - a.measuredAt));
      }
      if (hasKicks && importedKicks) {
        setKickEntries([...importedKicks].sort((a, b) => b.measuredAt - a.measuredAt));
      }
      if (hasWishes && importedWishes) {
        setWishes([...importedWishes].sort((a, b) => b.createdAt - a.createdAt));
      }
      if (hasCalendar && importedCalendar) {
        setCalendarEvents(
          [...importedCalendar].sort((a, b) => {
            const d = a.date.localeCompare(b.date);
            if (d !== 0) return d;
            return (a.time || '').localeCompare(b.time || '');
          })
        );
      }
      if (hasTrash && importedTrash) {
        setTrash([...importedTrash].sort((a, b) => b.deletedAt - a.deletedAt));
      }
      return;
    }

    // Merge mode: append non-duplicate items, todos, hospital items, notes, and merge settings catalogs
    const existingItemIds = new Set(items.map((i) => i.id));
    const mergedItems = hasPurchases && importedItems
      ? [...items, ...importedItems.filter((i) => !existingItemIds.has(i.id))]
      : items;

    const existingTodoIds = new Set(todos.map((t) => t.id));
    const mergedTodos = hasTodos && importedTodos
      ? [...todos, ...importedTodos.filter((t) => !existingTodoIds.has(t.id))]
      : todos;

    const existingHospitalIds = new Set(hospitalItems.map((h) => h.id));
    const mergedHospitalItems = hasHospital && importedHospitalItems
      ? [
          ...hospitalItems,
          ...importedHospitalItems.filter((h) => !existingHospitalIds.has(h.id)),
        ].sort((a, b) => a.order - b.order)
      : hospitalItems;

    const existingNoteIds = new Set(notes.map((n) => n.id));
    const mergedNotes = hasNotes && importedNotes
      ? [...notes, ...importedNotes.filter((n) => !existingNoteIds.has(n.id))].sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        })
      : notes;

    const existingPressureIds = new Set(pressureEntries.map((p) => p.id));
    const mergedPressure = hasPressure && importedPressure
      ? [
          ...pressureEntries,
          ...importedPressure.filter((p) => !existingPressureIds.has(p.id)),
        ].sort((a, b) => b.measuredAt - a.measuredAt)
      : pressureEntries;

    const existingWaterIds = new Set(waterEntries.map((w) => w.id));
    const mergedWater = hasWater && importedWater
      ? [
          ...waterEntries,
          ...importedWater.filter((w) => !existingWaterIds.has(w.id)),
        ].sort((a, b) => b.measuredAt - a.measuredAt)
      : waterEntries;

    const existingKickIds = new Set(kickEntries.map((k) => k.id));
    const mergedKicks = hasKicks && importedKicks
      ? [
          ...kickEntries,
          ...importedKicks.filter((k) => !existingKickIds.has(k.id)),
        ].sort((a, b) => b.measuredAt - a.measuredAt)
      : kickEntries;

    const existingWishIds = new Set(wishes.map((w) => w.id));
    const mergedWishes = hasWishes && importedWishes
      ? [
          ...wishes,
          ...importedWishes.filter((w) => !existingWishIds.has(w.id)),
        ].sort((a, b) => b.createdAt - a.createdAt)
      : wishes;

    const existingCalendarIds = new Set(calendarEvents.map((ev) => ev.id));
    const mergedCalendar = hasCalendar && importedCalendar
      ? [
          ...calendarEvents,
          ...importedCalendar.filter((ev) => !existingCalendarIds.has(ev.id)),
        ].sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          return (a.time || '').localeCompare(b.time || '');
        })
      : calendarEvents;

    const existingTrashIds = new Set(trash.map((tr) => tr.id));
    const mergedTrash = hasTrash && importedTrash
      ? [...trash, ...importedTrash.filter((tr) => !existingTrashIds.has(tr.id))].sort(
          (a, b) => b.deletedAt - a.deletedAt
        )
      : trash;

    // Merge categories
    const catIds = new Set(settings.categories.map((c) => c.id));
    const mergedCategories = [...settings.categories];
    for (const c of importedSettings.categories || []) {
      if (!catIds.has(c.id)) {
        catIds.add(c.id);
        mergedCategories.push({ ...c, order: mergedCategories.length });
      }
    }

    // Merge currencies
    const curCodes = new Set(settings.currencies.map((c) => c.code));
    const mergedCurrencies = [...settings.currencies];
    for (const cur of importedSettings.currencies || []) {
      if (!curCodes.has(cur.code)) {
        curCodes.add(cur.code);
        mergedCurrencies.push(cur);
      }
    }

    // Merge size chart
    const sizeKeys = new Set(
      (settings.sizeChart || []).map(
        (s) => `${s.size.trim().toLowerCase()}::${s.ageLabel.trim().toLowerCase()}`
      )
    );
    const mergedSizeChart = [...(settings.sizeChart || [])];
    for (const entry of importedSettings.sizeChart || []) {
      const k = `${entry.size.trim().toLowerCase()}::${entry.ageLabel.trim().toLowerCase()}`;
      if (!sizeKeys.has(k)) {
        sizeKeys.add(k);
        mergedSizeChart.push(entry);
      }
    }

    // Merge hospital lists & sections
    const curLists = settings.hospitalLists?.length
      ? settings.hospitalLists
      : DEFAULT_HOSPITAL_LISTS;
    const listIds = new Set(curLists.map((l) => l.id));
    const mergedHospitalLists = [...curLists];
    for (const hl of importedSettings.hospitalLists || []) {
      if (!listIds.has(hl.id)) {
        listIds.add(hl.id);
        mergedHospitalLists.push(hl);
      }
    }

    const mergedHospitalSections: Record<string, string[]> = {
      ...(settings.hospitalSections || {}),
    };
    for (const [listId, secs] of Object.entries(importedSettings.hospitalSections || {})) {
      const curSec = mergedHospitalSections[listId] || [];
      const seenSec = new Set(curSec);
      const combined = [...curSec];
      for (const s of secs) {
        if (!seenSec.has(s)) {
          seenSec.add(s);
          combined.push(s);
        }
      }
      mergedHospitalSections[listId] = combined;
    }

    // Merge todo lists & sections
    const curTodoLists = settings.todoLists?.length
      ? settings.todoLists
      : DEFAULT_TODO_LISTS;
    const todoListIds = new Set(curTodoLists.map((l) => l.id));
    const mergedTodoLists = [...curTodoLists];
    for (const tl of importedSettings.todoLists || []) {
      if (!todoListIds.has(tl.id)) {
        todoListIds.add(tl.id);
        mergedTodoLists.push(tl);
      }
    }

    const mergedTodoSections: Record<string, string[]> = {
      ...(settings.todoSections || {}),
    };
    for (const [listId, secs] of Object.entries(importedSettings.todoSections || {})) {
      const curSec = mergedTodoSections[listId] || [];
      const seenSec = new Set(curSec);
      const combined = [...curSec];
      for (const s of secs) {
        if (!seenSec.has(s)) {
          seenSec.add(s);
          combined.push(s);
        }
      }
      mergedTodoSections[listId] = combined;
    }

    const mergedSettings: AppSettings = {
      ...settings,
      categories: mergedCategories,
      currencies: mergedCurrencies,
      sizeChart: sortSizeChart(mergedSizeChart),
      hospitalLists: mergedHospitalLists,
      hospitalSections: mergedHospitalSections,
      collapsedHospitalSections: {
        ...(importedSettings.collapsedHospitalSections || {}),
        ...(settings.collapsedHospitalSections || {}),
      },
      todoLists: mergedTodoLists,
      todoSections: mergedTodoSections,
      collapsedTodoSections: {
        ...(importedSettings.collapsedTodoSections || {}),
        ...(settings.collapsedTodoSections || {}),
      },
      collapsedKickDays: {
        ...(importedSettings.collapsedKickDays || {}),
        ...(settings.collapsedKickDays || {}),
      },
      collapsedWaterDays: {
        ...(importedSettings.collapsedWaterDays || {}),
        ...(settings.collapsedWaterDays || {}),
      },
    };

    await replaceAllData(
      hasPurchases ? mergedItems : undefined,
      mergedSettings,
      hasTodos ? mergedTodos : undefined,
      hasHospital ? mergedHospitalItems : undefined,
      hasTrash ? mergedTrash : undefined,
      hasNotes ? mergedNotes : undefined,
      hasPressure ? mergedPressure : undefined,
      hasWater ? mergedWater : undefined,
      hasKicks ? mergedKicks : undefined,
      hasWishes ? mergedWishes : undefined,
      hasCalendar ? mergedCalendar : undefined
    );
    setItems(mergedItems);
    setTodos(mergedTodos);
    setHospitalItems(mergedHospitalItems);
    setNotes(mergedNotes);
    setPressureEntries(mergedPressure);
    setWaterEntries(mergedWater);
    setKickEntries(mergedKicks);
    setWishes(mergedWishes);
    setCalendarEvents(mergedCalendar);
    setTrash(mergedTrash);
    setSettings(mergedSettings);
  };

  // Todo handlers
  const buildNextRecurringTodo = (completed: TodoItem): TodoItem => {
    const recurrence = completed.recurrence!;
    const nextDeadline = advanceDeadlineIso(completed.deadline, recurrence);
    return {
      ...completed,
      id: createId('todo'),
      done: false,
      completedAt: undefined,
      actualPrice: undefined,
      actualCurrencyCode: undefined,
      archived: undefined,
      archivedAt: undefined,
      deadline: nextDeadline,
      createdAt: Date.now(),
    };
  };

  const showRecurredToast = (completedTodo: TodoItem, nextTodo: TodoItem) => {
    if (recurredTodoToastTimerRef.current) {
      window.clearTimeout(recurredTodoToastTimerRef.current);
    }
    setCompletedTodoToast(null);
    setRecurredTodoToast({ completedTodo, nextTodo });
    recurredTodoToastTimerRef.current = window.setTimeout(() => {
      setRecurredTodoToast(null);
    }, 4500);
  };

  const handleSaveTodo = async (
    draft: Omit<TodoItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => {
    const previous = draft.id ? todos.find((t) => t.id === draft.id) : undefined;
    const nextTodo: TodoItem = {
      ...draft,
      id: draft.id || createId('todo'),
      createdAt: draft.createdAt || Date.now(),
      listId: draft.listId || 'short',
      section: draft.section?.trim() || 'Общее',
      completedAt: draft.done
        ? draft.completedAt?.trim() || getLocalTodayIso()
        : undefined,
    };

    const shouldSpawnNext =
      Boolean(previous && !previous.done) &&
      nextTodo.done &&
      Boolean(nextTodo.recurrence && nextTodo.recurrence !== 'none');

    if (shouldSpawnNext) {
      const recurringNext = buildNextRecurringTodo(nextTodo);
      await saveTodoItemsBatch([nextTodo, recurringNext]);
      setTodos((prev) => [
        recurringNext,
        ...prev.map((t) => (t.id === nextTodo.id ? nextTodo : t)),
      ]);
      showRecurredToast(nextTodo, recurringNext);
      return;
    }

    await saveTodoItem(nextTodo);
    setTodos((prev) => {
      const exists = prev.some((t) => t.id === nextTodo.id);
      return exists ? prev.map((t) => (t.id === nextTodo.id ? nextTodo : t)) : [nextTodo, ...prev];
    });
  };

  const handleToggleTodo = async (id: string) => {
    const target = todos.find((t) => t.id === id);
    if (!target) return;
    const nextDone = !target.done;
    const updated: TodoItem = {
      ...target,
      done: nextDone,
      completedAt: nextDone ? target.completedAt || getLocalTodayIso() : undefined,
    };

    if (nextDone && target.recurrence && target.recurrence !== 'none') {
      const nextTodo = buildNextRecurringTodo(updated);
      await saveTodoItemsBatch([updated, nextTodo]);
      setTodos((prev) => [nextTodo, ...prev.map((t) => (t.id === id ? updated : t))]);
      showRecurredToast(updated, nextTodo);
      return;
    }

    await saveTodoItem(updated);
    setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));

    if (nextDone) {
      if (completedTodoToastTimerRef.current) {
        window.clearTimeout(completedTodoToastTimerRef.current);
      }
      setCompletedTodoToast(updated);
      completedTodoToastTimerRef.current = window.setTimeout(() => {
        setCompletedTodoToast(null);
      }, 4500);
    } else if (completedTodoToast?.id === id) {
      setCompletedTodoToast(null);
    }
  };

  const handleUndoRecurredTodo = async () => {
    if (!recurredTodoToast) return;
    const { completedTodo, nextTodo } = recurredTodoToast;
    const reverted: TodoItem = {
      ...completedTodo,
      done: false,
      completedAt: undefined,
    };
    await saveTodoItem(reverted);
    await deleteTodoItem(nextTodo.id);
    setTodos((prev) =>
      prev
        .filter((t) => t.id !== nextTodo.id)
        .map((t) => (t.id === completedTodo.id ? reverted : t))
    );
    setRecurredTodoToast(null);
    if (recurredTodoToastTimerRef.current) {
      window.clearTimeout(recurredTodoToastTimerRef.current);
    }
  };

  const handleToggleArchiveTodo = async (todo: TodoItem) => {
    const nextArchived = !todo.archived;
    const updated: TodoItem = {
      ...todo,
      archived: nextArchived || undefined,
      archivedAt: nextArchived ? Date.now() : undefined,
    };
    await saveTodoItem(updated);
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? updated : t)));

    if (archiveTodoToastTimerRef.current) {
      window.clearTimeout(archiveTodoToastTimerRef.current);
    }
    setArchivedTodoToast({ todo: updated, archived: nextArchived });
    archiveTodoToastTimerRef.current = window.setTimeout(() => {
      setArchivedTodoToast(null);
    }, 4000);
  };

  const handleUndoArchiveTodoToast = async () => {
    if (!archivedTodoToast) return;
    const target = archivedTodoToast.todo;
    const prevArchived = !archivedTodoToast.archived;
    const restored: TodoItem = {
      ...target,
      archived: prevArchived || undefined,
      archivedAt: prevArchived ? target.archivedAt : undefined,
    };
    await saveTodoItem(restored);
    setTodos((prev) => prev.map((t) => (t.id === restored.id ? restored : t)));
    setArchivedTodoToast(null);
    if (archiveTodoToastTimerRef.current) {
      window.clearTimeout(archiveTodoToastTimerRef.current);
    }
  };

  const handleDeleteTodo = async (id: string) => {
    const target = todos.find((t) => t.id === id);
    await deleteTodoItem(id);
    setTodos((prev) => prev.filter((t) => t.id !== id));
    if (target) {
      const listId = target.listId || 'short';
      const listName = (settings.todoLists || DEFAULT_TODO_LISTS).find(
        (l) => l.id === listId
      )?.name;
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'todo',
        deletedAt: Date.now(),
        item: target,
        todoListName: listName,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  const handleToggleShowCompletedTodos = async () => {
    await handleSaveSettings({
      ...settings,
      showCompletedTodos: !settings.showCompletedTodos,
    });
  };

  const handleToggleShowArchivedTodos = async () => {
    await handleSaveSettings({
      ...settings,
      showArchivedTodos: !settings.showArchivedTodos,
    });
  };

  const handleToggleTodoStrikethroughDone = async () => {
    await handleSaveSettings({
      ...settings,
      todoStrikethroughDone: !(settings.todoStrikethroughDone ?? true),
    });
  };

  const handleUpdateTodoLists = async (nextLists: TodoListConfig[]) => {
    await handleSaveSettings({
      ...settings,
      todoLists: nextLists,
    });
  };

  const handleDeleteTodoList = async (listId: string) => {
    const currentLists = settings.todoLists?.length
      ? settings.todoLists
      : DEFAULT_TODO_LISTS;
    if (currentLists.length <= 1) return;

    const listObj = currentLists.find((l) => l.id === listId);
    let nextLists = currentLists.filter((l) => l.id !== listId);
    if (nextLists.every((l) => l.hidden) && nextLists[0]) {
      nextLists = nextLists.map((l, idx) => (idx === 0 ? { ...l, hidden: false } : l));
    }

    const nextSections = { ...(settings.todoSections || {}) };
    delete nextSections[listId];

    const nextCollapsed: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(settings.collapsedTodoSections || {})) {
      if (!k.startsWith(`${listId}::`)) {
        nextCollapsed[k] = v;
      }
    }

    const fallbackId = currentLists[0]?.id || 'short';
    const itemsInList = todos.filter((t) => (t.listId || fallbackId) === listId);
    if (itemsInList.length > 0) {
      const now = Date.now();
      const entries: TrashEntry[] = itemsInList.map((t) => ({
        id: createId('trash'),
        kind: 'todo',
        deletedAt: now,
        item: t,
        todoListName: listObj?.name,
      }));
      await saveTrashEntriesBatch(entries);
      await deleteTodoItemsBatch(itemsInList.map((t) => t.id));
      setTrash((prev) => [...entries, ...prev]);
      setTodos((prev) => prev.filter((t) => (t.listId || fallbackId) !== listId));
    }

    await handleSaveSettings({
      ...settings,
      todoLists: nextLists,
      todoSections: nextSections,
      collapsedTodoSections: nextCollapsed,
    });
  };

  const handleAddTodoList = async (name: string): Promise<TodoListConfig | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const currentLists = settings.todoLists?.length
      ? settings.todoLists
      : DEFAULT_TODO_LISTS;
    const existing = currentLists.find(
      (l) => l.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;

    const nextList: TodoListConfig = {
      id: createId('tlist'),
      name: trimmed,
    };
    const currentSections = settings.todoSections ?? { short: [], long: [] };
    await handleSaveSettings({
      ...settings,
      todoLists: [...currentLists, nextList],
      todoSections: {
        ...currentSections,
        [nextList.id]: [],
      },
    });
    return nextList;
  };

  const handleAddTodoSection = async (listId: TodoListId, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const currentSections = settings.todoSections ?? { short: [], long: [] };
    const list = currentSections[listId] || [];
    if (list.includes(trimmed)) return;
    await handleSaveSettings({
      ...settings,
      todoSections: {
        ...currentSections,
        [listId]: [...list, trimmed],
      },
    });
  };

  const handleRenameTodoSection = async (
    listId: TodoListId,
    oldName: string,
    newName: string
  ) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;

    const currentSections = settings.todoSections ?? { short: [], long: [] };
    const list = currentSections[listId] || [];
    const updatedList: string[] = [];
    for (const sec of list) {
      const nextName = sec === oldName ? trimmed : sec;
      if (!updatedList.includes(nextName)) {
        updatedList.push(nextName);
      }
    }
    if (!updatedList.includes(trimmed)) {
      updatedList.push(trimmed);
    }

    await handleSaveSettings({
      ...settings,
      todoSections: {
        ...currentSections,
        [listId]: updatedList,
      },
    });

    const fallbackId = settings.todoLists?.[0]?.id || 'short';
    const changedTodos = todos
      .filter(
        (t) =>
          (t.listId || fallbackId) === listId &&
          (t.section?.trim() || 'Общее') === oldName
      )
      .map((t) => ({ ...t, listId: t.listId || listId, section: trimmed }));

    if (changedTodos.length > 0) {
      await saveTodoItemsBatch(changedTodos);
      const changedMap = new Map(changedTodos.map((t) => [t.id, t]));
      setTodos((prev) => prev.map((t) => changedMap.get(t.id) ?? t));
    }
  };

  const handleDeleteTodoSection = async (listId: TodoListId, sectionName: string) => {
    const currentSections = settings.todoSections ?? { short: [], long: [] };
    const nextSectionsForList = (currentSections[listId] || []).filter(
      (sec) => sec !== sectionName
    );
    const nextCollapsed = { ...(settings.collapsedTodoSections || {}) };
    delete nextCollapsed[`${listId}::${sectionName}`];

    const fallbackId = settings.todoLists?.[0]?.id || 'short';
    const itemsInSection = todos.filter(
      (t) =>
        (t.listId || fallbackId) === listId &&
        (t.section?.trim() || 'Общее') === sectionName
    );

    if (itemsInSection.length > 0) {
      const listName = (settings.todoLists || DEFAULT_TODO_LISTS).find(
        (l) => l.id === listId
      )?.name;
      const now = Date.now();
      const entries: TrashEntry[] = itemsInSection.map((t) => ({
        id: createId('trash'),
        kind: 'todo',
        deletedAt: now,
        item: t,
        todoListName: listName,
      }));
      await saveTrashEntriesBatch(entries);
      await deleteTodoItemsBatch(itemsInSection.map((t) => t.id));
      setTrash((prev) => [...entries, ...prev]);
      const removedIds = new Set(itemsInSection.map((t) => t.id));
      setTodos((prev) => prev.filter((t) => !removedIds.has(t.id)));
    }

    await handleSaveSettings({
      ...settings,
      todoSections: {
        ...currentSections,
        [listId]: nextSectionsForList,
      },
      collapsedTodoSections: nextCollapsed,
    });
  };

  const handleChangeCollapsedTodoSections = async (
    nextCollapsed: Record<string, boolean>
  ) => {
    await handleSaveSettings({
      ...settings,
      collapsedTodoSections: nextCollapsed,
    });
  };

  // Hospital checklist handlers
  const handleToggleHospitalPacked = async (id: string) => {
    const target = hospitalItems.find((h) => h.id === id);
    if (!target) return;
    const currentlyPacked =
      target.status !== undefined ? target.status === 'packed' : target.packed;
    const nextPacked = !currentlyPacked;
    const updated: HospitalItem = {
      ...target,
      packed: nextPacked,
      status: nextPacked ? 'packed' : 'none',
    };
    await saveHospitalItem(updated);
    setHospitalItems((prev) => prev.map((h) => (h.id === id ? updated : h)));
  };

  const handleSaveHospitalItem = async (
    draft: Omit<HospitalItem, 'id' | 'order'> & { id?: string; order?: number }
  ) => {
    const maxOrder = hospitalItems.reduce((max, i) => Math.max(max, i.order), -1);
    const next: HospitalItem = {
      ...draft,
      country: draft.country ?? 'russia',
      id: draft.id || createId('hosp'),
      order: draft.order ?? maxOrder + 1,
    };
    await saveHospitalItem(next);
    setHospitalItems((prev) => {
      const exists = prev.some((h) => h.id === next.id);
      const updated = exists
        ? prev.map((h) => (h.id === next.id ? next : h))
        : [...prev, next];
      return updated.sort((a, b) => a.order - b.order);
    });
  };

  const handleReorderHospitalItems = async (
    targetCountry: HospitalCountry,
    orderedCountryItems: HospitalItem[]
  ) => {
    const sortedPrev = [...hospitalItems].sort((a, b) => a.order - b.order);
    let cursor = 0;
    const merged = sortedPrev.map((item) => {
      if ((item.country ?? 'russia') === targetCountry && cursor < orderedCountryItems.length) {
        return orderedCountryItems[cursor++];
      }
      return item;
    });
    while (cursor < orderedCountryItems.length) {
      merged.push(orderedCountryItems[cursor++]);
    }

    const prevMap = new Map(hospitalItems.map((h) => [h.id, h]));
    const changed: HospitalItem[] = [];
    const normalized = merged.map((item, idx) => {
      const nextItem = item.order === idx ? item : { ...item, order: idx };
      const prev = prevMap.get(item.id);
      if (!prev || prev.order !== nextItem.order || prev.category !== nextItem.category) {
        changed.push(nextItem);
      }
      return nextItem;
    });

    setHospitalItems(normalized);
    if (changed.length > 0) {
      await saveHospitalItemsBatch(changed);
    }
  };

  const handleDeleteHospitalItem = async (id: string) => {
    const target = hospitalItems.find((h) => h.id === id);
    await deleteHospitalItem(id);
    setHospitalItems((prev) => prev.filter((h) => h.id !== id));
    if (target) {
      const listName = (settings.hospitalLists || DEFAULT_HOSPITAL_LISTS).find(
        (l) => l.id === (target.country ?? 'russia')
      )?.name;
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'hospital',
        deletedAt: Date.now(),
        item: target,
        hospitalListName: listName,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  const handleToggleHospitalStrikethrough = async () => {
    await handleSaveSettings({
      ...settings,
      hospitalStrikethroughPacked: !(settings.hospitalStrikethroughPacked ?? true),
    });
  };

  const handleUpdateHospitalLists = async (nextLists: HospitalListConfig[]) => {
    await handleSaveSettings({
      ...settings,
      hospitalLists: nextLists,
    });
  };

  const handleDeleteHospitalList = async (listId: string) => {
    const currentLists = settings.hospitalLists?.length
      ? settings.hospitalLists
      : DEFAULT_HOSPITAL_LISTS;
    if (currentLists.length <= 1) return;

    const listObj = currentLists.find((l) => l.id === listId);
    let nextLists = currentLists.filter((l) => l.id !== listId);
    if (nextLists.every((l) => l.hidden) && nextLists[0]) {
      nextLists = nextLists.map((l, idx) => (idx === 0 ? { ...l, hidden: false } : l));
    }

    const nextSections = { ...(settings.hospitalSections || {}) };
    delete nextSections[listId];

    const nextCollapsed: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(settings.collapsedHospitalSections || {})) {
      if (!k.startsWith(`${listId}::`)) {
        nextCollapsed[k] = v;
      }
    }

    const itemsInList = hospitalItems.filter((h) => (h.country ?? 'russia') === listId);
    if (itemsInList.length > 0) {
      const now = Date.now();
      const entries: TrashEntry[] = itemsInList.map((h) => ({
        id: createId('trash'),
        kind: 'hospital',
        deletedAt: now,
        item: h,
        hospitalListName: listObj?.name,
      }));
      await saveTrashEntriesBatch(entries);
      await deleteHospitalItemsBatch(itemsInList.map((h) => h.id));
      setTrash((prev) => [...entries, ...prev]);
      setHospitalItems((prev) => prev.filter((h) => (h.country ?? 'russia') !== listId));
    }

    await handleSaveSettings({
      ...settings,
      hospitalLists: nextLists,
      hospitalSections: nextSections,
      collapsedHospitalSections: nextCollapsed,
    });
  };

  // Notes handlers
  const handleSaveNote = async (
    draft: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextNote: NoteItem = {
      id: draft.id || createId('note'),
      title: draft.title,
      content: draft.content,
      pinned: draft.pinned || undefined,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };
    await saveNoteItem(nextNote);
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === nextNote.id);
      const updated = exists
        ? prev.map((n) => (n.id === nextNote.id ? nextNote : n))
        : [nextNote, ...prev];
      return [...updated].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
    });
  };

  const handleDeleteNote = async (id: string) => {
    const target = notes.find((n) => n.id === id);
    await deleteNoteItem(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'note',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  // Blood pressure handlers
  const handleSavePressureEntry = async (
    draft: Omit<BloodPressureEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextEntry: BloodPressureEntry = {
      id: draft.id || createId('bp'),
      measuredAt: draft.measuredAt,
      systolic: draft.systolic,
      diastolic: draft.diastolic,
      pulse: draft.pulse ?? null,
      arm: draft.arm || undefined,
      note: draft.note?.trim() || undefined,
      createdAt: draft.createdAt || now,
    };
    await savePressureEntry(nextEntry);
    setPressureEntries((prev) => {
      const exists = prev.some((p) => p.id === nextEntry.id);
      const updated = exists
        ? prev.map((p) => (p.id === nextEntry.id ? nextEntry : p))
        : [nextEntry, ...prev];
      return [...updated].sort((a, b) => b.measuredAt - a.measuredAt);
    });
  };

  const handleDeletePressureEntry = async (id: string) => {
    const target = pressureEntries.find((p) => p.id === id);
    await deletePressureEntry(id);
    setPressureEntries((prev) => prev.filter((p) => p.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'pressure',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  const handleUpdatePressureThreshold = async (sys: number, dia: number) => {
    const norm = normalizePressureThreshold(sys, dia);
    await handleSaveSettings({
      ...settings,
      pressureThresholdSys: norm.sys,
      pressureThresholdDia: norm.dia,
    });
  };

  // Water intake handlers
  const handleSaveWaterEntry = async (
    draft: Omit<WaterEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextEntry: WaterEntry = {
      id: draft.id || createId('water'),
      measuredAt: draft.measuredAt,
      amountMl: draft.amountMl,
      note: draft.note?.trim() || undefined,
      createdAt: draft.createdAt || now,
    };
    await saveWaterEntry(nextEntry);
    setWaterEntries((prev) => {
      const exists = prev.some((w) => w.id === nextEntry.id);
      const updated = exists
        ? prev.map((w) => (w.id === nextEntry.id ? nextEntry : w))
        : [nextEntry, ...prev];
      return [...updated].sort((a, b) => b.measuredAt - a.measuredAt);
    });
  };

  const handleDeleteWaterEntry = async (id: string) => {
    const target = waterEntries.find((w) => w.id === id);
    await deleteWaterEntry(id);
    setWaterEntries((prev) => prev.filter((w) => w.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'water',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  // Baby kicks / movements handlers
  const handleSaveKickEntry = async (
    draft: Omit<KickEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextEntry: KickEntry = {
      id: draft.id || createId('kick'),
      measuredAt: draft.measuredAt,
      intensity: draft.intensity || undefined,
      note: draft.note?.trim() || undefined,
      createdAt: draft.createdAt || now,
    };
    await saveKickEntry(nextEntry);
    setKickEntries((prev) => {
      const exists = prev.some((k) => k.id === nextEntry.id);
      const updated = exists
        ? prev.map((k) => (k.id === nextEntry.id ? nextEntry : k))
        : [nextEntry, ...prev];
      return [...updated].sort((a, b) => b.measuredAt - a.measuredAt);
    });
  };

  const handleDeleteKickEntry = async (id: string) => {
    const target = kickEntries.find((k) => k.id === id);
    await deleteKickEntry(id);
    setKickEntries((prev) => prev.filter((k) => k.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'kicks',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  // App wishes handlers
  const handleSaveWish = async (
    draft: Omit<WishItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextWish: WishItem = {
      id: draft.id || createId('wish'),
      text: draft.text,
      done: draft.done || undefined,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };
    await saveWishItem(nextWish);
    setWishes((prev) => {
      const exists = prev.some((w) => w.id === nextWish.id);
      const updated = exists
        ? prev.map((w) => (w.id === nextWish.id ? nextWish : w))
        : [nextWish, ...prev];
      return [...updated].sort((a, b) => b.createdAt - a.createdAt);
    });
  };

  const handleDeleteWish = async (id: string) => {
    const target = wishes.find((w) => w.id === id);
    await deleteWishItem(id);
    setWishes((prev) => prev.filter((w) => w.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'wish',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  // Calendar events handlers
  const handleSaveCalendarEvent = async (
    draft: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => {
    const now = Date.now();
    const nextEvent: CalendarEvent = {
      id: draft.id || createId('cal'),
      title: draft.title,
      date: draft.date,
      endDate: draft.endDate || undefined,
      time: draft.time || undefined,
      allDay: draft.allDay,
      recurrence: draft.recurrence || undefined,
      color: draft.color || 'iris',
      note: draft.note?.trim() || undefined,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };
    await saveCalendarEvent(nextEvent);
    setCalendarEvents((prev) => {
      const exists = prev.some((ev) => ev.id === nextEvent.id);
      const updated = exists
        ? prev.map((ev) => (ev.id === nextEvent.id ? nextEvent : ev))
        : [nextEvent, ...prev];
      return [...updated].sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        if (d !== 0) return d;
        return (a.time || '').localeCompare(b.time || '');
      });
    });
  };

  const handleDeleteCalendarEvent = async (id: string) => {
    const target = calendarEvents.find((ev) => ev.id === id);
    await deleteCalendarEvent(id);
    setCalendarEvents((prev) => prev.filter((ev) => ev.id !== id));
    if (target) {
      const entry: TrashEntry = {
        id: createId('trash'),
        kind: 'calendar',
        deletedAt: Date.now(),
        item: target,
      };
      await saveTrashEntry(entry);
      setTrash((prev) => [entry, ...prev]);
    }
  };

  // Trash restore & delete handlers
  const handleRestoreTrash = async (entryId: string) => {
    const entry = trash.find((e) => e.id === entryId);
    if (!entry) return;

    if (entry.kind === 'purchase') {
      const exists = items.some((i) => i.id === entry.item.id);
      const restored: PurchaseItem = exists
        ? { ...entry.item, id: createId('item') }
        : entry.item;
      await savePurchaseItem(restored);
      setItems((prev) => [restored, ...prev]);
    } else if (entry.kind === 'todo') {
      const listId = entry.item.listId || 'short';
      const secName = entry.item.section?.trim() || 'Общее';
      const currentLists = settings.todoLists?.length
        ? settings.todoLists
        : DEFAULT_TODO_LISTS;
      const listExists = currentLists.some((l) => l.id === listId);
      const currentSections = { ...(settings.todoSections || {}) };
      const secList = currentSections[listId] || [];
      const needsSection = secName && !secList.includes(secName);

      if (!listExists || needsSection) {
        const nextLists = listExists
          ? currentLists
          : [
              ...currentLists,
              { id: listId, name: entry.todoListName || 'Восстановленный список' },
            ];
        if (needsSection) {
          currentSections[listId] = [...secList, secName];
        }
        await handleSaveSettings({
          ...settings,
          todoLists: nextLists,
          todoSections: currentSections,
        });
      }

      const exists = todos.some((t) => t.id === entry.item.id);
      const restored: TodoItem = exists
        ? { ...entry.item, id: createId('todo') }
        : entry.item;
      await saveTodoItem(restored);
      setTodos((prev) => [restored, ...prev]);
    } else if (entry.kind === 'note') {
      const exists = notes.some((n) => n.id === entry.item.id);
      const restored: NoteItem = exists
        ? { ...entry.item, id: createId('note') }
        : entry.item;
      await saveNoteItem(restored);
      setNotes((prev) =>
        [restored, ...prev].sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        })
      );
    } else if (entry.kind === 'hospital') {
      const listId = entry.item.country ?? 'russia';
      const currentLists = settings.hospitalLists?.length
        ? settings.hospitalLists
        : DEFAULT_HOSPITAL_LISTS;
      const listExists = currentLists.some((l) => l.id === listId);
      const currentSections = { ...(settings.hospitalSections || {}) };
      const secList = currentSections[listId] || [];
      const needsSection = entry.item.category && !secList.includes(entry.item.category);

      if (!listExists || needsSection) {
        const nextLists = listExists
          ? currentLists
          : [
              ...currentLists,
              { id: listId, name: entry.hospitalListName || 'Восстановленный список' },
            ];
        if (needsSection) {
          currentSections[listId] = [...secList, entry.item.category];
        }
        await handleSaveSettings({
          ...settings,
          hospitalLists: nextLists,
          hospitalSections: currentSections,
        });
      }

      const exists = hospitalItems.some((h) => h.id === entry.item.id);
      const restored: HospitalItem = exists
        ? { ...entry.item, id: createId('hosp') }
        : entry.item;
      await saveHospitalItem(restored);
      setHospitalItems((prev) => [...prev, restored].sort((a, b) => a.order - b.order));
    } else if (entry.kind === 'pressure') {
      const exists = pressureEntries.some((p) => p.id === entry.item.id);
      const restored: BloodPressureEntry = exists
        ? { ...entry.item, id: createId('bp') }
        : entry.item;
      await savePressureEntry(restored);
      setPressureEntries((prev) =>
        [restored, ...prev].sort((a, b) => b.measuredAt - a.measuredAt)
      );
    } else if (entry.kind === 'water') {
      const exists = waterEntries.some((w) => w.id === entry.item.id);
      const restored: WaterEntry = exists
        ? { ...entry.item, id: createId('water') }
        : entry.item;
      await saveWaterEntry(restored);
      setWaterEntries((prev) =>
        [restored, ...prev].sort((a, b) => b.measuredAt - a.measuredAt)
      );
    } else if (entry.kind === 'kicks') {
      const exists = kickEntries.some((k) => k.id === entry.item.id);
      const restored: KickEntry = exists
        ? { ...entry.item, id: createId('kick') }
        : entry.item;
      await saveKickEntry(restored);
      setKickEntries((prev) =>
        [restored, ...prev].sort((a, b) => b.measuredAt - a.measuredAt)
      );
    } else if (entry.kind === 'wish') {
      const exists = wishes.some((w) => w.id === entry.item.id);
      const restored: WishItem = exists
        ? { ...entry.item, id: createId('wish') }
        : entry.item;
      await saveWishItem(restored);
      setWishes((prev) =>
        [restored, ...prev].sort((a, b) => b.createdAt - a.createdAt)
      );
    } else if (entry.kind === 'calendar') {
      const exists = calendarEvents.some((ev) => ev.id === entry.item.id);
      const restored: CalendarEvent = exists
        ? { ...entry.item, id: createId('cal') }
        : entry.item;
      await saveCalendarEvent(restored);
      setCalendarEvents((prev) =>
        [restored, ...prev].sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          return (a.time || '').localeCompare(b.time || '');
        })
      );
    }

    await deleteTrashEntry(entryId);
    setTrash((prev) => prev.filter((e) => e.id !== entryId));
  };

  const handleDeleteTrashForever = async (entryId: string) => {
    await deleteTrashEntry(entryId);
    setTrash((prev) => prev.filter((e) => e.id !== entryId));
  };

  const handleClearTrash = async () => {
    await clearTrashStore();
    setTrash([]);
  };

  const handleAddHospitalList = async (name: string): Promise<HospitalListConfig | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const currentLists = settings.hospitalLists?.length
      ? settings.hospitalLists
      : DEFAULT_HOSPITAL_LISTS;
    const existing = currentLists.find(
      (l) => l.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;

    const nextList: HospitalListConfig = {
      id: createId('hlist'),
      name: trimmed,
    };
    const currentSections = settings.hospitalSections ?? {
      russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
      thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
    };
    await handleSaveSettings({
      ...settings,
      hospitalLists: [...currentLists, nextList],
      hospitalSections: {
        ...currentSections,
        [nextList.id]: [],
      },
    });
    return nextList;
  };

  const handleAddHospitalSection = async (country: HospitalCountry, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const currentSections = settings.hospitalSections ?? {
      russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
      thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
    };
    const list = currentSections[country] || [];
    if (list.includes(trimmed)) return;
    const nextSettings: AppSettings = {
      ...settings,
      hospitalSections: {
        ...currentSections,
        [country]: [...list, trimmed],
      },
    };
    await handleSaveSettings(nextSettings);
  };

  const handleRenameHospitalSection = async (
    country: HospitalCountry,
    oldName: string,
    newName: string
  ) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;

    const currentSections = settings.hospitalSections ?? {
      russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
      thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
    };
    const list = currentSections[country] || [];
    const updatedList: string[] = [];
    for (const sec of list) {
      const nextName = sec === oldName ? trimmed : sec;
      if (!updatedList.includes(nextName)) {
        updatedList.push(nextName);
      }
    }
    if (!updatedList.includes(trimmed)) {
      updatedList.push(trimmed);
    }

    const nextSettings: AppSettings = {
      ...settings,
      hospitalSections: {
        ...currentSections,
        [country]: updatedList,
      },
    };
    await handleSaveSettings(nextSettings);

    const changedItems = hospitalItems
      .filter((h) => (h.country ?? 'russia') === country && h.category === oldName)
      .map((h) => ({ ...h, category: trimmed }));

    if (changedItems.length > 0) {
      await saveHospitalItemsBatch(changedItems);
      const changedMap = new Map(changedItems.map((h) => [h.id, h]));
      setHospitalItems((prev) => prev.map((h) => changedMap.get(h.id) ?? h));
    }
  };

  const handleDeleteHospitalSection = async (
    country: HospitalCountry,
    sectionName: string
  ) => {
    const currentSections = settings.hospitalSections ?? {
      russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
      thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
    };
    const nextSectionsForCountry = (currentSections[country] || []).filter(
      (sec) => sec !== sectionName
    );
    const nextCollapsed = { ...(settings.collapsedHospitalSections || {}) };
    delete nextCollapsed[`${country}::${sectionName}`];

    const itemsInSection = hospitalItems.filter(
      (h) => (h.country ?? 'russia') === country && h.category === sectionName
    );
    if (itemsInSection.length > 0) {
      const listName = (settings.hospitalLists || DEFAULT_HOSPITAL_LISTS).find(
        (l) => l.id === country
      )?.name;
      const now = Date.now();
      const entries: TrashEntry[] = itemsInSection.map((h) => ({
        id: createId('trash'),
        kind: 'hospital',
        deletedAt: now,
        item: h,
        hospitalListName: listName,
      }));
      await saveTrashEntriesBatch(entries);
      await deleteHospitalItemsBatch(itemsInSection.map((h) => h.id));
      setTrash((prev) => [...entries, ...prev]);
      const removedIds = new Set(itemsInSection.map((h) => h.id));
      setHospitalItems((prev) => prev.filter((h) => !removedIds.has(h.id)));
    }

    await handleSaveSettings({
      ...settings,
      hospitalSections: {
        ...currentSections,
        [country]: nextSectionsForCountry,
      },
      collapsedHospitalSections: nextCollapsed,
    });
  };

  const handleChangeCollapsedHospitalSections = async (
    nextCollapsed: Record<string, boolean>
  ) => {
    await handleSaveSettings({
      ...settings,
      collapsedHospitalSections: nextCollapsed,
    });
  };

  const handleCopyHospitalToPlanned = async (hosp: HospitalItem): Promise<PurchaseItem> => {
    const noteParts = [hosp.category, hosp.whenToBuy, hosp.importance, hosp.comment]
      .map((s) => s?.trim())
      .filter(Boolean);
    const nextPurchase: PurchaseItem = {
      id: createId('item'),
      status: 'planned',
      title: hosp.title,
      price: null,
      currencyCode: 'RUB',
      categoryId: settings.categories[0]?.id || '',
      ageMonths: null,
      quantity: hosp.quantity?.trim() || undefined,
      note: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      createdAt: Date.now(),
    };
    await savePurchaseItem(nextPurchase);
    setItems((prev) => [nextPurchase, ...prev]);
    return nextPurchase;
  };

  const handleChangeKicksSortDirection = async (dir: 'desc' | 'asc') => {
    await handleSaveSettings({
      ...settings,
      kicksSortDirection: dir,
    });
  };

  const handleChangeCollapsedKickDays = async (next: Record<string, boolean>) => {
    await handleSaveSettings({
      ...settings,
      collapsedKickDays: next,
    });
  };

  const handleChangeCollapsedWaterDays = async (next: Record<string, boolean>) => {
    await handleSaveSettings({
      ...settings,
      collapsedWaterDays: next,
    });
  };

  const activeCategoryObj =
    purchaseViewMode !== null && selectedCategoryId !== 'all'
      ? categoryMap.get(selectedCategoryId)
      : undefined;

  const activeFilterCount = countActiveFilters(
    filter,
    purchaseViewMode !== null && selectedCategoryId !== 'all',
    true
  );

  const lightboxItem = lightboxItemId
    ? items.find((i) => i.id === lightboxItemId) ?? null
    : null;

  const isSortActive =
    purchaseViewMode === 'planned'
      ? sort.field !== 'priority' || sort.direction !== 'asc'
      : sort.field !== 'createdAt' || sort.direction !== 'desc';

  const TAB_META: Record<
    MainTab,
    { label: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    planned: { label: 'Планируемые', Icon: Sparkles },
    actual: { label: 'Фактические', Icon: ShoppingBag },
    other: { label: 'Другое', Icon: LayoutGrid },
    todos: { label: 'Список дел', Icon: ListTodo },
    deadlines: { label: 'Дедлайны', Icon: CalendarClock },
    calendar: { label: 'Календарь', Icon: CalendarDays },
    hospital: { label: 'В роддом', Icon: Baby },
    notes: { label: 'Заметки', Icon: StickyNote },
    wishes: { label: 'Пожелания', Icon: Lightbulb },
    pressure: { label: 'Давление', Icon: HeartPulse },
    water: { label: 'Вода', Icon: Droplets },
    kicks: { label: 'Толчки', Icon: Footprints },
    compare: { label: 'Сравнить', Icon: Scale },
  };

  const headerTitle =
    purchaseViewMode !== null
      ? activeCategoryObj
        ? `${activeCategoryObj.emoji} ${activeCategoryObj.name}`
        : purchaseViewMode === 'planned'
          ? 'Планируемые'
          : 'Фактические'
      : activeTab === 'other'
        ? activeOtherTool === 'hub'
          ? 'Другое'
          : TAB_META[activeOtherTool]?.label || 'Другое'
        : TAB_META[activeTab]?.label || 'Другое';

  const mobileNavGridClass =
    mainNavTabs.length <= 2
      ? 'grid grid-cols-2'
      : mainNavTabs.length === 3
        ? 'grid grid-cols-3'
        : mainNavTabs.length === 4
          ? 'grid grid-cols-4'
          : 'flex items-stretch overflow-x-auto';

  const showHeaderSettingsButton =
    purchaseViewMode !== null ||
    activeTab !== 'other' ||
    activeOtherTool === 'hub';

  const pendingDeleteCategory = pendingDeleteItem
    ? categoryMap.get(pendingDeleteItem.categoryId)
    : undefined;

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col bg-gradient-to-b from-[#FEFDF9] via-[#F5F7FC] to-[#FADCFE]/25 text-[#232642]">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#FEFDF9]/90 backdrop-blur-md border-b border-[#B8AEE3]/35">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
          {/* Left slot */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {activeTab === 'other' &&
              (activeOtherTool === 'wishes' ||
                activeOtherTool === 'planned' ||
                activeOtherTool === 'actual') && (
                <button
                  type="button"
                  onClick={() => setActiveOtherTool('hub')}
                  className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 active:scale-95 transition-transform shrink-0"
                  aria-label="Назад"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
            {purchaseViewMode !== null && (
              <button
                type="button"
                onClick={() => setIsCategoryDrawerOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#232642] hover:bg-[#B8AEE3]/20 active:scale-95 transition-transform shrink-0"
                aria-label="Открыть категории"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight truncate">
              {headerTitle}
            </h1>
          </div>

          {/* Desktop Navigation Tabs (customizable order & placement) */}
          <nav className="hidden md:flex items-center gap-1 p-1 bg-[#B8AEE3]/25 rounded-xl shrink-0 max-w-[62vw] overflow-x-auto">
            {mainNavTabs.map((tab) => {
              const meta = TAB_META[tab];
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (tab === 'other' && activeTab === 'other') {
                      setActiveOtherTool('hub');
                    }
                    setActiveTab(tab);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab
                      ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                      : 'text-[#5D6182] hover:text-[#232642]'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </nav>

          {/* Right slot: Settings gear */}
          {showHeaderSettingsButton && (
            <div className="flex items-center gap-1 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton compact />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (purchaseViewMode !== null) {
                    setSettingsMode('purchases');
                    setPurchasesSettingsSection('categories');
                  } else {
                    setSettingsMode('other');
                    setOtherSettingsSection('sections');
                  }
                  setIsSettingsOpen(true);
                }}
                className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-[#232642] hover:bg-[#B8AEE3]/20 active:scale-95 transition-transform"
                aria-label="Настройки"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-12">
        {purchaseViewMode !== null ? (
          <div className="lg:flex lg:items-stretch lg:rounded-2xl lg:border lg:border-[#B8AEE3]/40 lg:bg-[#FEFDF9] lg:overflow-hidden lg:min-h-[calc(100dvh-140px)]">
            {/* Left Category Panel for both Planned and Actual Purchases */}
            <CategoryDrawer
              isOpen={isCategoryDrawerOpen}
              selectedCategoryId={selectedCategoryId}
              categories={settings.categories}
              items={purchaseViewMode === 'planned' ? plannedItems : actualItems}
              currencies={settings.currencies}
              onSelectCategory={setSelectedCategoryId}
              onClose={() => setIsCategoryDrawerOpen(false)}
              onOpenCategorySettings={() => {
                setSettingsMode('purchases');
                setPurchasesSettingsSection('categories');
                setIsSettingsOpen(true);
              }}
            />

            {/* List Column */}
            <div className="flex-1 min-w-0 lg:p-5 space-y-2.5">
              {/* Search Bar + Compact Side-by-Side Filter & Sort Controls */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filter.search}
                    onChange={(e) => setFilter({ ...filter, search: e.target.value })}
                    placeholder="Поиск по названию"
                    className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  {filter.search && (
                    <button
                      type="button"
                      onClick={() => setFilter({ ...filter, search: '' })}
                      aria-label="Очистить поиск"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#232642]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsFilterOpen(true)}
                  aria-label="Фильтр"
                  className={`relative min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                    activeFilterCount > 0
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {activeFilterCount > 0 && (
                    <span className="ml-1 text-[11px] font-bold tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsSortOpen(true)}
                  aria-label="Сортировка"
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                    isSortActive
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                  }`}
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>

                {/* Desktop Add Button */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setIsPurchaseSheetOpen(true);
                  }}
                  className="hidden md:inline-flex min-h-[44px] items-center gap-1.5 px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold whitespace-nowrap shrink-0 active:scale-[0.98] transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Добавить</span>
                </button>
              </div>

              {/* Compact Summary Line (total sum only) */}
              {totalRub > 0 && (
                <div className="flex items-center gap-1 px-1 text-xs text-[#5D6182] min-w-0">
                  <span className="tabular-nums truncate font-medium">
                    Итого: {formatMoney(totalRub, '₽')}
                    {totalSecondary !== null &&
                      secondaryCurrency &&
                      totalSecondary > 0 &&
                      ` · ≈ ${formatMoney(totalSecondary, secondaryCurrency.symbol)}`}
                  </span>
                </div>
              )}

              {/* Purchase List */}
              {!isLoaded ? (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] p-8 text-center text-sm text-[#5D6182]">
                  Загрузка…
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] px-6 py-12 text-center space-y-3">
                  <div
                    className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center text-[#838BCC] ${
                      purchaseViewMode === 'planned' ? 'bg-[#FADCFE]/55' : 'bg-[#B8AEE3]/30'
                    }`}
                  >
                    {purchaseViewMode === 'planned' ? (
                      <Sparkles className="w-6 h-6" />
                    ) : (
                      <ShoppingBag className="w-6 h-6" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#232642]">
                      {activeFilterCount > 0 || filter.search.trim()
                        ? 'Ничего не найдено'
                        : activeCategoryObj
                          ? `В категории «${activeCategoryObj.name}» пока пусто`
                          : purchaseViewMode === 'planned'
                            ? 'Список планируемых покупок пуст'
                            : 'Фактических покупок пока нет'}
                    </p>
                    <p className="text-xs text-[#5D6182]">
                      {activeFilterCount > 0 || filter.search.trim()
                        ? 'Попробуйте изменить поиск или фильтр'
                        : 'Нажмите «+», чтобы добавить первую покупку'}
                    </p>
                  </div>
                  {activeFilterCount > 0 || filter.search.trim() ? (
                    <button
                      type="button"
                      onClick={() => setFilter(EMPTY_FILTER)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#B8AEE3]/50 text-xs font-semibold text-[#232642] hover:bg-[#FADCFE]/25"
                    >
                      Сбросить
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(null);
                        setIsPurchaseSheetOpen(true);
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Добавить покупку</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] overflow-hidden">
                  {visibleItems.map((item) => (
                    <PurchaseRow
                      key={item.id}
                      item={item}
                      category={categoryMap.get(item.categoryId)}
                      currencies={settings.currencies}
                      secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
                      hideCategoryLabel={selectedCategoryId !== 'all'}
                      onOpenDetails={(selected) => {
                        setEditingItem(selected);
                        setIsPurchaseSheetOpen(true);
                      }}
                      onOpenPhoto={(selected) => {
                        setLightboxItemId(selected.id);
                      }}
                      onOpenNote={(selected) => {
                        setViewingNoteItem(selected);
                      }}
                      onMoveToActual={
                        purchaseViewMode === 'planned' ? handleMoveToActual : undefined
                      }
                      onToggleArchive={
                        purchaseViewMode === 'actual' ? handleToggleArchivePurchase : undefined
                      }
                      onRequestDelete={setPendingDeleteItem}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'other' ? (
          <OtherTabView
            activeTool={activeOtherTool}
            onSelectTool={setActiveOtherTool}
            mainNavTabs={mainNavTabs}
            hiddenTools={settings.hiddenOtherTools || []}
            toolsOrder={settings.otherToolsOrder}
            onOpenOtherSettings={() => {
              setSettingsMode('other');
              setOtherSettingsSection('sections');
              setIsSettingsOpen(true);
            }}
            items={items}
            onOpenPurchaseEditor={(purchase) => {
              setEditingItem(purchase);
              setIsPurchaseSheetOpen(true);
            }}
            categories={settings.categories}
            currencies={settings.currencies}
            secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
            todos={todos}
            todoLists={settings.todoLists?.length ? settings.todoLists : DEFAULT_TODO_LISTS}
            todoSections={settings.todoSections ?? { short: [], long: [] }}
            collapsedTodoSections={settings.collapsedTodoSections ?? {}}
            showCompletedTodos={settings.showCompletedTodos}
            showArchivedTodos={Boolean(settings.showArchivedTodos)}
            todoStrikethroughDone={settings.todoStrikethroughDone ?? true}
            onChangeCollapsedTodoSections={handleChangeCollapsedTodoSections}
            onToggleShowCompleted={handleToggleShowCompletedTodos}
            onToggleShowArchivedTodos={handleToggleShowArchivedTodos}
            onToggleTodoStrikethroughDone={handleToggleTodoStrikethroughDone}
            onUpdateTodoLists={handleUpdateTodoLists}
            onDeleteTodoList={handleDeleteTodoList}
            onSaveTodo={handleSaveTodo}
            onToggleTodo={handleToggleTodo}
            onToggleArchiveTodo={handleToggleArchiveTodo}
            onDeleteTodo={handleDeleteTodo}
            onAddTodoList={handleAddTodoList}
            onAddTodoSection={handleAddTodoSection}
            onRenameTodoSection={handleRenameTodoSection}
            onDeleteTodoSection={handleDeleteTodoSection}
            hospitalItems={hospitalItems}
            hospitalLists={
              settings.hospitalLists?.length ? settings.hospitalLists : DEFAULT_HOSPITAL_LISTS
            }
            hospitalSections={
              settings.hospitalSections ?? {
                russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
                thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
              }
            }
            collapsedHospitalSections={settings.collapsedHospitalSections ?? {}}
            hospitalStrikethroughPacked={settings.hospitalStrikethroughPacked ?? true}
            onChangeCollapsedHospitalSections={handleChangeCollapsedHospitalSections}
            onToggleHospitalStrikethroughPacked={handleToggleHospitalStrikethrough}
            onUpdateHospitalLists={handleUpdateHospitalLists}
            onDeleteHospitalList={handleDeleteHospitalList}
            onToggleHospitalPacked={handleToggleHospitalPacked}
            onSaveHospitalItem={handleSaveHospitalItem}
            onReorderHospitalItems={handleReorderHospitalItems}
            onDeleteHospitalItem={handleDeleteHospitalItem}
            onCopyHospitalToPlanned={handleCopyHospitalToPlanned}
            onAddHospitalList={handleAddHospitalList}
            onAddHospitalSection={handleAddHospitalSection}
            onRenameHospitalSection={handleRenameHospitalSection}
            onDeleteHospitalSection={handleDeleteHospitalSection}
            notes={notes}
            onSaveNote={handleSaveNote}
            onDeleteNote={handleDeleteNote}
            pressureEntries={pressureEntries}
            pressureThresholdSys={settings.pressureThresholdSys ?? 140}
            pressureThresholdDia={settings.pressureThresholdDia ?? 90}
            onUpdatePressureThreshold={handleUpdatePressureThreshold}
            onSavePressureEntry={handleSavePressureEntry}
            onDeletePressureEntry={handleDeletePressureEntry}
            waterEntries={waterEntries}
            collapsedWaterDays={settings.collapsedWaterDays ?? {}}
            onChangeCollapsedWaterDays={handleChangeCollapsedWaterDays}
            onSaveWaterEntry={handleSaveWaterEntry}
            onDeleteWaterEntry={handleDeleteWaterEntry}
            kickEntries={kickEntries}
            kicksSortDirection={settings.kicksSortDirection ?? 'desc'}
            collapsedKickDays={settings.collapsedKickDays ?? {}}
            onChangeKicksSortDirection={handleChangeKicksSortDirection}
            onChangeCollapsedKickDays={handleChangeCollapsedKickDays}
            onSaveKickEntry={handleSaveKickEntry}
            onDeleteKickEntry={handleDeleteKickEntry}
            wishes={wishes}
            onSaveWish={handleSaveWish}
            onDeleteWish={handleDeleteWish}
            calendarEvents={calendarEvents}
            onSaveCalendarEvent={handleSaveCalendarEvent}
            onDeleteCalendarEvent={handleDeleteCalendarEvent}
            onPreviewPurchasePhoto={(photos, title, photoTitles) =>
              setStandalonePhotoPreview({ photos, title, photoTitles, initialIndex: 0 })
            }
          />
        ) : activeTab === 'todos' ? (
          <TodoChecklistView
            todos={todos}
            todoLists={settings.todoLists?.length ? settings.todoLists : DEFAULT_TODO_LISTS}
            todoSections={settings.todoSections ?? { short: [], long: [] }}
            collapsedSections={settings.collapsedTodoSections ?? {}}
            showCompleted={settings.showCompletedTodos}
            showArchived={Boolean(settings.showArchivedTodos)}
            strikethroughDone={settings.todoStrikethroughDone ?? true}
            currencies={settings.currencies}
            secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
            onChangeCollapsedSections={handleChangeCollapsedTodoSections}
            onToggleShowCompleted={handleToggleShowCompletedTodos}
            onToggleShowArchived={handleToggleShowArchivedTodos}
            onToggleStrikethroughDone={handleToggleTodoStrikethroughDone}
            onUpdateLists={handleUpdateTodoLists}
            onDeleteList={handleDeleteTodoList}
            onToggleTodo={handleToggleTodo}
            onToggleArchiveTodo={handleToggleArchiveTodo}
            onSaveTodo={handleSaveTodo}
            onDeleteTodo={handleDeleteTodo}
            onAddList={handleAddTodoList}
            onAddSection={handleAddTodoSection}
            onRenameSection={handleRenameTodoSection}
            onDeleteSection={handleDeleteTodoSection}
          />
        ) : activeTab === 'deadlines' ? (
          <DeadlinesView
            todos={todos}
            todoLists={settings.todoLists?.length ? settings.todoLists : DEFAULT_TODO_LISTS}
            todoSections={settings.todoSections ?? { short: [], long: [] }}
            strikethroughDone={settings.todoStrikethroughDone ?? true}
            currencies={settings.currencies}
            secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
            onToggleTodo={handleToggleTodo}
            onToggleArchiveTodo={handleToggleArchiveTodo}
            onSaveTodo={handleSaveTodo}
            onDeleteTodo={handleDeleteTodo}
            onAddSection={handleAddTodoSection}
          />
        ) : activeTab === 'calendar' ? (
          <CalendarView
            events={calendarEvents}
            todos={todos}
            onSaveEvent={handleSaveCalendarEvent}
            onDeleteEvent={handleDeleteCalendarEvent}
            onToggleTodo={handleToggleTodo}
          />
        ) : activeTab === 'hospital' ? (
          <HospitalChecklistView
            items={hospitalItems}
            hospitalLists={
              settings.hospitalLists?.length ? settings.hospitalLists : DEFAULT_HOSPITAL_LISTS
            }
            hospitalSections={
              settings.hospitalSections ?? {
                russia: DEFAULT_SETTINGS.hospitalSections?.russia || [],
                thailand: DEFAULT_SETTINGS.hospitalSections?.thailand || [],
              }
            }
            collapsedSections={settings.collapsedHospitalSections ?? {}}
            strikethroughPacked={settings.hospitalStrikethroughPacked ?? true}
            purchaseItems={items}
            purchaseCategories={settings.categories}
            purchaseCurrencies={settings.currencies}
            secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
            onChangeCollapsedSections={handleChangeCollapsedHospitalSections}
            onToggleStrikethroughPacked={handleToggleHospitalStrikethrough}
            onUpdateLists={handleUpdateHospitalLists}
            onDeleteList={handleDeleteHospitalList}
            onTogglePacked={handleToggleHospitalPacked}
            onSaveItem={handleSaveHospitalItem}
            onReorderItems={handleReorderHospitalItems}
            onDeleteItem={handleDeleteHospitalItem}
            onCopyToPlanned={handleCopyHospitalToPlanned}
            onAddList={handleAddHospitalList}
            onAddSection={handleAddHospitalSection}
            onRenameSection={handleRenameHospitalSection}
            onDeleteSection={handleDeleteHospitalSection}
            onPreviewPurchasePhoto={(photos, title, photoTitles) =>
              setStandalonePhotoPreview({ photos, title, photoTitles, initialIndex: 0 })
            }
            onOpenPurchaseEditor={(purchase) => {
              setEditingItem(purchase);
              setIsPurchaseSheetOpen(true);
            }}
          />
        ) : activeTab === 'notes' ? (
          <NotesView
            notes={notes}
            onSaveNote={handleSaveNote}
            onDeleteNote={handleDeleteNote}
          />
        ) : activeTab === 'wishes' ? (
          <AppWishesView
            wishes={wishes}
            onSaveWish={handleSaveWish}
            onDeleteWish={handleDeleteWish}
          />
        ) : activeTab === 'pressure' ? (
          <BloodPressureView
            entries={pressureEntries}
            thresholdSys={settings.pressureThresholdSys ?? 140}
            thresholdDia={settings.pressureThresholdDia ?? 90}
            onUpdateThreshold={handleUpdatePressureThreshold}
            onSaveEntry={handleSavePressureEntry}
            onDeleteEntry={handleDeletePressureEntry}
          />
        ) : activeTab === 'water' ? (
          <WaterTrackerView
            entries={waterEntries}
            collapsedDays={settings.collapsedWaterDays ?? {}}
            onChangeCollapsedDays={handleChangeCollapsedWaterDays}
            onSaveEntry={handleSaveWaterEntry}
            onDeleteEntry={handleDeleteWaterEntry}
          />
        ) : activeTab === 'kicks' ? (
          <KicksTrackerView
            entries={kickEntries}
            sortDirection={settings.kicksSortDirection ?? 'desc'}
            collapsedDays={settings.collapsedKickDays ?? {}}
            onChangeSortDirection={handleChangeKicksSortDirection}
            onChangeCollapsedDays={handleChangeCollapsedKickDays}
            onSaveEntry={handleSaveKickEntry}
            onDeleteEntry={handleDeleteKickEntry}
          />
        ) : (
          <CompareView
            items={items}
            categories={settings.categories}
            currencies={settings.currencies}
          />
        )}
      </main>

      {/* Undo Toast after swipe-to-actual */}
      {movedToast && (
        <div className="fixed left-3 right-3 bottom-20 md:bottom-6 md:left-auto md:right-6 z-40 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#232642] text-[#FEFDF9] shadow-xl max-w-md md:w-80">
          <span className="text-xs font-medium truncate">
            «{movedToast.title}» в фактических
          </span>
          <button
            type="button"
            onClick={handleUndoMoveToActual}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FADCFE] whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Отменить</span>
          </button>
        </div>
      )}

      {/* Undo Toast after swipe-left archive/unarchive */}
      {archivedToast && !movedToast && (
        <div className="fixed left-3 right-3 bottom-20 md:bottom-6 md:left-auto md:right-6 z-40 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#232642] text-[#FEFDF9] shadow-xl max-w-md md:w-80">
          <span className="text-xs font-medium truncate">
            «{archivedToast.item.title}»{' '}
            {archivedToast.archived ? 'перенесено в архив' : 'возвращено из архива'}
          </span>
          <button
            type="button"
            onClick={handleUndoArchiveToast}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FADCFE] whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Отменить</span>
          </button>
        </div>
      )}

      {/* Undo Toast after swipe-left archive/unarchive on todos */}
      {archivedTodoToast && !movedToast && !archivedToast && (
        <div className="fixed left-3 right-3 bottom-20 md:bottom-6 md:left-auto md:right-6 z-40 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#232642] text-[#FEFDF9] shadow-xl max-w-md md:w-80">
          <span className="text-xs font-medium truncate">
            «{archivedTodoToast.todo.text}»{' '}
            {archivedTodoToast.archived ? 'перенесено в архив' : 'возвращено из архива'}
          </span>
          <button
            type="button"
            onClick={handleUndoArchiveTodoToast}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FADCFE] whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Отменить</span>
          </button>
        </div>
      )}

      {/* Undo Toast after completing a recurring todo */}
      {recurredTodoToast && !movedToast && !archivedToast && !archivedTodoToast && (
        <div className="fixed left-3 right-3 bottom-20 md:bottom-6 md:left-auto md:right-6 z-40 flex items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-[#232642] text-[#FEFDF9] shadow-xl max-w-md md:w-96">
          <span className="text-xs font-medium truncate">
            Повтор создан
            {recurredTodoToast.nextTodo.deadline
              ? `: ${formatShortDateLabel(recurredTodoToast.nextTodo.deadline)}`
              : ''}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = recurredTodoToast.completedTodo;
                setRecurredTodoToast(null);
                setQuickFactTodo(target);
              }}
              className="text-xs font-semibold text-[#FADCFE] whitespace-nowrap"
            >
              Факт
            </button>
            <button
              type="button"
              onClick={handleUndoRecurredTodo}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C7F3F6] whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Отменить</span>
            </button>
          </div>
        </div>
      )}

      {/* Quick Fact Prompt Toast after completing a regular todo */}
      {completedTodoToast &&
        !movedToast &&
        !archivedToast &&
        !archivedTodoToast &&
        !recurredTodoToast && (
          <div className="fixed left-3 right-3 bottom-20 md:bottom-6 md:left-auto md:right-6 z-40 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#232642] text-[#FEFDF9] shadow-xl max-w-md md:w-88">
            <span className="text-xs font-medium truncate">
              Выполнено: «{completedTodoToast.text}»
            </span>
            <button
              type="button"
              onClick={() => {
                const target = completedTodoToast;
                setCompletedTodoToast(null);
                setQuickFactTodo(target);
              }}
              className="text-xs font-semibold text-[#C7F3F6] whitespace-nowrap shrink-0"
            >
              Указать факт
            </button>
          </div>
        )}

      {/* Mobile Floating Add CTA in Thumb Zone (only on purchases views) */}
      {purchaseViewMode !== null && (
        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setIsPurchaseSheetOpen(true);
          }}
          aria-label="Добавить покупку"
          className="md:hidden fixed right-3 bottom-[4.5rem] z-30 w-11 h-11 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] shadow-md shadow-[#838BCC]/35 flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="w-5 h-5" />
        </button>
      )}

      {/* Mobile Bottom Tab Bar (customizable order & sections) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FEFDF9]/95 backdrop-blur-md border-t border-[#B8AEE3]/35">
        <div className={`${mobileNavGridClass} h-14`}>
          {mainNavTabs.map((tab) => {
            const { label, Icon } = TAB_META[tab];
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  if (tab === 'other' && activeTab === 'other') {
                    setActiveOtherTool('hub');
                  }
                  setActiveTab(tab);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  mainNavTabs.length >= 5 ? 'min-w-[82px] flex-1 shrink-0 px-2' : 'min-w-0 px-1'
                } ${activeTab === tab ? 'text-[#838BCC]' : 'text-[#5D6182]'}`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Delete Confirmation Modal ("Точно удалить?" Да / Нет) */}
      {pendingDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm text-[#232642] font-medium leading-snug break-words">
                {pendingDeleteCategory ? `${pendingDeleteCategory.emoji} ` : ''}
                «{pendingDeleteItem.title}»
              </p>
              <p className="text-xs text-[#5D6182]">
                {pendingDeleteItem.status === 'planned'
                  ? 'Из планируемых покупок (попадёт в корзину)'
                  : 'Из фактических покупок (попадёт в корзину)'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteItem(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingDelete}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Detail & Editor Sheet */}
      <PurchaseSheet
        isOpen={isPurchaseSheetOpen}
        initialItem={editingItem}
        allItems={items}
        defaultStatus={purchaseViewMode === 'actual' ? 'actual' : 'planned'}
        defaultCategoryId={
          selectedCategoryId !== 'all'
            ? selectedCategoryId
            : settings.categories[0]?.id
        }
        categories={settings.categories}
        currencies={settings.currencies}
        sizeChart={settings.sizeChart}
        availableSizes={availableSizes}
        availableMaterials={availableMaterials}
        availablePurposes={availablePurposes}
        availableBrands={availableBrands}
        availableStores={availableStores}
        secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
        onClose={() => setIsPurchaseSheetOpen(false)}
        onSave={handleSavePurchase}
        onToggleArchive={handleToggleArchivePurchase}
        onDelete={handleDeletePurchase}
        onPreviewPhoto={(photos, title, initialIndex) =>
          setStandalonePhotoPreview({ photos, title, initialIndex })
        }
      />

      {/* Full-Screen Photo Carousel Lightbox (saved items & standalone editor preview) */}
      <PhotoLightbox
        item={lightboxItem}
        standalonePreview={lightboxItem ? null : standalonePhotoPreview}
        currencies={settings.currencies}
        secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
        onClose={() => {
          setLightboxItemId(null);
          setStandalonePhotoPreview(null);
        }}
        onUpdatePhotos={handleUpdatePhotosFromLightbox}
      />

      {/* Filter & Sort Sheets */}
      <FilterSheet
        isOpen={isFilterOpen}
        filter={filter}
        categories={settings.categories}
        currencies={settings.currencies}
        availableSizes={filterAvailableSizes}
        availableMaterials={filterAvailableMaterials}
        availablePurposes={filterAvailablePurposes}
        availableBrands={filterAvailableBrands}
        availableStores={filterAvailableStores}
        hideCategoryFilter={purchaseViewMode !== null && selectedCategoryId !== 'all'}
        showUrgencyFilter={purchaseViewMode === 'planned'}
        onChange={setFilter}
        onClose={() => setIsFilterOpen(false)}
      />

      <SortSheet
        isOpen={isSortOpen}
        sort={sort}
        onChange={setSort}
        onClose={() => setIsSortOpen(false)}
      />

      {/* Quick Purchase Note Viewer Modal */}
      {viewingNoteItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs sm:p-4"
          onClick={() => setViewingNoteItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#B8AEE3]/35">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquareText className="w-4 h-4 text-[#838BCC] shrink-0" />
                <h3 className="font-display text-base font-semibold text-[#232642] truncate">
                  {viewingNoteItem.title || 'Примечание'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingNoteItem(null)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <p className="text-sm text-[#232642] whitespace-pre-wrap break-words leading-relaxed">
                {viewingNoteItem.note}
              </p>
            </div>

            <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const itemToEdit = viewingNoteItem;
                  setViewingNoteItem(null);
                  setEditingItem(itemToEdit);
                  setIsPurchaseSheetOpen(true);
                }}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642] inline-flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5 text-[#838BCC]" />
                <span>Редактировать</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingNoteItem(null)}
                className="min-h-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Fact Editor Modal (triggered from completion toast) */}
      <TodoEditorModal
        isOpen={Boolean(quickFactTodo)}
        editingTodo={quickFactTodo}
        defaultListId={quickFactTodo?.listId || settings.todoLists?.[0]?.id || 'short'}
        todoLists={settings.todoLists?.length ? settings.todoLists : DEFAULT_TODO_LISTS}
        todoSections={settings.todoSections ?? { short: [], long: [] }}
        allTodos={todos}
        currencies={settings.currencies}
        secondaryCurrencyForRub={settings.secondaryCurrencyForRub}
        onAddSection={handleAddTodoSection}
        onSave={handleSaveTodo}
        onClose={() => setQuickFactTodo(null)}
      />

      {/* Settings Sheet (Purchases vs Other modes) */}
      <SettingsView
        isOpen={isSettingsOpen}
        mode={settingsMode}
        activePurchaseTab={purchaseViewMode === 'actual' ? 'actual' : 'planned'}
        initialPurchasesSection={purchasesSettingsSection}
        initialOtherSection={otherSettingsSection}
        settings={settings}
        items={items}
        todos={todos}
        hospitalItems={hospitalItems}
        notes={notes}
        pressureEntries={pressureEntries}
        waterEntries={waterEntries}
        kickEntries={kickEntries}
        wishes={wishes}
        calendarEvents={calendarEvents}
        trash={trash}
        onSaveSettings={handleSaveSettings}
        onImportBackup={handleImportBackup}
        onRestoreTrash={handleRestoreTrash}
        onDeleteTrashForever={handleDeleteTrashForever}
        onClearTrash={handleClearTrash}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
