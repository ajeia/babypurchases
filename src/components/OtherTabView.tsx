import React from 'react';
import {
  Baby,
  CalendarClock,
  CalendarDays,
  Droplets,
  Footprints,
  HeartPulse,
  Lightbulb,
  ListTodo,
  Scale,
  Settings,
  ShoppingBag,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import {
  BloodPressureEntry,
  CalendarEvent,
  Category,
  Currency,
  HospitalCountry,
  HospitalItem,
  HospitalListConfig,
  KickEntry,
  MainTab,
  NoteItem,
  OtherToolId,
  PurchaseItem,
  TodoItem,
  TodoListConfig,
  TodoListId,
  WaterEntry,
  WishItem,
} from '../types';
import { normalizeOtherToolsOrder } from '../db/storage';
import { toLocalDateInput } from '../utils/pressureAnalytics';
import { formatShortDateLabel, getLocalTodayIso } from '../utils/todoRecurrence';
import { getUpcomingCalendarAgenda } from '../utils/calendarEvents';
import { AppWishesView } from './AppWishesView';
import { BloodPressureView } from './BloodPressureView';
import { CalendarView } from './CalendarView';
import { CompareView } from './CompareView';
import { DeadlinesView } from './DeadlinesView';
import { getHospitalStatus, HospitalChecklistView } from './HospitalChecklistView';
import { KicksTrackerView } from './KicksTrackerView';
import { NotesView } from './NotesView';
import { TodoChecklistView } from './TodoChecklistView';
import { formatWaterMl, WaterTrackerView } from './WaterTrackerView';

export type OtherTool =
  | 'hub'
  | 'planned'
  | 'actual'
  | 'todos'
  | 'deadlines'
  | 'calendar'
  | 'hospital'
  | 'notes'
  | 'wishes'
  | 'pressure'
  | 'water'
  | 'kicks'
  | 'compare';

interface OtherTabViewProps {
  activeTool: OtherTool;
  onSelectTool: (tool: OtherTool) => void;
  mainNavTabs: MainTab[];
  hiddenTools: OtherToolId[];
  toolsOrder?: OtherToolId[];
  onOpenOtherSettings: () => void;
  items: PurchaseItem[];
  onOpenPurchaseEditor?: (purchase: PurchaseItem) => void;
  categories: Category[];
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  todos: TodoItem[];
  todoLists: TodoListConfig[];
  todoSections: Record<string, string[]>;
  collapsedTodoSections: Record<string, boolean>;
  showCompletedTodos: boolean;
  showArchivedTodos: boolean;
  todoStrikethroughDone: boolean;
  onChangeCollapsedTodoSections: (next: Record<string, boolean>) => Promise<void>;
  onToggleShowCompleted: () => Promise<void>;
  onToggleShowArchivedTodos: () => Promise<void>;
  onToggleTodoStrikethroughDone: () => Promise<void>;
  onUpdateTodoLists: (nextLists: TodoListConfig[]) => Promise<void>;
  onDeleteTodoList: (listId: string) => Promise<void>;
  onSaveTodo: (
    todo: Omit<TodoItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<void>;
  onToggleTodo: (id: string) => Promise<void>;
  onToggleArchiveTodo: (todo: TodoItem) => Promise<void>;
  onDeleteTodo: (id: string) => Promise<void>;
  onAddTodoList: (name: string) => Promise<TodoListConfig | null>;
  onAddTodoSection: (listId: TodoListId, name: string) => Promise<void>;
  onRenameTodoSection: (listId: TodoListId, oldName: string, newName: string) => Promise<void>;
  onDeleteTodoSection: (listId: TodoListId, sectionName: string) => Promise<void>;
  hospitalItems: HospitalItem[];
  hospitalLists: HospitalListConfig[];
  hospitalSections: Record<string, string[]>;
  collapsedHospitalSections: Record<string, boolean>;
  hospitalStrikethroughPacked: boolean;
  onChangeCollapsedHospitalSections: (next: Record<string, boolean>) => Promise<void>;
  onToggleHospitalStrikethroughPacked: () => Promise<void>;
  onUpdateHospitalLists: (nextLists: HospitalListConfig[]) => Promise<void>;
  onDeleteHospitalList: (listId: string) => Promise<void>;
  onToggleHospitalPacked: (id: string) => Promise<void>;
  onSaveHospitalItem: (
    item: Omit<HospitalItem, 'id' | 'order'> & { id?: string; order?: number }
  ) => Promise<void>;
  onReorderHospitalItems?: (
    country: HospitalCountry,
    orderedCountryItems: HospitalItem[]
  ) => Promise<void>;
  onDeleteHospitalItem: (id: string) => Promise<void>;
  onCopyHospitalToPlanned: (item: HospitalItem) => Promise<PurchaseItem>;
  onAddHospitalList: (name: string) => Promise<HospitalListConfig | null>;
  onAddHospitalSection: (country: HospitalCountry, name: string) => Promise<void>;
  onRenameHospitalSection: (
    country: HospitalCountry,
    oldName: string,
    newName: string
  ) => Promise<void>;
  onDeleteHospitalSection: (country: HospitalCountry, sectionName: string) => Promise<void>;
  notes: NoteItem[];
  onSaveNote: (
    note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  pressureEntries: BloodPressureEntry[];
  pressureThresholdSys: number;
  pressureThresholdDia: number;
  onUpdatePressureThreshold: (sys: number, dia: number) => Promise<void>;
  onSavePressureEntry: (
    entry: Omit<BloodPressureEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeletePressureEntry: (id: string) => Promise<void>;
  waterEntries: WaterEntry[];
  collapsedWaterDays: Record<string, boolean>;
  onChangeCollapsedWaterDays: (next: Record<string, boolean>) => Promise<void>;
  onSaveWaterEntry: (
    entry: Omit<WaterEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteWaterEntry: (id: string) => Promise<void>;
  kickEntries: KickEntry[];
  kicksSortDirection: 'desc' | 'asc';
  collapsedKickDays: Record<string, boolean>;
  onChangeKicksSortDirection: (dir: 'desc' | 'asc') => Promise<void>;
  onChangeCollapsedKickDays: (next: Record<string, boolean>) => Promise<void>;
  onSaveKickEntry: (
    entry: Omit<KickEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteKickEntry: (id: string) => Promise<void>;
  wishes: WishItem[];
  onSaveWish: (
    wish: Omit<WishItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteWish: (id: string) => Promise<void>;
  calendarEvents: CalendarEvent[];
  onSaveCalendarEvent: (
    event: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteCalendarEvent: (id: string) => Promise<void>;
  onPreviewPurchasePhoto?: (photos: string[], title: string, photoTitles?: string[]) => void;
}

export const OtherTabView: React.FC<OtherTabViewProps> = ({
  activeTool,
  onSelectTool,
  mainNavTabs,
  hiddenTools,
  toolsOrder,
  onOpenOtherSettings,
  items,
  onOpenPurchaseEditor,
  categories,
  currencies,
  secondaryCurrencyForRub,
  todos,
  todoLists,
  todoSections,
  collapsedTodoSections,
  showCompletedTodos,
  showArchivedTodos,
  todoStrikethroughDone,
  onChangeCollapsedTodoSections,
  onToggleShowCompleted,
  onToggleShowArchivedTodos,
  onToggleTodoStrikethroughDone,
  onUpdateTodoLists,
  onDeleteTodoList,
  onSaveTodo,
  onToggleTodo,
  onToggleArchiveTodo,
  onDeleteTodo,
  onAddTodoList,
  onAddTodoSection,
  onRenameTodoSection,
  onDeleteTodoSection,
  hospitalItems,
  hospitalLists,
  hospitalSections,
  collapsedHospitalSections,
  hospitalStrikethroughPacked,
  onChangeCollapsedHospitalSections,
  onToggleHospitalStrikethroughPacked,
  onUpdateHospitalLists,
  onDeleteHospitalList,
  onToggleHospitalPacked,
  onSaveHospitalItem,
  onReorderHospitalItems,
  onDeleteHospitalItem,
  onCopyHospitalToPlanned,
  onAddHospitalList,
  onAddHospitalSection,
  onRenameHospitalSection,
  onDeleteHospitalSection,
  notes,
  onSaveNote,
  onDeleteNote,
  pressureEntries,
  pressureThresholdSys,
  pressureThresholdDia,
  onUpdatePressureThreshold,
  onSavePressureEntry,
  onDeletePressureEntry,
  waterEntries,
  collapsedWaterDays,
  onChangeCollapsedWaterDays,
  onSaveWaterEntry,
  onDeleteWaterEntry,
  kickEntries,
  kicksSortDirection,
  collapsedKickDays,
  onChangeKicksSortDirection,
  onChangeCollapsedKickDays,
  onSaveKickEntry,
  onDeleteKickEntry,
  wishes,
  onSaveWish,
  onDeleteWish,
  calendarEvents,
  onSaveCalendarEvent,
  onDeleteCalendarEvent,
  onPreviewPurchasePhoto,
}) => {
  const activeTodoCount = todos.filter((t) => !t.done && !t.archived).length;
  const activeWishesCount = wishes.filter((w) => !w.done).length;
  const activeDeadlines = todos.filter(
    (t) => !t.done && !t.archived && Boolean(t.deadline?.trim())
  );
  const todayIso = getLocalTodayIso();
  const todayKey = toLocalDateInput(Date.now());
  const todayWaterMl = waterEntries.reduce(
    (sum, e) => (toLocalDateInput(e.measuredAt) === todayKey ? sum + e.amountMl : sum),
    0
  );
  const todayKicksCount = kickEntries.reduce(
    (sum, e) => (toLocalDateInput(e.measuredAt) === todayKey ? sum + 1 : sum),
    0
  );
  const overdueDeadlinesCount = activeDeadlines.filter(
    (t) => t.deadline!.trim() < todayIso
  ).length;
  const packedHospitalCount = hospitalItems.filter(
    (h) => getHospitalStatus(h) === 'packed'
  ).length;

  const plannedItemsCount = items.filter((i) => i.status === 'planned').length;
  const actualItemsCount = items.filter((i) => i.status === 'actual' && !i.archived).length;
  const upcomingCalendar = getUpcomingCalendarAgenda(calendarEvents, todos, todayIso, 14);
  const todayCalendarCount = upcomingCalendar.filter((item) => item.date === todayIso).length;
  const nextCalendarItem = upcomingCalendar[0];

  if (activeTool === 'hub') {
    const showPlannedInHub = !mainNavTabs.includes('planned');
    const showActualInHub = !mainNavTabs.includes('actual');
    const orderedToolIds = normalizeOtherToolsOrder(toolsOrder).filter(
      (id) => !mainNavTabs.includes(id) && !hiddenTools.includes(id)
    );

    if (!showPlannedInHub && !showActualInHub && orderedToolIds.length === 0) {
      return (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-12 text-center space-y-3 mt-1">
          <p className="text-sm font-semibold text-[#232642]">
            Все разделы вынесены или скрыты
          </p>
          <p className="text-xs text-[#5D6182]">
            Вы можете настроить отображение разделов и вкладок в настройках
          </p>
          <button
            type="button"
            onClick={onOpenOtherSettings}
            className="min-h-[44px] px-5 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-2"
          >
            <Settings className="w-4 h-4" />
            <span>Настроить разделы</span>
          </button>
        </div>
      );
    }

    const renderTile = (toolId: OtherToolId): React.ReactNode => {
      switch (toolId) {
        case 'todos':
          return (
            <button
              key="todos"
              type="button"
              onClick={() => onSelectTool('todos')}
              className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] hover:bg-[#C7F3F6]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#C7F3F6]/75 flex items-center justify-center text-[#838BCC]">
                <ListTodo className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Список дел</div>
                {activeTodoCount > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {activeTodoCount} активн.
                  </div>
                )}
              </div>
            </button>
          );
        case 'deadlines':
          return (
            <button
              key="deadlines"
              type="button"
              onClick={() => onSelectTool('deadlines')}
              className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] hover:bg-[#FADCFE]/30 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FADCFE]/65 flex items-center justify-center text-[#838BCC]">
                <CalendarClock className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Дедлайны</div>
                {activeDeadlines.length > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {activeDeadlines.length} задач
                    {overdueDeadlinesCount > 0 && (
                      <span className="text-rose-600 font-semibold">
                        {' '}
                        · {overdueDeadlinesCount} проср.
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        case 'calendar':
          return (
            <button
              key="calendar"
              type="button"
              onClick={() => onSelectTool('calendar')}
              className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] hover:bg-[#C7F3F6]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#C7F3F6]/80 flex items-center justify-center text-[#4E88B8]">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Календарь</div>
                {todayCalendarCount > 0 ? (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {todayCalendarCount} сегодня
                  </div>
                ) : nextCalendarItem ? (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {formatShortDateLabel(nextCalendarItem.date)}
                  </div>
                ) : null}
              </div>
            </button>
          );
        case 'hospital':
          return (
            <button
              key="hospital"
              type="button"
              onClick={() => onSelectTool('hospital')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#A4C6E9]/20 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#A4C6E9]/40 flex items-center justify-center text-[#838BCC]">
                <Baby className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">В роддом</div>
                {hospitalItems.length > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {packedHospitalCount}/{hospitalItems.length}
                  </div>
                )}
              </div>
            </button>
          );
        case 'notes':
          return (
            <button
              key="notes"
              type="button"
              onClick={() => onSelectTool('notes')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#B8AEE3]/20 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#B8AEE3]/35 flex items-center justify-center text-[#838BCC]">
                <StickyNote className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Заметки</div>
                {notes.length > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {notes.length}
                  </div>
                )}
              </div>
            </button>
          );
        case 'wishes':
          return (
            <button
              key="wishes"
              type="button"
              onClick={() => onSelectTool('wishes')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#FADCFE]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FADCFE]/70 flex items-center justify-center text-[#838BCC]">
                <Lightbulb className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Пожелания</div>
                {activeWishesCount > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {activeWishesCount}
                  </div>
                )}
              </div>
            </button>
          );
        case 'pressure': {
          const latest = pressureEntries[0];
          return (
            <button
              key="pressure"
              type="button"
              onClick={() => onSelectTool('pressure')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#FADCFE]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FADCFE]/65 flex items-center justify-center text-[#838BCC]">
                <HeartPulse className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Давление</div>
                {latest && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {latest.systolic}/{latest.diastolic}
                  </div>
                )}
              </div>
            </button>
          );
        }
        case 'water':
          return (
            <button
              key="water"
              type="button"
              onClick={() => onSelectTool('water')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#C7F3F6]/40 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#C7F3F6]/85 flex items-center justify-center text-[#4E88B8]">
                <Droplets className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Вода</div>
                {todayWaterMl > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {formatWaterMl(todayWaterMl)}
                  </div>
                )}
              </div>
            </button>
          );
        case 'kicks':
          return (
            <button
              key="kicks"
              type="button"
              onClick={() => onSelectTool('kicks')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#FADCFE]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FADCFE]/75 flex items-center justify-center text-[#838BCC]">
                <Footprints className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Толчки</div>
                {todayKicksCount > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {todayKicksCount} сегодня
                  </div>
                )}
              </div>
            </button>
          );
        case 'compare':
          return (
            <button
              key="compare"
              type="button"
              onClick={() => onSelectTool('compare')}
              className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] hover:bg-[#838BCC]/12 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#838BCC]/18 flex items-center justify-center text-[#838BCC]">
                <Scale className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#232642]">Сравнить</div>
                {items.length > 0 && (
                  <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                    {items.length} товаров
                  </div>
                )}
              </div>
            </button>
          );
      }
    };

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
        {showPlannedInHub && (
          <button
            key="planned"
            type="button"
            onClick={() => onSelectTool('planned')}
            className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] hover:bg-[#FADCFE]/35 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FADCFE]/75 flex items-center justify-center text-[#838BCC]">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#232642]">Планируемые</div>
              {plannedItemsCount > 0 && (
                <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                  {plannedItemsCount} товаров
                </div>
              )}
            </div>
          </button>
        )}
        {showActualInHub && (
          <button
            key="actual"
            type="button"
            onClick={() => onSelectTool('actual')}
            className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] hover:bg-[#B8AEE3]/20 active:scale-[0.98] p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all min-h-[126px]"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#B8AEE3]/40 flex items-center justify-center text-[#838BCC]">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#232642]">Фактические</div>
              {actualItemsCount > 0 && (
                <div className="mt-0.5 text-xs text-[#5D6182] tabular-nums">
                  {actualItemsCount} товаров
                </div>
              )}
            </div>
          </button>
        )}
        {orderedToolIds.map((toolId) => renderTile(toolId))}
      </div>
    );
  }

  if (activeTool === 'hospital') {
    return (
      <HospitalChecklistView
        items={hospitalItems}
        hospitalLists={hospitalLists}
        hospitalSections={hospitalSections}
        collapsedSections={collapsedHospitalSections}
        strikethroughPacked={hospitalStrikethroughPacked}
        purchaseItems={items}
        purchaseCategories={categories}
        purchaseCurrencies={currencies}
        secondaryCurrencyForRub={secondaryCurrencyForRub}
        onChangeCollapsedSections={onChangeCollapsedHospitalSections}
        onToggleStrikethroughPacked={onToggleHospitalStrikethroughPacked}
        onUpdateLists={onUpdateHospitalLists}
        onDeleteList={onDeleteHospitalList}
        onBack={() => onSelectTool('hub')}
        onTogglePacked={onToggleHospitalPacked}
        onSaveItem={onSaveHospitalItem}
        onReorderItems={onReorderHospitalItems}
        onDeleteItem={onDeleteHospitalItem}
        onCopyToPlanned={onCopyHospitalToPlanned}
        onAddList={onAddHospitalList}
        onAddSection={onAddHospitalSection}
        onRenameSection={onRenameHospitalSection}
        onDeleteSection={onDeleteHospitalSection}
        onPreviewPurchasePhoto={onPreviewPurchasePhoto}
        onOpenPurchaseEditor={onOpenPurchaseEditor}
      />
    );
  }

  if (activeTool === 'deadlines') {
    return (
      <DeadlinesView
        todos={todos}
        todoLists={todoLists}
        todoSections={todoSections}
        strikethroughDone={todoStrikethroughDone}
        currencies={currencies}
        secondaryCurrencyForRub={secondaryCurrencyForRub}
        onBack={() => onSelectTool('hub')}
        onToggleTodo={onToggleTodo}
        onToggleArchiveTodo={onToggleArchiveTodo}
        onSaveTodo={onSaveTodo}
        onDeleteTodo={onDeleteTodo}
        onAddSection={onAddTodoSection}
      />
    );
  }

  if (activeTool === 'calendar') {
    return (
      <CalendarView
        events={calendarEvents}
        todos={todos}
        onBack={() => onSelectTool('hub')}
        onSaveEvent={onSaveCalendarEvent}
        onDeleteEvent={onDeleteCalendarEvent}
        onToggleTodo={onToggleTodo}
      />
    );
  }

  if (activeTool === 'notes') {
    return (
      <NotesView
        notes={notes}
        onBack={() => onSelectTool('hub')}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />
    );
  }

  if (activeTool === 'wishes') {
    return (
      <AppWishesView
        wishes={wishes}
        onSaveWish={onSaveWish}
        onDeleteWish={onDeleteWish}
      />
    );
  }

  if (activeTool === 'pressure') {
    return (
      <BloodPressureView
        entries={pressureEntries}
        thresholdSys={pressureThresholdSys}
        thresholdDia={pressureThresholdDia}
        onUpdateThreshold={onUpdatePressureThreshold}
        onBack={() => onSelectTool('hub')}
        onSaveEntry={onSavePressureEntry}
        onDeleteEntry={onDeletePressureEntry}
      />
    );
  }

  if (activeTool === 'water') {
    return (
      <WaterTrackerView
        entries={waterEntries}
        collapsedDays={collapsedWaterDays}
        onChangeCollapsedDays={onChangeCollapsedWaterDays}
        onBack={() => onSelectTool('hub')}
        onSaveEntry={onSaveWaterEntry}
        onDeleteEntry={onDeleteWaterEntry}
      />
    );
  }

  if (activeTool === 'kicks') {
    return (
      <KicksTrackerView
        entries={kickEntries}
        sortDirection={kicksSortDirection}
        collapsedDays={collapsedKickDays}
        onChangeSortDirection={onChangeKicksSortDirection}
        onChangeCollapsedDays={onChangeCollapsedKickDays}
        onBack={() => onSelectTool('hub')}
        onSaveEntry={onSaveKickEntry}
        onDeleteEntry={onDeleteKickEntry}
      />
    );
  }

  if (activeTool === 'compare') {
    return (
      <CompareView
        items={items}
        categories={categories}
        currencies={currencies}
        onBack={() => onSelectTool('hub')}
      />
    );
  }

  return (
    <TodoChecklistView
      todos={todos}
      todoLists={todoLists}
      todoSections={todoSections}
      collapsedSections={collapsedTodoSections}
      showCompleted={showCompletedTodos}
      showArchived={showArchivedTodos}
      strikethroughDone={todoStrikethroughDone}
      currencies={currencies}
      secondaryCurrencyForRub={secondaryCurrencyForRub}
      onChangeCollapsedSections={onChangeCollapsedTodoSections}
      onToggleShowCompleted={onToggleShowCompleted}
      onToggleShowArchived={onToggleShowArchivedTodos}
      onToggleStrikethroughDone={onToggleTodoStrikethroughDone}
      onUpdateLists={onUpdateTodoLists}
      onDeleteList={onDeleteTodoList}
      onBack={() => onSelectTool('hub')}
      onToggleTodo={onToggleTodo}
      onToggleArchiveTodo={onToggleArchiveTodo}
      onSaveTodo={onSaveTodo}
      onDeleteTodo={onDeleteTodo}
      onAddList={onAddTodoList}
      onAddSection={onAddTodoSection}
      onRenameSection={onRenameTodoSection}
      onDeleteSection={onDeleteTodoSection}
    />
  );
};
