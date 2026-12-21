import {
  createInitialHospitalItems,
  createInitialThailandHospitalItems,
  HOSPITAL_CATEGORY_ORDER,
  THAILAND_HOSPITAL_CATEGORY_ORDER,
} from '../data/hospitalChecklist';
import {
  AppSettings,
  BloodPressureEntry,
  CalendarEvent,
  Category,
  Currency,
  HospitalItem,
  HospitalListConfig,
  KickEntry,
  MainTab,
  NavSectionId,
  NoteItem,
  OtherToolId,
  PurchaseItem,
  SizeChartEntry,
  TodoItem,
  TodoListConfig,
  TrashEntry,
  WaterEntry,
  WishItem,
} from '../types';

const DB_NAME = 'baby_purchases_db';
const DB_VERSION = 9;
const STORE_ITEMS = 'items';
const STORE_SETTINGS = 'settings';
const STORE_TODOS = 'todos';
const STORE_HOSPITAL = 'hospital_items';
const STORE_TRASH = 'trash';
const STORE_NOTES = 'notes';
const STORE_PRESSURE = 'pressure_entries';
const STORE_WATER = 'water_entries';
const STORE_KICKS = 'kick_entries';
const STORE_WISHES = 'app_wishes';
const STORE_CALENDAR = 'calendar_events';
const SETTINGS_KEY = 'app_settings';
const HOSPITAL_SEEDED_KEY = 'hospital_seeded_v1';
const HOSPITAL_THAILAND_SEEDED_KEY = 'hospital_thailand_seeded_v1';
const MOTHER_CAT_SEEDED_KEY = 'cat_mom_seeded_v1';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_clothes', name: 'Одежда', emoji: '👕', order: 0 },
  { id: 'cat_medkit', name: 'Аптечка', emoji: '🩺', order: 1 },
  { id: 'cat_furniture', name: 'Мебель', emoji: '🛏️', order: 2 },
  { id: 'cat_travel', name: 'Путешествия', emoji: '✈️', order: 3 },
  { id: 'cat_feeding', name: 'Кормление', emoji: '🍼', order: 4 },
  { id: 'cat_toys', name: 'Игрушки', emoji: '🧸', order: 5 },
  { id: 'cat_hygiene', name: 'Гигиена', emoji: '🧴', order: 6 },
  { id: 'cat_mom', name: 'Для матери', emoji: '🤱', order: 7 },
];

export const DEFAULT_CURRENCIES: Currency[] = [
  { code: 'RUB', symbol: '₽', name: 'Рубль', rateToRub: 1, isBase: true },
  { code: 'THB', symbol: '฿', name: 'Бат', rateToRub: 2.85 },
  { code: 'VND', symbol: '₫', name: 'Донг', rateToRub: 0.0038 },
  { code: 'USD', symbol: '$', name: 'Доллар', rateToRub: 98 },
  { code: 'EUR', symbol: '€', name: 'Евро', rateToRub: 105 },
];

export const DEFAULT_SIZE_CHART: SizeChartEntry[] = [
  { id: 'sz_56', size: '56', ageLabel: '0-2 мес' },
  { id: 'sz_62', size: '62', ageLabel: '1-3 мес' },
  { id: 'sz_68', size: '68', ageLabel: '3-6 мес' },
  { id: 'sz_74', size: '74', ageLabel: '6-9 мес' },
  { id: 'sz_80', size: '80', ageLabel: '9-12 мес' },
  { id: 'sz_86', size: '86', ageLabel: '1-1.5 года' },
  { id: 'sz_92', size: '92', ageLabel: '1.5-2 года' },
  { id: 'sz_98', size: '98', ageLabel: '2-3 года' },
];

export function sortSizeChart(entries: SizeChartEntry[]): SizeChartEntry[] {
  return [...entries].sort((a, b) => {
    const sa = a.size.trim();
    const sb = b.size.trim();
    if (sa && sb) {
      const cmp = sa.localeCompare(sb, 'ru', { numeric: true });
      if (cmp !== 0) return cmp;
    } else if (sa !== sb) {
      return sa ? -1 : 1;
    }
    return a.ageLabel.trim().localeCompare(b.ageLabel.trim(), 'ru', { numeric: true });
  });
}

export const DEFAULT_HOSPITAL_LISTS: HospitalListConfig[] = [
  { id: 'russia', name: 'Список для России' },
  { id: 'thailand', name: 'Список для Таиланда' },
];

export const DEFAULT_TODO_LISTS: TodoListConfig[] = [
  { id: 'short', name: 'Краткосрочные' },
  { id: 'long', name: 'Долгосрочные' },
];

export const DEFAULT_OTHER_TOOLS_ORDER: OtherToolId[] = [
  'todos',
  'deadlines',
  'calendar',
  'pressure',
  'water',
  'kicks',
  'hospital',
  'notes',
  'wishes',
  'compare',
];

export const ALL_NAV_SECTIONS: NavSectionId[] = [
  'planned',
  'actual',
  ...DEFAULT_OTHER_TOOLS_ORDER,
];

export const DEFAULT_MAIN_TABS: MainTab[] = ['planned', 'actual', 'other'];

export function normalizeMainNavTabs(tabs?: MainTab[]): MainTab[] {
  if (!Array.isArray(tabs) || tabs.length === 0) {
    return [...DEFAULT_MAIN_TABS];
  }
  const validSet = new Set<MainTab>([...ALL_NAV_SECTIONS, 'other']);
  const result: MainTab[] = [];
  for (const t of tabs) {
    if (validSet.has(t) && !result.includes(t)) {
      result.push(t);
    }
  }
  if (!result.includes('other')) {
    result.push('other');
  }
  return result.length > 0 ? result : [...DEFAULT_MAIN_TABS];
}

export function normalizeStartTab(
  startTab: MainTab | undefined,
  mainNavTabs: MainTab[]
): MainTab {
  if (startTab && mainNavTabs.includes(startTab)) {
    return startTab;
  }
  return mainNavTabs[0] || 'other';
}

export function normalizeOtherToolsOrder(order?: OtherToolId[]): OtherToolId[] {
  const validSet = new Set<OtherToolId>(DEFAULT_OTHER_TOOLS_ORDER);
  const result: OtherToolId[] = [];
  if (Array.isArray(order)) {
    for (const id of order) {
      if (validSet.has(id) && !result.includes(id)) {
        result.push(id);
      }
    }
  }
  for (const id of DEFAULT_OTHER_TOOLS_ORDER) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export const DEFAULT_PRESSURE_THRESHOLD_SYS = 140;
export const DEFAULT_PRESSURE_THRESHOLD_DIA = 90;

export function normalizePressureThreshold(
  sys?: number,
  dia?: number
): { sys: number; dia: number } {
  const validSys =
    typeof sys === 'number' && Number.isFinite(sys) && sys >= 90 && sys <= 220
      ? Math.round(sys)
      : DEFAULT_PRESSURE_THRESHOLD_SYS;
  const validDia =
    typeof dia === 'number' && Number.isFinite(dia) && dia >= 50 && dia <= 150
      ? Math.round(dia)
      : DEFAULT_PRESSURE_THRESHOLD_DIA;
  if (validSys <= validDia) {
    return {
      sys: DEFAULT_PRESSURE_THRESHOLD_SYS,
      dia: DEFAULT_PRESSURE_THRESHOLD_DIA,
    };
  }
  return { sys: validSys, dia: validDia };
}

export const DEFAULT_SETTINGS: AppSettings = {
  categories: DEFAULT_CATEGORIES,
  currencies: DEFAULT_CURRENCIES,
  sizeChart: DEFAULT_SIZE_CHART,
  secondaryCurrencyForRub: 'THB',
  showCompletedTodos: false,
  showArchivedTodos: false,
  todoStrikethroughDone: true,
  todoLists: DEFAULT_TODO_LISTS,
  todoSections: {
    short: [],
    long: [],
  },
  collapsedTodoSections: {},
  showArchivedActual: false,
  hospitalStrikethroughPacked: true,
  hiddenOtherTools: [],
  otherToolsOrder: [...DEFAULT_OTHER_TOOLS_ORDER],
  hospitalLists: DEFAULT_HOSPITAL_LISTS,
  hospitalSections: {
    russia: [...HOSPITAL_CATEGORY_ORDER],
    thailand: [...THAILAND_HOSPITAL_CATEGORY_ORDER],
  },
  collapsedHospitalSections: {},
  pressureThresholdSys: DEFAULT_PRESSURE_THRESHOLD_SYS,
  pressureThresholdDia: DEFAULT_PRESSURE_THRESHOLD_DIA,
  kicksSortDirection: 'desc',
  collapsedKickDays: {},
  collapsedWaterDays: {},
  mainNavTabs: [...DEFAULT_MAIN_TABS],
  startTab: 'planned',
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
      if (!db.objectStoreNames.contains(STORE_TODOS)) {
        db.createObjectStore(STORE_TODOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HOSPITAL)) {
        db.createObjectStore(STORE_HOSPITAL, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRASH)) {
        db.createObjectStore(STORE_TRASH, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PRESSURE)) {
        db.createObjectStore(STORE_PRESSURE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_WATER)) {
        db.createObjectStore(STORE_WATER, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_KICKS)) {
        db.createObjectStore(STORE_KICKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_WISHES)) {
        db.createObjectStore(STORE_WISHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CALENDAR)) {
        db.createObjectStore(STORE_CALENDAR, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllData(): Promise<{
  items: PurchaseItem[];
  todos: TodoItem[];
  hospitalItems: HospitalItem[];
  notes: NoteItem[];
  pressureEntries: BloodPressureEntry[];
  waterEntries: WaterEntry[];
  kickEntries: KickEntry[];
  wishes: WishItem[];
  calendarEvents: CalendarEvent[];
  trash: TrashEntry[];
  settings: AppSettings;
}> {
  try {
    const db = await openDatabase();

    const items = await new Promise<PurchaseItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_ITEMS).getAll();
      req.onsuccess = () => resolve((req.result as PurchaseItem[]) || []);
      req.onerror = () => reject(req.error);
    });

    const todos = await new Promise<TodoItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TODOS, 'readonly');
      const req = tx.objectStore(STORE_TODOS).getAll();
      req.onsuccess = () => resolve((req.result as TodoItem[]) || []);
      req.onerror = () => reject(req.error);
    });

    let hospitalItems = await new Promise<HospitalItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_HOSPITAL, 'readonly');
      const req = tx.objectStore(STORE_HOSPITAL).getAll();
      req.onsuccess = () => resolve((req.result as HospitalItem[]) || []);
      req.onerror = () => reject(req.error);
    });

    const notes = await new Promise<NoteItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTES, 'readonly');
      const req = tx.objectStore(STORE_NOTES).getAll();
      req.onsuccess = () => resolve((req.result as NoteItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    notes.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });

    const pressureEntries = await new Promise<BloodPressureEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PRESSURE, 'readonly');
      const req = tx.objectStore(STORE_PRESSURE).getAll();
      req.onsuccess = () => resolve((req.result as BloodPressureEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    pressureEntries.sort((a, b) => b.measuredAt - a.measuredAt);

    const waterEntries = await new Promise<WaterEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_WATER, 'readonly');
      const req = tx.objectStore(STORE_WATER).getAll();
      req.onsuccess = () => resolve((req.result as WaterEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    waterEntries.sort((a, b) => b.measuredAt - a.measuredAt);

    const kickEntries = await new Promise<KickEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_KICKS, 'readonly');
      const req = tx.objectStore(STORE_KICKS).getAll();
      req.onsuccess = () => resolve((req.result as KickEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    kickEntries.sort((a, b) => b.measuredAt - a.measuredAt);

    const wishes = await new Promise<WishItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_WISHES, 'readonly');
      const req = tx.objectStore(STORE_WISHES).getAll();
      req.onsuccess = () => resolve((req.result as WishItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    wishes.sort((a, b) => b.createdAt - a.createdAt);

    const calendarEvents = await new Promise<CalendarEvent[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CALENDAR, 'readonly');
      const req = tx.objectStore(STORE_CALENDAR).getAll();
      req.onsuccess = () => resolve((req.result as CalendarEvent[]) || []);
      req.onerror = () => reject(req.error);
    });
    calendarEvents.sort((a, b) => {
      const d = a.date.localeCompare(b.date);
      if (d !== 0) return d;
      return (a.time || '').localeCompare(b.time || '');
    });

    const trash = await new Promise<TrashEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TRASH, 'readonly');
      const req = tx.objectStore(STORE_TRASH).getAll();
      req.onsuccess = () => resolve((req.result as TrashEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    trash.sort((a, b) => b.deletedAt - a.deletedAt);

    const hospitalSeeded = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(HOSPITAL_SEEDED_KEY);
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => reject(req.error);
    });

    const hospitalThailandSeeded = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(HOSPITAL_THAILAND_SEEDED_KEY);
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => reject(req.error);
    });

    if (!hospitalSeeded && hospitalItems.length === 0) {
      const initial = createInitialHospitalItems();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_HOSPITAL, STORE_SETTINGS], 'readwrite');
        const store = tx.objectStore(STORE_HOSPITAL);
        for (const h of initial) {
          store.put(h);
        }
        tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_SEEDED_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      hospitalItems = initial;
    } else if (!hospitalSeeded) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_SEEDED_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    const hasThailandItems = hospitalItems.some((h) => h.country === 'thailand');
    if (!hospitalThailandSeeded && !hasThailandItems) {
      const maxOrder = hospitalItems.reduce((max, h) => Math.max(max, h.order), 999);
      const initialThailand = createInitialThailandHospitalItems(maxOrder + 1);
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_HOSPITAL, STORE_SETTINGS], 'readwrite');
        const store = tx.objectStore(STORE_HOSPITAL);
        for (const h of initialThailand) {
          store.put(h);
        }
        tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_THAILAND_SEEDED_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      hospitalItems = [...hospitalItems, ...initialThailand];
    } else if (!hospitalThailandSeeded) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_THAILAND_SEEDED_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    hospitalItems.sort((a, b) => a.order - b.order);

    const settings = await new Promise<AppSettings | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => resolve(req.result as AppSettings | undefined);
      req.onerror = () => reject(req.error);
    });

    const existingThailandSections = settings?.hospitalSections?.thailand || [];
    const shouldSeedThailandSections =
      !hospitalThailandSeeded && existingThailandSections.length === 0;

    const existingHospitalLists =
      Array.isArray(settings?.hospitalLists) && settings.hospitalLists.length > 0
        ? settings.hospitalLists
        : DEFAULT_HOSPITAL_LISTS;

    const mergedSections: Record<string, string[]> = {
      ...(settings?.hospitalSections || {}),
    };
    if (existingHospitalLists.some((l) => l.id === 'russia')) {
      mergedSections.russia = settings?.hospitalSections?.russia?.length
        ? settings.hospitalSections.russia
        : [...HOSPITAL_CATEGORY_ORDER];
    }
    if (existingHospitalLists.some((l) => l.id === 'thailand')) {
      mergedSections.thailand = shouldSeedThailandSections
        ? [...THAILAND_HOSPITAL_CATEGORY_ORDER]
        : existingThailandSections;
    }

    const motherCatSeeded = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(MOTHER_CAT_SEEDED_KEY);
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => reject(req.error);
    });

    const baseCategories = settings?.categories?.length
      ? [...settings.categories]
      : [...DEFAULT_CATEGORIES];

    const hasMotherCat = baseCategories.some(
      (c) => c.id === 'cat_mom' || c.name.trim().toLowerCase() === 'для матери'
    );
    const shouldSeedMotherCat = !motherCatSeeded && !hasMotherCat;
    if (shouldSeedMotherCat) {
      baseCategories.push({
        id: 'cat_mom',
        name: 'Для матери',
        emoji: '🤱',
        order: baseCategories.length,
      });
    }

    const existingTodoLists =
      Array.isArray(settings?.todoLists) && settings.todoLists.length > 0
        ? settings.todoLists
        : DEFAULT_TODO_LISTS;

    const mergedTodoSections: Record<string, string[]> = {
      ...(settings?.todoSections || {}),
    };
    for (const tl of existingTodoLists) {
      if (!Array.isArray(mergedTodoSections[tl.id])) {
        mergedTodoSections[tl.id] = [];
      }
    }

    const mergedSettings: AppSettings = settings
      ? {
          categories: baseCategories,
          currencies: settings.currencies?.length ? settings.currencies : DEFAULT_CURRENCIES,
          sizeChart: Array.isArray(settings.sizeChart)
            ? sortSizeChart(settings.sizeChart)
            : DEFAULT_SIZE_CHART,
          secondaryCurrencyForRub: settings.secondaryCurrencyForRub || 'THB',
          showCompletedTodos: Boolean(settings.showCompletedTodos),
          showArchivedTodos: Boolean(settings.showArchivedTodos),
          todoStrikethroughDone: settings.todoStrikethroughDone ?? true,
          todoLists: existingTodoLists,
          todoSections: mergedTodoSections,
          collapsedTodoSections:
            settings.collapsedTodoSections &&
            typeof settings.collapsedTodoSections === 'object'
              ? settings.collapsedTodoSections
              : {},
          showArchivedActual: Boolean(settings.showArchivedActual),
          hospitalStrikethroughPacked: settings.hospitalStrikethroughPacked ?? true,
          hiddenOtherTools: Array.isArray(settings.hiddenOtherTools)
            ? settings.hiddenOtherTools
            : [],
          otherToolsOrder: normalizeOtherToolsOrder(settings.otherToolsOrder),
          hospitalLists: existingHospitalLists,
          hospitalSections: mergedSections,
          collapsedHospitalSections:
            settings.collapsedHospitalSections &&
            typeof settings.collapsedHospitalSections === 'object'
              ? settings.collapsedHospitalSections
              : {},
          ...(() => {
            const norm = normalizePressureThreshold(
              settings.pressureThresholdSys,
              settings.pressureThresholdDia
            );
            return {
              pressureThresholdSys: norm.sys,
              pressureThresholdDia: norm.dia,
            };
          })(),
          kicksSortDirection: settings.kicksSortDirection === 'asc' ? 'asc' : 'desc',
          collapsedKickDays:
            settings.collapsedKickDays && typeof settings.collapsedKickDays === 'object'
              ? settings.collapsedKickDays
              : {},
          collapsedWaterDays:
            settings.collapsedWaterDays && typeof settings.collapsedWaterDays === 'object'
              ? settings.collapsedWaterDays
              : {},
          ...(() => {
            const mainNavTabs = normalizeMainNavTabs(settings.mainNavTabs);
            return {
              mainNavTabs,
              startTab: normalizeStartTab(settings.startTab, mainNavTabs),
            };
          })(),
        }
      : DEFAULT_SETTINGS;

    if (!settings || shouldSeedThailandSections || shouldSeedMotherCat) {
      await saveSettings(mergedSettings);
    }

    if (!motherCatSeeded) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(true, MOTHER_CAT_SEEDED_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    return {
      items,
      todos,
      hospitalItems,
      notes,
      pressureEntries,
      waterEntries,
      kickEntries,
      wishes,
      calendarEvents,
      trash,
      settings: mergedSettings,
    };
  } catch {
    return {
      items: [],
      todos: [],
      hospitalItems: [
        ...createInitialHospitalItems(),
        ...createInitialThailandHospitalItems(),
      ],
      notes: [],
      pressureEntries: [],
      waterEntries: [],
      kickEntries: [],
      wishes: [],
      calendarEvents: [],
      trash: [],
      settings: DEFAULT_SETTINGS,
    };
  }
}

export async function savePurchaseItem(item: PurchaseItem): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    tx.objectStore(STORE_ITEMS).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePurchaseItemsBatch(items: PurchaseItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePurchaseItem(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    tx.objectStore(STORE_ITEMS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTodoItem(todo: TodoItem): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TODOS, 'readwrite');
    tx.objectStore(STORE_TODOS).put(todo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTodoItemsBatch(todos: TodoItem[]): Promise<void> {
  if (todos.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TODOS, 'readwrite');
    const store = tx.objectStore(STORE_TODOS);
    for (const todo of todos) {
      store.put(todo);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTodoItem(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TODOS, 'readwrite');
    tx.objectStore(STORE_TODOS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTodoItemsBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TODOS, 'readwrite');
    const store = tx.objectStore(STORE_TODOS);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveHospitalItem(item: HospitalItem): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HOSPITAL, 'readwrite');
    tx.objectStore(STORE_HOSPITAL).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveHospitalItemsBatch(items: HospitalItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HOSPITAL, 'readwrite');
    const store = tx.objectStore(STORE_HOSPITAL);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteHospitalItem(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HOSPITAL, 'readwrite');
    tx.objectStore(STORE_HOSPITAL).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteHospitalItemsBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HOSPITAL, 'readwrite');
    const store = tx.objectStore(STORE_HOSPITAL);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTrashEntry(entry: TrashEntry): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRASH, 'readwrite');
    tx.objectStore(STORE_TRASH).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTrashEntriesBatch(entries: TrashEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRASH, 'readwrite');
    const store = tx.objectStore(STORE_TRASH);
    for (const entry of entries) {
      store.put(entry);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTrashEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRASH, 'readwrite');
    tx.objectStore(STORE_TRASH).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearTrashStore(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRASH, 'readwrite');
    tx.objectStore(STORE_TRASH).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveNoteItem(note: NoteItem): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    tx.objectStore(STORE_NOTES).put(note);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteNoteItem(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    tx.objectStore(STORE_NOTES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePressureEntry(entry: BloodPressureEntry): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PRESSURE, 'readwrite');
    tx.objectStore(STORE_PRESSURE).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePressureEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PRESSURE, 'readwrite');
    tx.objectStore(STORE_PRESSURE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveWaterEntry(entry: WaterEntry): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_WATER, 'readwrite');
    tx.objectStore(STORE_WATER).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteWaterEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_WATER, 'readwrite');
    tx.objectStore(STORE_WATER).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveKickEntry(entry: KickEntry): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KICKS, 'readwrite');
    tx.objectStore(STORE_KICKS).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteKickEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KICKS, 'readwrite');
    tx.objectStore(STORE_KICKS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveWishItem(wish: WishItem): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_WISHES, 'readwrite');
    tx.objectStore(STORE_WISHES).put(wish);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteWishItem(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_WISHES, 'readwrite');
    tx.objectStore(STORE_WISHES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCalendarEvent(event: CalendarEvent): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CALENDAR, 'readwrite');
    tx.objectStore(STORE_CALENDAR).put(event);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CALENDAR, 'readwrite');
    tx.objectStore(STORE_CALENDAR).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllData(
  items: PurchaseItem[] | undefined,
  settings: AppSettings,
  todos?: TodoItem[],
  hospitalItems?: HospitalItem[],
  trash?: TrashEntry[],
  notes?: NoteItem[],
  pressureEntries?: BloodPressureEntry[],
  waterEntries?: WaterEntry[],
  kickEntries?: KickEntry[],
  wishes?: WishItem[],
  calendarEvents?: CalendarEvent[]
): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [
        STORE_ITEMS,
        STORE_SETTINGS,
        STORE_TODOS,
        STORE_HOSPITAL,
        STORE_TRASH,
        STORE_NOTES,
        STORE_PRESSURE,
        STORE_WATER,
        STORE_KICKS,
        STORE_WISHES,
        STORE_CALENDAR,
      ],
      'readwrite'
    );
    if (Array.isArray(items)) {
      const itemStore = tx.objectStore(STORE_ITEMS);
      itemStore.clear();
      for (const item of items) {
        itemStore.put(item);
      }
    }
    if (Array.isArray(todos)) {
      const todoStore = tx.objectStore(STORE_TODOS);
      todoStore.clear();
      for (const t of todos) {
        todoStore.put(t);
      }
    }
    if (Array.isArray(hospitalItems)) {
      const hospStore = tx.objectStore(STORE_HOSPITAL);
      hospStore.clear();
      for (const h of hospitalItems) {
        hospStore.put(h);
      }
      tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_SEEDED_KEY);
      tx.objectStore(STORE_SETTINGS).put(true, HOSPITAL_THAILAND_SEEDED_KEY);
    }
    if (Array.isArray(notes)) {
      const notesStore = tx.objectStore(STORE_NOTES);
      notesStore.clear();
      for (const note of notes) {
        notesStore.put(note);
      }
    }
    if (Array.isArray(pressureEntries)) {
      const bpStore = tx.objectStore(STORE_PRESSURE);
      bpStore.clear();
      for (const entry of pressureEntries) {
        bpStore.put(entry);
      }
    }
    if (Array.isArray(waterEntries)) {
      const wStore = tx.objectStore(STORE_WATER);
      wStore.clear();
      for (const entry of waterEntries) {
        wStore.put(entry);
      }
    }
    if (Array.isArray(kickEntries)) {
      const kStore = tx.objectStore(STORE_KICKS);
      kStore.clear();
      for (const entry of kickEntries) {
        kStore.put(entry);
      }
    }
    if (Array.isArray(wishes)) {
      const wishesStore = tx.objectStore(STORE_WISHES);
      wishesStore.clear();
      for (const wish of wishes) {
        wishesStore.put(wish);
      }
    }
    if (Array.isArray(calendarEvents)) {
      const calStore = tx.objectStore(STORE_CALENDAR);
      calStore.clear();
      for (const ev of calendarEvents) {
        calStore.put(ev);
      }
    }
    if (Array.isArray(trash)) {
      const trashStore = tx.objectStore(STORE_TRASH);
      trashStore.clear();
      for (const tr of trash) {
        trashStore.put(tr);
      }
    }
    tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
