export type PurchaseStatus = 'planned' | 'actual';
export type PurchaseUrgency = 'soon' | 'upcoming' | 'later';
export type NavSectionId = 'planned' | 'actual' | OtherToolId;
export type MainTab = NavSectionId | 'other';

export interface Category {
  id: string;
  name: string;
  emoji: string;
  order: number;
}

export interface Currency {
  code: string;
  symbol: string;
  name: string;
  rateToRub: number;
  isBase?: boolean;
}

export interface PurchaseAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface PurchaseItem {
  id: string;
  status: PurchaseStatus;
  title: string;
  price: number | null;
  currencyCode: string;
  categoryId: string;
  ageMonths: number | null;
  ageLabel?: string;
  size?: string;
  quantity?: string;
  material?: string;
  brand?: string;
  store?: string;
  purpose?: string;
  link?: string;
  note?: string;
  rating?: number;
  attachments?: PurchaseAttachment[];
  photoDataUrl?: string;
  photos?: string[];
  createdAt: number;
  purchasedAt?: number;
  urgency?: PurchaseUrgency;
  archived?: boolean;
  archivedAt?: number;
}

export type TodoListId = string;

export type TodoRecurrence =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'half_yearly'
  | 'yearly';

export interface TodoListConfig {
  id: string;
  name: string;
  hidden?: boolean;
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
  completedAt?: string;
  listId?: TodoListId;
  section?: string;
  deadline?: string;
  recurrence?: TodoRecurrence;
  price?: number | null;
  currencyCode?: string;
  actualPrice?: number | null;
  actualCurrencyCode?: string;
  comment?: string;
  archived?: boolean;
  archivedAt?: number;
  order?: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BloodPressureEntry {
  id: string;
  measuredAt: number;
  systolic: number;
  diastolic: number;
  pulse?: number | null;
  arm?: 'left' | 'right';
  note?: string;
  createdAt: number;
}

export interface WaterEntry {
  id: string;
  measuredAt: number;
  amountMl: number;
  note?: string;
  createdAt: number;
}

export type KickIntensity = 'active' | 'moderate' | 'single';

export interface KickEntry {
  id: string;
  measuredAt: number;
  intensity?: KickIntensity;
  note?: string;
  createdAt: number;
}

export interface WishItem {
  id: string;
  text: string;
  done?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CalendarEventColor = 'iris' | 'ocean' | 'rose' | 'mint';
export type CalendarRecurrence = 'none' | 'weekly' | 'monthly' | 'yearly';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // optional inclusive YYYY-MM-DD
  time?: string; // optional HH:MM
  allDay?: boolean;
  recurrence?: CalendarRecurrence;
  color?: CalendarEventColor;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export type HospitalCountry = string;

export interface HospitalListConfig {
  id: string;
  name: string;
  hidden?: boolean;
}

export type HospitalItemStatus = 'none' | 'partial' | 'packed' | 'not_needed';

export interface HospitalItem {
  id: string;
  country?: HospitalCountry;
  category: string;
  title: string;
  quantity?: string;
  whenToBuy?: string;
  importance?: string;
  comment?: string;
  linkedPurchaseIds?: string[];
  packed: boolean;
  status?: HospitalItemStatus;
  order: number;
}

export type TrashEntry =
  | {
      id: string;
      kind: 'purchase';
      deletedAt: number;
      item: PurchaseItem;
    }
  | {
      id: string;
      kind: 'todo';
      deletedAt: number;
      item: TodoItem;
      todoListName?: string;
    }
  | {
      id: string;
      kind: 'hospital';
      deletedAt: number;
      item: HospitalItem;
      hospitalListName?: string;
    }
  | {
      id: string;
      kind: 'note';
      deletedAt: number;
      item: NoteItem;
    }
  | {
      id: string;
      kind: 'pressure';
      deletedAt: number;
      item: BloodPressureEntry;
    }
  | {
      id: string;
      kind: 'water';
      deletedAt: number;
      item: WaterEntry;
    }
  | {
      id: string;
      kind: 'kicks';
      deletedAt: number;
      item: KickEntry;
    }
  | {
      id: string;
      kind: 'wish';
      deletedAt: number;
      item: WishItem;
    }
  | {
      id: string;
      kind: 'calendar';
      deletedAt: number;
      item: CalendarEvent;
    };

export type OtherToolId =
  | 'todos'
  | 'deadlines'
  | 'calendar'
  | 'pressure'
  | 'water'
  | 'kicks'
  | 'hospital'
  | 'notes'
  | 'wishes'
  | 'compare';

export type SortField =
  | 'priority'
  | 'createdAt'
  | 'title'
  | 'priceRub'
  | 'category'
  | 'size'
  | 'quantity'
  | 'material'
  | 'purpose'
  | 'brand'
  | 'store'
  | 'ageMonths'
  | 'rating'
  | 'hasPhoto'
  | 'hasLink'
  | 'hasAttachments';

export type SortDirection = 'asc' | 'desc';

export interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

export interface FilterState {
  search: string;
  categoryIds: string[];
  currencyCodes: string[];
  urgencies?: PurchaseUrgency[];
  sizes: string[];
  materials: string[];
  purposes: string[];
  brands: string[];
  stores: string[];
  minPriceRub: string;
  maxPriceRub: string;
  maxAgeMonths: number | null;
  minAgeMonths: number | null;
  minRating: number | null;
  onlyWithPhoto: boolean;
  onlyWithLink: boolean;
  onlyWithPrice: boolean;
  onlyWithAttachments: boolean;
}

export interface SizeChartEntry {
  id: string;
  size: string;
  ageLabel: string;
}

export interface AppSettings {
  categories: Category[];
  currencies: Currency[];
  sizeChart: SizeChartEntry[];
  secondaryCurrencyForRub: string;
  showCompletedTodos: boolean;
  showArchivedTodos?: boolean;
  todoStrikethroughDone?: boolean;
  todoLists?: TodoListConfig[];
  todoSections?: Record<string, string[]>;
  collapsedTodoSections?: Record<string, boolean>;
  showArchivedActual?: boolean;
  hospitalStrikethroughPacked?: boolean;
  hiddenOtherTools?: OtherToolId[];
  otherToolsOrder?: OtherToolId[];
  hospitalLists?: HospitalListConfig[];
  hospitalSections?: Record<string, string[]>;
  collapsedHospitalSections?: Record<string, boolean>;
  pressureThresholdSys?: number;
  pressureThresholdDia?: number;
  kicksSortDirection?: 'desc' | 'asc';
  collapsedKickDays?: Record<string, boolean>;
  collapsedWaterDays?: Record<string, boolean>;
  mainNavTabs?: MainTab[];
  startTab?: MainTab;
}
