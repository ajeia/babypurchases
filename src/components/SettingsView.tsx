import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Baby,
  CalendarClock,
  CalendarDays,
  Check,
  Coins,
  Download,
  Droplets,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Footprints,
  HeartPulse,
  History,
  LayoutGrid,
  Lightbulb,
  ListTodo,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  Share2,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CURRENT_APP_VERSION, RELEASE_NOTES } from '../data/releases';
import {
  createId,
  DEFAULT_HOSPITAL_LISTS,
  DEFAULT_TODO_LISTS,
  normalizeMainNavTabs,
  normalizeOtherToolsOrder,
  normalizeStartTab,
  sortSizeChart,
} from '../db/storage';
import {
  AppSettings,
  BloodPressureEntry,
  CalendarEvent,
  Category,
  Currency,
  HospitalItem,
  KickEntry,
  MainTab,
  NavSectionId,
  NoteItem,
  OtherToolId,
  PurchaseItem,
  SizeChartEntry,
  TodoItem,
  TrashEntry,
  WaterEntry,
  WishItem,
} from '../types';
import { formatMoney } from '../utils/currency';
import {
  buildExcelBytes,
  buildPdfBytes,
  ExportScope,
  shareOrDownloadBinaryFile,
} from '../utils/exportLists';
import { getItemPhotos } from '../utils/image';
import { useBackLayer } from '../utils/backNavigation';
import { formatBpDateTime } from '../utils/pressureAnalytics';
import { getRecurrenceShortLabel } from '../utils/todoRecurrence';
import { getKickIntensityLabel } from './KicksTrackerView';
import { PWAInstallButton } from './PWAInstallButton';
import { formatWaterMl } from './WaterTrackerView';

const EMOJI_SUGGESTIONS = [
  '👕',
  '🩺',
  '🛏️',
  '✈️',
  '🍼',
  '🧸',
  '🧴',
  '🤱',
  '🤰',
  '👩',
  '❤️',
  '💊',
  '🌡️',
  '🩹',
  '🧻',
  '🧼',
  '🚼',
  '👟',
  '🧦',
  '🧢',
  '🧣',
  '🛁',
  '🥣',
  '📚',
  '🎒',
  '🛒',
  '🎁',
  '🪄',
];

export type PurchasesSettingsSection = 'categories' | 'sizes' | 'currencies' | 'app';
export type OtherSettingsSection = 'sections' | 'trash' | 'app';

export interface ParsedBackupPayload {
  items?: PurchaseItem[];
  settings?: Partial<AppSettings>;
  todos?: TodoItem[];
  hospitalItems?: HospitalItem[];
  notes?: NoteItem[];
  pressure?: BloodPressureEntry[];
  water?: WaterEntry[];
  kicks?: KickEntry[];
  wishes?: WishItem[];
  calendar?: CalendarEvent[];
  trash?: TrashEntry[];
}

interface SettingsViewProps {
  isOpen: boolean;
  mode: 'purchases' | 'other';
  activePurchaseTab?: 'planned' | 'actual';
  initialPurchasesSection?: PurchasesSettingsSection;
  initialOtherSection?: OtherSettingsSection;
  settings: AppSettings;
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
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onImportBackup: (mode: 'replace' | 'merge', payload: ParsedBackupPayload) => Promise<void>;
  onRestoreTrash: (entryId: string) => Promise<void>;
  onDeleteTrashForever: (entryId: string) => Promise<void>;
  onClearTrash: () => Promise<void>;
  onClose: () => void;
}

function formatDeletedAt(ts: number): string {
  try {
    return new Date(ts).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  isOpen,
  mode,
  activePurchaseTab = 'planned',
  initialPurchasesSection = 'categories',
  initialOtherSection = 'sections',
  settings,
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
  onSaveSettings,
  onImportBackup,
  onRestoreTrash,
  onDeleteTrashForever,
  onClearTrash,
  onClose,
}) => {
  const [purchasesSection, setPurchasesSection] =
    useState<PurchasesSettingsSection>(initialPurchasesSection);
  const [otherSection, setOtherSection] = useState<OtherSettingsSection>(initialOtherSection);

  const [newCatEmoji, setNewCatEmoji] = useState('🛍️');
  const [newCatName, setNewCatName] = useState('');

  const [newSizeValue, setNewSizeValue] = useState('');
  const [newSizeAgeLabel, setNewSizeAgeLabel] = useState('');

  const [newCurName, setNewCurName] = useState('');
  const [newCurSymbol, setNewCurSymbol] = useState('');
  const [newCurRate, setNewCurRate] = useState('');

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedBackupPayload | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Selective backup export state
  const [isBackupExportOpen, setIsBackupExportOpen] = useState(false);
  const [backupSelection, setBackupSelection] = useState({
    purchases: true,
    todos: true,
    hospital: true,
    notes: true,
    pressure: true,
    water: true,
    kicks: true,
    wishes: true,
    calendar: true,
    trash: true,
  });

  // Share list modal state (PDF / Excel)
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [selectedExportScopes, setSelectedExportScopes] = useState<ExportScope[]>(['planned']);
  const [includeArchivedExport, setIncludeArchivedExport] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Confirm empty trash & item deletions
  const [confirmClearTrash, setConfirmClearTrash] = useState(false);
  const [pendingDeleteAction, setPendingDeleteAction] = useState<{
    title: string;
    subtitle?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Release notes modal
  const [isReleasesOpen, setIsReleasesOpen] = useState(false);
  const [showNavEditorInPurchases, setShowNavEditorInPurchases] = useState(false);

  useBackLayer(isOpen, onClose);
  useBackLayer(isOpen && isBackupExportOpen, () => setIsBackupExportOpen(false));
  useBackLayer(isOpen && Boolean(pendingImport), () => setPendingImport(null));
  useBackLayer(isOpen && isShareOpen, () => setIsShareOpen(false));
  useBackLayer(isOpen && confirmClearTrash, () => setConfirmClearTrash(false));
  useBackLayer(isOpen && Boolean(pendingDeleteAction), () => setPendingDeleteAction(null));
  useBackLayer(isOpen && isReleasesOpen, () => setIsReleasesOpen(false));

  React.useEffect(() => {
    if (isOpen) {
      setPurchasesSection(initialPurchasesSection);
      setOtherSection(initialOtherSection);
      setShowNavEditorInPurchases(false);
      setBackupMessage(null);
      setIsBackupExportOpen(false);
      setPendingImport(null);
      setConfirmClearTrash(false);
      setPendingDeleteAction(null);
      setIsReleasesOpen(false);
      setExportStatus(null);
    }
  }, [isOpen, initialPurchasesSection, initialOtherSection]);

  const hospitalLists = useMemo(
    () =>
      settings.hospitalLists?.length ? settings.hospitalLists : DEFAULT_HOSPITAL_LISTS,
    [settings.hospitalLists]
  );

  const todoLists = useMemo(
    () => (settings.todoLists?.length ? settings.todoLists : DEFAULT_TODO_LISTS),
    [settings.todoLists]
  );

  const categoryMap = useMemo(
    () => new Map(settings.categories.map((c) => [c.id, c])),
    [settings.categories]
  );

  const currencyMap = useMemo(
    () => new Map(settings.currencies.map((c) => [c.code, c])),
    [settings.currencies]
  );

  const archivedCount = useMemo(
    () => items.filter((i) => i.status === 'actual' && Boolean(i.archived)).length,
    [items]
  );

  const orderedOtherToolIds = useMemo(
    () => normalizeOtherToolsOrder(settings.otherToolsOrder),
    [settings.otherToolsOrder]
  );

  const mainNavTabs = useMemo(
    () => normalizeMainNavTabs(settings.mainNavTabs),
    [settings.mainNavTabs]
  );

  const startTab = useMemo(
    () => normalizeStartTab(settings.startTab, mainNavTabs),
    [settings.startTab, mainNavTabs]
  );

  if (!isOpen) return null;

  const updateCategories = async (categories: Category[]) => {
    const normalized = categories.map((c, idx) => ({ ...c, order: idx }));
    await onSaveSettings({ ...settings, categories: normalized });
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const emoji = newCatEmoji.trim() || '📦';
    const nextCat: Category = {
      id: createId('cat'),
      name: trimmed,
      emoji,
      order: settings.categories.length,
    };
    await updateCategories([...settings.categories, nextCat]);
    setNewCatName('');
  };

  const handleUpdateCategory = async (id: string, patch: Partial<Category>) => {
    const next = settings.categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
    await updateCategories(next);
  };

  const handleMoveCategory = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= settings.categories.length) return;
    const copy = [...settings.categories];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await updateCategories(copy);
  };

  const handleDeleteCategory = async (id: string) => {
    if (settings.categories.length <= 1) return;
    await updateCategories(settings.categories.filter((c) => c.id !== id));
  };

  const sizeChart = settings.sizeChart || [];

  const handleAddSizeEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const size = newSizeValue.trim();
    const ageLabel = newSizeAgeLabel.trim();
    if (!size && !ageLabel) return;
    const nextEntry: SizeChartEntry = {
      id: createId('sz'),
      size,
      ageLabel,
    };
    await onSaveSettings({
      ...settings,
      sizeChart: sortSizeChart([...sizeChart, nextEntry]),
    });
    setNewSizeValue('');
    setNewSizeAgeLabel('');
  };

  const handleUpdateSizeEntry = async (id: string, patch: Partial<SizeChartEntry>) => {
    const next = sizeChart.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
    await onSaveSettings({ ...settings, sizeChart: next });
  };

  const handleSortSizeChart = async () => {
    const sorted = sortSizeChart(sizeChart);
    const changed = sorted.some((entry, idx) => entry.id !== sizeChart[idx]?.id);
    if (changed) {
      await onSaveSettings({ ...settings, sizeChart: sorted });
    }
  };

  const handleDeleteSizeEntry = async (id: string) => {
    const next = sizeChart.filter((entry) => entry.id !== id);
    await onSaveSettings({ ...settings, sizeChart: next });
  };

  const handleUpdateCurrencyRate = async (code: string, rateRaw: string) => {
    const parsed = Number(rateRaw.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0) return;
    const next = settings.currencies.map((c) =>
      c.code === code ? { ...c, rateToRub: parsed } : c
    );
    await onSaveSettings({ ...settings, currencies: next });
  };

  const handleUpdateCurrencyInfo = async (code: string, patch: Partial<Currency>) => {
    const next = settings.currencies.map((c) => (c.code === code ? { ...c, ...patch } : c));
    await onSaveSettings({ ...settings, currencies: next });
  };

  const handleAddCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCurName.trim();
    const symbol = newCurSymbol.trim();
    const rate = Number(newCurRate.replace(',', '.'));
    if (!name || !symbol || Number.isNaN(rate) || rate <= 0) return;

    const code = `CUR_${Date.now().toString(36).toUpperCase()}`;
    const next: Currency = { code, name, symbol, rateToRub: rate };
    await onSaveSettings({
      ...settings,
      currencies: [...settings.currencies, next],
    });
    setNewCurName('');
    setNewCurSymbol('');
    setNewCurRate('');
  };

  const handleDeleteCurrency = async (code: string) => {
    if (code === 'RUB') return;
    const remaining = settings.currencies.filter((c) => c.code !== code);
    const nextSecondary =
      settings.secondaryCurrencyForRub === code
        ? remaining.find((c) => c.code !== 'RUB')?.code || 'RUB'
        : settings.secondaryCurrencyForRub;
    await onSaveSettings({
      ...settings,
      currencies: remaining,
      secondaryCurrencyForRub: nextSecondary,
    });
  };

  const openBackupExportModal = () => {
    setBackupSelection({
      purchases: true,
      todos: true,
      hospital: true,
      notes: true,
      pressure: true,
      water: true,
      kicks: true,
      wishes: true,
      calendar: true,
      trash: true,
    });
    setIsBackupExportOpen(true);
  };

  const handleConfirmExportBackup = () => {
    const anySelected = Object.values(backupSelection).some(Boolean);
    if (!anySelected) return;

    const scopedSettings: Partial<AppSettings> = {
      hiddenOtherTools: settings.hiddenOtherTools,
      otherToolsOrder: settings.otherToolsOrder,
      mainNavTabs: settings.mainNavTabs,
      startTab: settings.startTab,
    };
    if (backupSelection.purchases) {
      scopedSettings.categories = settings.categories;
      scopedSettings.currencies = settings.currencies;
      scopedSettings.sizeChart = settings.sizeChart;
      scopedSettings.secondaryCurrencyForRub = settings.secondaryCurrencyForRub;
      scopedSettings.showArchivedActual = settings.showArchivedActual;
    }
    if (backupSelection.todos) {
      scopedSettings.todoLists = settings.todoLists;
      scopedSettings.todoSections = settings.todoSections;
      scopedSettings.collapsedTodoSections = settings.collapsedTodoSections;
      scopedSettings.showCompletedTodos = settings.showCompletedTodos;
      scopedSettings.showArchivedTodos = settings.showArchivedTodos;
      scopedSettings.todoStrikethroughDone = settings.todoStrikethroughDone;
    }
    if (backupSelection.hospital) {
      scopedSettings.hospitalLists = settings.hospitalLists;
      scopedSettings.hospitalSections = settings.hospitalSections;
      scopedSettings.collapsedHospitalSections = settings.collapsedHospitalSections;
      scopedSettings.hospitalStrikethroughPacked = settings.hospitalStrikethroughPacked;
    }
    if (backupSelection.water) {
      scopedSettings.collapsedWaterDays = settings.collapsedWaterDays;
    }
    if (backupSelection.kicks) {
      scopedSettings.kicksSortDirection = settings.kicksSortDirection;
      scopedSettings.collapsedKickDays = settings.collapsedKickDays;
    }

    const payload: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      settings: scopedSettings,
    };
    if (backupSelection.purchases) payload.items = items;
    if (backupSelection.todos) payload.todos = todos;
    if (backupSelection.hospital) payload.hospitalItems = hospitalItems;
    if (backupSelection.notes) payload.notes = notes;
    if (backupSelection.pressure) payload.pressure = pressureEntries;
    if (backupSelection.water) payload.water = waterEntries;
    if (backupSelection.kicks) payload.kicks = kickEntries;
    if (backupSelection.wishes) payload.wishes = wishes;
    if (backupSelection.calendar) payload.calendar = calendarEvents;
    if (backupSelection.trash) payload.trash = trash;

    const jsonString = JSON.stringify(payload, null, 2);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `malish-backup-${dateStr}.json`;
    setIsBackupExportOpen(false);

    const androidBridge = (
      window as unknown as {
        AndroidBridge?: { saveBackup?: (name: string, data: string) => void };
      }
    ).AndroidBridge;

    if (androidBridge?.saveBackup) {
      androidBridge.saveBackup(filename, jsonString);
      setBackupMessage('Выберите место для сохранения копии');
      return;
    }

    const blob = new Blob([jsonString], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Резервная копия сохранена');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ParsedBackupPayload>;
      const hasAnyArray =
        Array.isArray(parsed.items) ||
        Array.isArray(parsed.todos) ||
        Array.isArray(parsed.hospitalItems) ||
        Array.isArray(parsed.notes) ||
        Array.isArray(parsed.pressure) ||
        Array.isArray(parsed.water) ||
        Array.isArray(parsed.kicks) ||
        Array.isArray(parsed.wishes) ||
        Array.isArray(parsed.calendar) ||
        Array.isArray(parsed.trash);
      if (!parsed || typeof parsed !== 'object' || (!hasAnyArray && !parsed.settings)) {
        setBackupMessage('Неверный формат файла');
        return;
      }
      setPendingImport({
        items: Array.isArray(parsed.items) ? parsed.items : undefined,
        settings:
          parsed.settings && typeof parsed.settings === 'object'
            ? parsed.settings
            : undefined,
        todos: Array.isArray(parsed.todos) ? parsed.todos : undefined,
        hospitalItems: Array.isArray(parsed.hospitalItems) ? parsed.hospitalItems : undefined,
        notes: Array.isArray(parsed.notes) ? parsed.notes : undefined,
        pressure: Array.isArray(parsed.pressure) ? parsed.pressure : undefined,
        water: Array.isArray(parsed.water) ? parsed.water : undefined,
        kicks: Array.isArray(parsed.kicks) ? parsed.kicks : undefined,
        wishes: Array.isArray(parsed.wishes) ? parsed.wishes : undefined,
        calendar: Array.isArray(parsed.calendar) ? parsed.calendar : undefined,
        trash: Array.isArray(parsed.trash) ? parsed.trash : undefined,
      });
    } catch {
      setBackupMessage('Не удалось прочитать файл');
    } finally {
      e.target.value = '';
    }
  };

  const confirmImportAction = async (importMode: 'replace' | 'merge') => {
    if (!pendingImport) return;
    const payload = pendingImport;
    setPendingImport(null);
    await onImportBackup(importMode, payload);
    const summaryParts = [
      Array.isArray(payload.items) ? `покупок: ${payload.items.length}` : null,
      Array.isArray(payload.todos) ? `дел: ${payload.todos.length}` : null,
      Array.isArray(payload.hospitalItems)
        ? `в роддом: ${payload.hospitalItems.length}`
        : null,
      Array.isArray(payload.notes) ? `заметок: ${payload.notes.length}` : null,
      Array.isArray(payload.pressure) ? `давление: ${payload.pressure.length}` : null,
      Array.isArray(payload.water) ? `вода: ${payload.water.length}` : null,
      Array.isArray(payload.kicks) ? `толчки: ${payload.kicks.length}` : null,
      Array.isArray(payload.wishes) ? `пожеланий: ${payload.wishes.length}` : null,
      Array.isArray(payload.calendar) ? `календарь: ${payload.calendar.length}` : null,
    ].filter(Boolean);
    const details = summaryParts.length > 0 ? ` (${summaryParts.join(', ')})` : '';
    setBackupMessage(
      importMode === 'replace'
        ? `Данные восстановлены${details}`
        : `Добавлено к текущим данным${details}`
    );
  };

  const openShareModal = () => {
    const initialScope: ExportScope =
      mode === 'purchases'
        ? activePurchaseTab === 'actual'
          ? 'actual'
          : 'planned'
        : `hospital:${hospitalLists[0]?.id || 'russia'}`;
    setSelectedExportScopes([initialScope]);
    setIncludeArchivedExport(Boolean(settings.showArchivedActual));
    setExportStatus(null);
    setIsShareOpen(true);
  };

  const toggleExportScope = (scope: ExportScope) => {
    setSelectedExportScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleShareFormat = async (format: 'pdf' | 'xlsx') => {
    if (selectedExportScopes.length === 0 || isExporting) return;
    setIsExporting(true);
    setExportStatus(null);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const dataset = { items, todos, hospitalItems, notes, pressureEntries, settings };
      if (format === 'xlsx') {
        const bytes = buildExcelBytes(selectedExportScopes, dataset, {
          includeArchived: includeArchivedExport,
        });
        const res = await shareOrDownloadBinaryFile(
          `malish-spiski-${dateStr}.xlsx`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          bytes
        );
        setExportStatus(
          res === 'download' ? 'Файл Excel скачан' : 'Выберите приложение для отправки'
        );
      } else {
        const bytes = await buildPdfBytes(selectedExportScopes, dataset, {
          includeArchived: includeArchivedExport,
        });
        const res = await shareOrDownloadBinaryFile(
          `malish-spiski-${dateStr}.pdf`,
          'application/pdf',
          bytes
        );
        setExportStatus(
          res === 'download' ? 'Файл PDF скачан' : 'Выберите приложение для отправки'
        );
      }
    } catch {
      setExportStatus('Не удалось сформировать файл');
    } finally {
      setIsExporting(false);
    }
  };

  const toggleHiddenTool = async (toolId: OtherToolId) => {
    const current = settings.hiddenOtherTools || [];
    const next = current.includes(toolId)
      ? current.filter((id) => id !== toolId)
      : [...current, toolId];
    await onSaveSettings({ ...settings, hiddenOtherTools: next });
  };

  const handleMoveOtherTool = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedOtherToolIds.length) return;
    const copy = [...orderedOtherToolIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await onSaveSettings({ ...settings, otherToolsOrder: copy });
  };

  const handleSetSectionPlacement = async (
    sectionId: NavSectionId,
    placement: 'tab' | 'other'
  ) => {
    const isInTabs = mainNavTabs.includes(sectionId);
    let nextTabs = mainNavTabs;
    if (placement === 'tab' && !isInTabs) {
      const otherIdx = mainNavTabs.indexOf('other');
      if (otherIdx >= 0) {
        nextTabs = [
          ...mainNavTabs.slice(0, otherIdx),
          sectionId,
          ...mainNavTabs.slice(otherIdx),
        ];
      } else {
        nextTabs = [...mainNavTabs, sectionId];
      }
    } else if (placement === 'other' && isInTabs) {
      nextTabs = normalizeMainNavTabs(mainNavTabs.filter((t) => t !== sectionId));
    }
    const nextStart = normalizeStartTab(settings.startTab, nextTabs);
    await onSaveSettings({
      ...settings,
      mainNavTabs: nextTabs,
      startTab: nextStart,
    });
  };

  const handleMoveNavTab = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= mainNavTabs.length) return;
    const copy = [...mainNavTabs];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await onSaveSettings({ ...settings, mainNavTabs: copy });
  };

  const handleSetStartTab = async (tab: MainTab) => {
    await onSaveSettings({
      ...settings,
      startTab: normalizeStartTab(tab, mainNavTabs),
    });
  };

  const navMetaById: Record<
    MainTab,
    { title: string; desc: string; icon: React.ReactNode }
  > = {
    planned: {
      title: 'Планируемые',
      desc: 'Список запланированных покупок',
      icon: <Sparkles className="w-4 h-4 text-[#838BCC]" />,
    },
    actual: {
      title: 'Фактические',
      desc: 'Купленные товары и расходы',
      icon: <ShoppingBag className="w-4 h-4 text-[#838BCC]" />,
    },
    other: {
      title: 'Другое',
      desc: 'Главный экран дополнительных разделов',
      icon: <LayoutGrid className="w-4 h-4 text-[#838BCC]" />,
    },
    todos: {
      title: 'Список дел',
      desc: 'Личные задачи и напоминания',
      icon: <ListTodo className="w-4 h-4 text-[#838BCC]" />,
    },
    deadlines: {
      title: 'Дедлайны',
      desc: 'Сводный список задач со сроком',
      icon: <CalendarClock className="w-4 h-4 text-[#838BCC]" />,
    },
    calendar: {
      title: 'Календарь',
      desc: 'События, напоминания и сроки дел',
      icon: <CalendarDays className="w-4 h-4 text-[#4E88B8]" />,
    },
    hospital: {
      title: 'В роддом',
      desc: 'Чек-листы сумок и документов',
      icon: <Baby className="w-4 h-4 text-[#838BCC]" />,
    },
    notes: {
      title: 'Заметки',
      desc: 'Важные записи, группы крови и памятки',
      icon: <StickyNote className="w-4 h-4 text-[#838BCC]" />,
    },
    wishes: {
      title: 'Пожелания',
      desc: 'Идеи для приложения и быстрая выгрузка',
      icon: <Lightbulb className="w-4 h-4 text-[#838BCC]" />,
    },
    pressure: {
      title: 'Давление',
      desc: 'Дневник измерений и отчёты PDF',
      icon: <HeartPulse className="w-4 h-4 text-[#838BCC]" />,
    },
    water: {
      title: 'Вода',
      desc: 'Быстрый трекер выпитой воды за день',
      icon: <Droplets className="w-4 h-4 text-[#4E88B8]" />,
    },
    kicks: {
      title: 'Толчки',
      desc: 'Отметка эпизодов шевелений и итог дня',
      icon: <Footprints className="w-4 h-4 text-[#838BCC]" />,
    },
    compare: {
      title: 'Сравнить',
      desc: 'Сравнение товаров и цены за единицу',
      icon: <Scale className="w-4 h-4 text-[#838BCC]" />,
    },
  };

  const renderNavigationAndSections = () => (
    <div className="space-y-4">
      {/* Start Tab Picker */}
      <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-3.5 space-y-2.5">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#232642]">
            Стартовая вкладка
          </h3>
          <p className="text-xs text-[#5D6182] mt-0.5">
            Открывается первой при запуске приложения
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {mainNavTabs.map((tab) => {
            const meta = navMetaById[tab];
            const isSelected = startTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => void handleSetStartTab(tab)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  isSelected
                    ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                    : 'bg-white border-[#B8AEE3]/50 text-[#232642] hover:bg-[#FADCFE]/25'
                }`}
              >
                <span className={isSelected ? '[&_svg]:text-[#FEFDF9]' : ''}>{meta.icon}</span>
                <span>{meta.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Navigation Tabs Order */}
      <div className="space-y-2">
        <div className="px-1 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#5D6182]">
            Порядок вкладок в навигации
          </span>
          <span className="text-[11px] text-[#5D6182] tabular-nums">
            {mainNavTabs.length}
          </span>
        </div>

        <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
          {mainNavTabs.map((tab, idx) => {
            const meta = navMetaById[tab];
            const isStart = startTab === tab;
            return (
              <div
                key={tab}
                className="p-2.5 sm:p-3 bg-[#FEFDF9] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#FADCFE]/50 flex items-center justify-center shrink-0">
                    {meta.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#232642] truncate">
                        {meta.title}
                      </span>
                      {isStart && (
                        <span className="text-[10px] font-semibold text-[#838BCC] bg-[#FADCFE]/65 px-1.5 py-0.5 rounded-md shrink-0">
                          Старт
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#5D6182] truncate">
                      {tab === 'other'
                        ? 'Всегда остаётся в навигации'
                        : meta.desc}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMoveNavTab(idx, -1)}
                    className="min-h-[38px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                    aria-label={`Сдвинуть «${meta.title}» вверх`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === mainNavTabs.length - 1}
                    onClick={() => void handleMoveNavTab(idx, 1)}
                    className="min-h-[38px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                    aria-label={`Сдвинуть «${meta.title}» вниз`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  {tab !== 'other' && (
                    <button
                      type="button"
                      onClick={() => void handleSetSectionPlacement(tab, 'other')}
                      title="Перенести в «Другое»"
                      aria-label={`Перенести «${meta.title}» в «Другое»`}
                      className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#838BCC] hover:bg-[#FADCFE]/45"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Placement of Purchases (Planned / Actual) */}
      <div className="space-y-2">
        <div className="px-1 text-xs font-semibold text-[#5D6182]">
          Покупки: во вкладках или в «Другом»
        </div>

        <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
          {(['planned', 'actual'] as const).map((purchaseTabId) => {
            const meta = navMetaById[purchaseTabId];
            const isTab = mainNavTabs.includes(purchaseTabId);
            return (
              <div
                key={purchaseTabId}
                className="p-3 bg-[#FEFDF9] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#FADCFE]/50 flex items-center justify-center shrink-0">
                    {meta.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#232642] truncate">
                      {meta.title}
                    </div>
                    <div className="text-[11px] text-[#5D6182] truncate">
                      {isTab ? 'Отдельная вкладка' : 'Плитка в «Другом»'}
                    </div>
                  </div>
                </div>

                <div className="inline-flex items-center p-0.5 bg-[#B8AEE3]/25 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSetSectionPlacement(purchaseTabId, 'tab')}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      isTab
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    Вкладка
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSetSectionPlacement(purchaseTabId, 'other')}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      !isTab
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    В Другое
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tools Placement & Order in "Другое" */}
      <div className="space-y-2">
        <div className="px-1 text-xs font-semibold text-[#5D6182]">
          Разделы: вкладка, порядок и видимость в «Другом»
        </div>

        <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
          {orderedOtherToolIds.map((toolId, idx) => {
            const tool = navMetaById[toolId];
            const isTab = mainNavTabs.includes(toolId);
            const isVisibleInOther = !(settings.hiddenOtherTools || []).includes(toolId);
            return (
              <div
                key={toolId}
                className="p-3 bg-[#FEFDF9] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#FADCFE]/50 flex items-center justify-center shrink-0">
                      {tool.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#232642] truncate">
                        {tool.title}
                      </div>
                      <div className="text-[11px] text-[#5D6182] truncate">
                        {tool.desc}
                      </div>
                    </div>
                  </div>

                  <div className="inline-flex items-center p-0.5 bg-[#B8AEE3]/25 rounded-xl shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSetSectionPlacement(toolId, 'tab')}
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        isTab
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'text-[#5D6182] hover:text-[#232642]'
                      }`}
                    >
                      Вкладка
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSetSectionPlacement(toolId, 'other')}
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        !isTab
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'text-[#5D6182] hover:text-[#232642]'
                      }`}
                    >
                      В Другое
                    </button>
                  </div>
                </div>

                {!isTab && (
                  <div className="flex items-center justify-between gap-2 pl-11 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void toggleHiddenTool(toolId)}
                      className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        isVisibleInOther
                          ? 'border-[#B8AEE3]/45 bg-white text-[#232642]'
                          : 'border-[#B8AEE3]/30 bg-[#F5F7FC] text-[#5D6182]'
                      }`}
                    >
                      {isVisibleInOther ? (
                        <>
                          <Eye className="w-3.5 h-3.5 text-[#838BCC]" />
                          <span>Виден в «Другом»</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Скрыт в «Другом»</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveOtherTool(idx, -1)}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                        aria-label={`Поднять «${tool.title}»`}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedOtherToolIds.length - 1}
                        onClick={() => void handleMoveOtherTool(idx, 1)}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                        aria-label={`Опустить «${tool.title}»`}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const nonBaseCurrencies = settings.currencies.filter((c) => c.code !== 'RUB');
  const activeSection = mode === 'purchases' ? purchasesSection : otherSection;

  const renderAppSection = () => {
    if (mode === 'purchases' && showNavEditorInPurchases) {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowNavEditorInPurchases(false)}
            className="min-h-[38px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-xs font-semibold text-[#232642] hover:bg-[#FADCFE]/25 inline-flex items-center gap-1.5"
          >
            <span>← Назад к общим настройкам</span>
          </button>
          {renderNavigationAndSections()}
        </div>
      );
    }

    return (
    <div className="space-y-4">
      {mode === 'purchases' && (
        <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-[#838BCC] shrink-0" />
              <h3 className="font-display text-sm font-semibold text-[#232642]">
                Вкладки и «Другое»
              </h3>
            </div>
            <p className="text-xs text-[#5D6182] mt-0.5 leading-relaxed">
              Порядок вкладок, стартовый экран и перенос разделов (старт: {navMetaById[startTab].title})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNavEditorInPurchases(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#FADCFE]/55 hover:bg-[#FADCFE]/85 text-xs font-semibold text-[#232642] shrink-0"
          >
            Настроить
          </button>
        </div>
      )}

      {mode === 'purchases' && (
        <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#838BCC] shrink-0" />
              <h3 className="font-display text-sm font-semibold text-[#232642]">
                Показывать архив
              </h3>
            </div>
            <p className="text-xs text-[#5D6182] mt-0.5 leading-relaxed">
              Отображать архивные товары в разделе «Фактические»
              {archivedCount > 0 ? ` (в архиве: ${archivedCount})` : ''}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings.showArchivedActual)}
            onClick={() =>
              onSaveSettings({
                ...settings,
                showArchivedActual: !settings.showArchivedActual,
              })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              settings.showArchivedActual ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                settings.showArchivedActual ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      )}

      {/* Share List (PDF & Excel) */}
      <div className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Share2 className="w-4 h-4 text-[#838BCC] shrink-0" />
          <h3 className="font-display text-sm font-semibold text-[#232642]">
            Поделиться списком
          </h3>
        </div>
        <p className="text-xs text-[#5D6182] leading-relaxed">
          Выгрузите выбранные списки покупок, список дел или сборы в роддом в удобный файл PDF или Excel, чтобы отправить близким.
        </p>
        <button
          type="button"
          onClick={openShareModal}
          className="w-full min-h-[44px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4" />
          <span>Выбрать списки и формат</span>
        </button>
      </div>

      {/* PWA Install */}
      <div className="rounded-2xl bg-[#B8AEE3]/15 border border-[#B8AEE3]/40 p-4 space-y-3">
        <h3 className="font-display text-sm font-semibold text-[#232642]">
          Установка на телефон
        </h3>
        <p className="text-xs text-[#5D6182] leading-relaxed">
          Приложение работает без интернета и хранит все покупки с фотографиями прямо на вашем устройстве.
        </p>
        <PWAInstallButton />
      </div>

      {/* Backup & Import */}
      <div className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-4 space-y-3">
        <h3 className="font-display text-sm font-semibold text-[#232642]">
          Резервная копия
        </h3>
        <p className="text-xs text-[#5D6182] leading-relaxed">
          Сохраните файл с выбранными разделами, чтобы перенести данные на другой телефон или сделать копию.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={openBackupExportModal}
            className="min-h-[44px] px-4 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm font-medium text-[#232642] hover:bg-white flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-[#838BCC]" />
            <span>Скачать копию</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm font-medium text-[#232642] hover:bg-white flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 text-[#838BCC]" />
            <span>Восстановить</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>
        {backupMessage && (
          <p className="text-xs font-medium text-[#838BCC]">{backupMessage}</p>
        )}
      </div>

      {/* Release Notes / Changelog */}
      <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#838BCC] shrink-0" />
            <h3 className="font-display text-sm font-semibold text-[#232642]">
              О релизах
            </h3>
            <span className="text-xs font-semibold text-[#838BCC] tabular-nums">
              v{CURRENT_APP_VERSION}
            </span>
          </div>
          <p className="text-xs text-[#5D6182] mt-0.5 leading-relaxed">
            Список изменений и новых возможностей по каждой версии
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsReleasesOpen(true)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#FADCFE]/55 hover:bg-[#FADCFE]/85 text-xs font-semibold text-[#232642] shrink-0"
        >
          Открыть
        </button>
      </div>
    </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
          <h2 className="font-display text-lg font-semibold text-[#232642]">
            {mode === 'purchases' ? 'Настройки покупок' : 'Настройки раздела'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
            aria-label="Закрыть настройки"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-4 py-2.5 border-b border-[#B8AEE3]/35 bg-[#FADCFE]/22">
          {mode === 'purchases' ? (
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#B8AEE3]/25 rounded-xl">
              {(
                [
                  { id: 'categories', label: 'Категории' },
                  { id: 'sizes', label: 'Размеры' },
                  { id: 'currencies', label: 'Валюты' },
                  { id: 'app', label: 'Общие' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPurchasesSection(tab.id)}
                  className={`min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                    purchasesSection === tab.id
                      ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                      : 'text-[#5D6182] hover:text-[#232642]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#B8AEE3]/25 rounded-xl">
              <button
                type="button"
                onClick={() => setOtherSection('sections')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  otherSection === 'sections'
                    ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                    : 'text-[#5D6182] hover:text-[#232642]'
                }`}
              >
                Разделы
              </button>
              <button
                type="button"
                onClick={() => setOtherSection('trash')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  otherSection === 'trash'
                    ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                    : 'text-[#5D6182] hover:text-[#232642]'
                }`}
              >
                {trash.length > 0 ? `Корзина (${trash.length})` : 'Корзина'}
              </button>
              <button
                type="button"
                onClick={() => setOtherSection('app')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  otherSection === 'app'
                    ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                    : 'text-[#5D6182] hover:text-[#232642]'
                }`}
              >
                Общие
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-safe space-y-5">
          {mode === 'purchases' && activeSection === 'categories' && (
            <>
              <form
                onSubmit={handleAddCategory}
                className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCatEmoji}
                    onChange={(e) => setNewCatEmoji(e.target.value)}
                    maxLength={4}
                    aria-label="Эмодзи категории"
                    className="w-12 min-h-[44px] text-center text-xl rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Новая категория"
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  <button
                    type="submit"
                    disabled={!newCatName.trim()}
                    className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center disabled:opacity-45"
                    aria-label="Добавить категорию"
                  >
                    <FolderPlus className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  {EMOJI_SUGGESTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewCatEmoji(emoji)}
                      className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-colors ${
                        newCatEmoji === emoji
                          ? 'bg-[#838BCC]/20 ring-1 ring-[#838BCC]'
                          : 'hover:bg-[#FEFDF9]'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </form>

              <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                {settings.categories.map((cat, idx) => (
                  <div key={cat.id} className="flex items-center gap-2 p-2.5 bg-[#FEFDF9]">
                    <input
                      type="text"
                      value={cat.emoji}
                      maxLength={4}
                      onChange={(e) => handleUpdateCategory(cat.id, { emoji: e.target.value })}
                      aria-label="Эмодзи"
                      className="w-11 min-h-[42px] text-center text-lg rounded-xl bg-[#FADCFE]/35 border border-[#B8AEE3]/40 focus:outline-none focus:border-[#838BCC]"
                    />
                    <input
                      type="text"
                      value={cat.name}
                      onChange={(e) => handleUpdateCategory(cat.id, { name: e.target.value })}
                      aria-label="Название категории"
                      className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#FADCFE]/20 focus:bg-[#FADCFE]/20 text-sm font-medium text-[#232642] focus:outline-none"
                    />
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCategory(idx, -1)}
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                        aria-label="Выше"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === settings.categories.length - 1}
                        onClick={() => handleMoveCategory(idx, 1)}
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#B8AEE3]/20 disabled:opacity-25"
                        aria-label="Ниже"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={settings.categories.length <= 1}
                        onClick={() =>
                          setPendingDeleteAction({
                            title: `Категория «${cat.emoji} ${cat.name}»`,
                            onConfirm: () => handleDeleteCategory(cat.id),
                          })
                        }
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50 disabled:opacity-25"
                        aria-label="Удалить категорию"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {mode === 'purchases' && activeSection === 'sizes' && (
            <>
              <div className="rounded-2xl bg-[#B8AEE3]/15 border border-[#B8AEE3]/45 p-3.5 text-xs text-[#5D6182] leading-relaxed">
                Укажите соответствие размера и возраста — в карточке товара при вводе одного поля второе подставится автоматически (для категории «Одежда»).
              </div>

              <form
                onSubmit={handleAddSizeEntry}
                className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-3 space-y-2.5"
              >
                <div className="text-xs font-semibold text-[#5D6182] flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5 text-[#838BCC]" />
                  <span>Добавить строку в размерную таблицу</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSizeValue}
                    onChange={(e) => setNewSizeValue(e.target.value)}
                    placeholder="Размер (62)"
                    className="w-28 min-h-[44px] px-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="text"
                    value={newSizeAgeLabel}
                    onChange={(e) => setNewSizeAgeLabel(e.target.value)}
                    placeholder="Возраст (1-3 мес)"
                    className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  <button
                    type="submit"
                    disabled={!newSizeValue.trim() && !newSizeAgeLabel.trim()}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center disabled:opacity-45 shrink-0"
                    aria-label="Добавить размер"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </form>

              {sizeChart.length === 0 ? (
                <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] p-6 text-center text-xs text-[#5D6182]">
                  Размерная таблица пока пуста
                </div>
              ) : (
                <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                  {sizeChart.map((entry) => (
                    <div key={entry.id} className="flex items-center gap-2 p-2.5 bg-[#FEFDF9]">
                      <input
                        type="text"
                        value={entry.size}
                        onChange={(e) =>
                          handleUpdateSizeEntry(entry.id, { size: e.target.value })
                        }
                        onBlur={handleSortSizeChart}
                        placeholder="Размер"
                        aria-label="Размер"
                        className="w-24 min-h-[42px] px-2.5 rounded-xl bg-[#FADCFE]/35 border border-[#B8AEE3]/40 text-sm font-semibold text-[#232642] focus:outline-none focus:border-[#838BCC]"
                      />
                      <span className="text-xs text-[#5D6182] shrink-0" aria-hidden="true">
                        ↔
                      </span>
                      <input
                        type="text"
                        value={entry.ageLabel}
                        onChange={(e) =>
                          handleUpdateSizeEntry(entry.id, { ageLabel: e.target.value })
                        }
                        onBlur={handleSortSizeChart}
                        placeholder="Возраст"
                        aria-label="Возраст"
                        className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/40 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDeleteAction({
                            title: `Размер ${entry.size || '—'} (${entry.ageLabel || '—'})`,
                            onConfirm: () => handleDeleteSizeEntry(entry.id),
                          })
                        }
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
                        aria-label="Удалить строку размера"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {mode === 'purchases' && activeSection === 'currencies' && (
            <>
              <div className="rounded-2xl bg-[#B8AEE3]/15 border border-[#B8AEE3]/45 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-[#5D6182]">
                  При вводе цены в ₽ дополнительно показывать в:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {nonBaseCurrencies.map((cur) => {
                    const selected = settings.secondaryCurrencyForRub === cur.code;
                    return (
                      <button
                        key={cur.code}
                        type="button"
                        onClick={() =>
                          onSaveSettings({ ...settings, secondaryCurrencyForRub: cur.code })
                        }
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-[#838BCC] text-[#FEFDF9]'
                            : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#232642]'
                        }`}
                      >
                        {cur.symbol} {cur.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                {settings.currencies.map((cur) => (
                  <div key={cur.code} className="p-3 bg-[#FEFDF9] space-y-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={cur.symbol}
                        maxLength={4}
                        onChange={(e) =>
                          handleUpdateCurrencyInfo(cur.code, { symbol: e.target.value })
                        }
                        aria-label="Символ валюты"
                        className="w-11 min-h-[42px] text-center font-semibold text-base rounded-xl bg-[#FADCFE]/35 border border-[#B8AEE3]/40 focus:outline-none focus:border-[#838BCC]"
                      />
                      <input
                        type="text"
                        value={cur.name}
                        onChange={(e) =>
                          handleUpdateCurrencyInfo(cur.code, { name: e.target.value })
                        }
                        aria-label="Название валюты"
                        className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl bg-transparent hover:bg-[#FADCFE]/20 focus:bg-[#FADCFE]/20 text-sm font-medium text-[#232642] focus:outline-none"
                      />

                      {cur.code === 'RUB' ? (
                        <span className="text-xs font-medium text-[#5D6182] px-2">
                          Базовая
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs text-[#5D6182] whitespace-nowrap">
                            1 {cur.symbol} =
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={cur.rateToRub}
                            onChange={(e) => handleUpdateCurrencyRate(cur.code, e.target.value)}
                            aria-label={`Курс ${cur.name} к рублю`}
                            className="w-24 min-h-[42px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm font-semibold tabular-nums text-right text-[#232642] focus:outline-none focus:border-[#838BCC]"
                          />
                          <span className="text-xs font-semibold text-[#5D6182]">₽</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDeleteAction({
                                title: `Валюта «${cur.symbol} ${cur.name}»`,
                                onConfirm: () => handleDeleteCurrency(cur.code),
                              })
                            }
                            className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50"
                            aria-label="Удалить валюту"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    {cur.code !== 'RUB' && cur.rateToRub > 0 && (
                      <div className="text-[11px] text-[#5D6182] pl-13 tabular-nums">
                        Пример: {formatMoney(500, cur.symbol)} ={' '}
                        {formatMoney(500 * cur.rateToRub, '₽')}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddCurrency}
                className="rounded-2xl bg-[#FADCFE]/25 border border-[#B8AEE3]/45 p-3 space-y-2.5"
              >
                <div className="text-xs font-semibold text-[#5D6182] flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#838BCC]" />
                  <span>Добавить валюту</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCurSymbol}
                    onChange={(e) => setNewCurSymbol(e.target.value)}
                    maxLength={4}
                    placeholder="₺"
                    className="w-12 min-h-[44px] text-center text-base font-semibold rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="text"
                    value={newCurName}
                    onChange={(e) => setNewCurName(e.target.value)}
                    placeholder="Название"
                    className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={newCurRate}
                    onChange={(e) => setNewCurRate(e.target.value)}
                    placeholder="₽ за 1"
                    className="w-24 min-h-[44px] px-2.5 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm tabular-nums text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                  />
                  <button
                    type="submit"
                    disabled={!newCurName.trim() || !newCurSymbol.trim() || !newCurRate}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center disabled:opacity-45"
                    aria-label="Добавить валюту"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </>
          )}

          {mode === 'other' && activeSection === 'sections' && (
            <div className="space-y-4">
              {renderNavigationAndSections()}

              <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-[#232642]">
                    Список дел: выполненные задачи
                  </h3>
                  <p className="text-xs text-[#5D6182] mt-0.5 leading-relaxed">
                    По умолчанию завершённые дела скрываются
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(settings.showCompletedTodos)}
                  onClick={() =>
                    onSaveSettings({
                      ...settings,
                      showCompletedTodos: !settings.showCompletedTodos,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.showCompletedTodos ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      settings.showCompletedTodos ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-[#232642]">
                    Список дел: архив
                  </h3>
                  <p className="text-xs text-[#5D6182] mt-0.5 leading-relaxed">
                    Отображать архивные задачи в списках дел
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(settings.showArchivedTodos)}
                  onClick={() =>
                    onSaveSettings({
                      ...settings,
                      showArchivedTodos: !settings.showArchivedTodos,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.showArchivedTodos ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      settings.showArchivedTodos ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {mode === 'other' && activeSection === 'trash' && (
            <div className="space-y-3">
              {trash.length === 0 ? (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] px-6 py-10 text-center space-y-1.5">
                  <Trash2 className="w-7 h-7 mx-auto text-[#838BCC]/60" />
                  <p className="text-sm font-semibold text-[#232642]">Корзина пуста</p>
                  <p className="text-xs text-[#5D6182]">
                    Удалённые покупки, дела, заметки, давление и пункты в роддом появятся здесь
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-medium text-[#5D6182] tabular-nums">
                      Удалено объектов: {trash.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmClearTrash(true)}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Очистить корзину
                    </button>
                  </div>

                  {confirmClearTrash && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 p-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-red-900">
                        Удалить всё навсегда?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmClearTrash(false)}
                          className="min-h-[34px] px-3 rounded-lg bg-white border border-red-200 text-xs font-semibold text-[#232642]"
                        >
                          Нет
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmClearTrash(false);
                            await onClearTrash();
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold"
                        >
                          Да
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                    {trash.map((entry) => {
                      let title = '';
                      let subtitle = '';
                      let cover: string | undefined;
                      let emoji = '🗑️';

                      if (entry.kind === 'purchase') {
                        const p = entry.item;
                        title = p.title || 'Без названия';
                        const cat = categoryMap.get(p.categoryId);
                        const cur = currencyMap.get(p.currencyCode);
                        cover = getItemPhotos(p)[0];
                        emoji = cat?.emoji || '🛍️';
                        const parts = [
                          p.status === 'planned' ? 'Планируемые' : 'Фактические',
                          p.price !== null && p.price > 0 && cur
                            ? formatMoney(p.price, cur.symbol)
                            : null,
                          formatDeletedAt(entry.deletedAt),
                        ].filter(Boolean);
                        subtitle = parts.join(' · ');
                      } else if (entry.kind === 'todo') {
                        const t = entry.item;
                        title = t.text;
                        emoji = '✅';
                        const listName =
                          entry.todoListName ||
                          todoLists.find((l) => l.id === (t.listId || 'short'))?.name ||
                          'Список дел';
                        const cur = currencyMap.get(t.currencyCode || 'RUB');
                        const pricePart =
                          t.price !== null && t.price !== undefined && t.price > 0 && cur
                            ? formatMoney(t.price, cur.symbol)
                            : null;
                        subtitle = [
                          listName,
                          t.section?.trim(),
                          t.deadline ? `до ${t.deadline}` : null,
                          getRecurrenceShortLabel(t.recurrence),
                          pricePart,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'note') {
                        const n = entry.item;
                        title = n.title.trim() || 'Заметка';
                        emoji = '📝';
                        subtitle = [
                          n.content.trim().replace(/\s+/g, ' ').slice(0, 60) || null,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'pressure') {
                        const bp = entry.item;
                        title = `${bp.systolic}/${bp.diastolic}${bp.pulse ? ` · пульс ${bp.pulse}` : ''}`;
                        emoji = '💓';
                        subtitle = [
                          formatBpDateTime(bp.measuredAt, 'ru', true),
                          bp.note?.trim() || null,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'water') {
                        const w = entry.item;
                        title = formatWaterMl(w.amountMl);
                        emoji = '💧';
                        subtitle = [
                          formatBpDateTime(w.measuredAt, 'ru', true),
                          w.note?.trim() || null,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'kicks') {
                        const k = entry.item;
                        const label = getKickIntensityLabel(k.intensity);
                        title = label || 'Эпизод шевелений';
                        emoji = '👣';
                        subtitle = [
                          formatBpDateTime(k.measuredAt, 'ru', true),
                          k.note?.trim() || null,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'wish') {
                        const w = entry.item;
                        title = w.text.trim() || 'Пожелание';
                        emoji = '💡';
                        subtitle = ['Пожелания', formatDeletedAt(entry.deletedAt)]
                          .filter(Boolean)
                          .join(' · ');
                      } else if (entry.kind === 'calendar') {
                        const ev = entry.item;
                        title = ev.title.trim() || 'Событие';
                        emoji = '📅';
                        subtitle = [
                          ev.date,
                          !ev.allDay && ev.time ? ev.time : null,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      } else {
                        title = entry.item.title;
                        emoji = '👶';
                        const listName =
                          entry.hospitalListName ||
                          hospitalLists.find((l) => l.id === (entry.item.country ?? 'russia'))
                            ?.name ||
                          'В роддом';
                        subtitle = [
                          listName,
                          entry.item.category,
                          formatDeletedAt(entry.deletedAt),
                        ]
                          .filter(Boolean)
                          .join(' · ');
                      }

                      return (
                        <div
                          key={entry.id}
                          className="flex items-center gap-2.5 p-2.5 bg-[#FEFDF9]"
                        >
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#FADCFE]/45 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0">
                            {cover ? (
                              <img
                                src={cover}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-base leading-none">{emoji}</span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-[#232642] truncate">
                              {title}
                            </div>
                            <div className="text-[11px] text-[#5D6182] truncate">
                              {subtitle}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void onRestoreTrash(entry.id)}
                              aria-label={`Восстановить ${title}`}
                              title="Восстановить"
                              className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-xl text-[#838BCC] hover:bg-[#FADCFE]/45"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDeleteAction({
                                  title: `«${title}»`,
                                  subtitle: 'Объект будет удалён из корзины навсегда.',
                                  onConfirm: () => onDeleteTrashForever(entry.id),
                                })
                              }
                              aria-label={`Удалить навсегда ${title}`}
                              title="Удалить навсегда"
                              className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {activeSection === 'app' && renderAppSection()}
        </div>
      </div>

      {/* Selective Backup Export Modal */}
      {isBackupExportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsBackupExportOpen(false)}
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
                Скачать резервную копию
              </h3>
              <button
                type="button"
                onClick={() => setIsBackupExportOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#5D6182]">
                  Выберите разделы для сохранения:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = Object.values(backupSelection).every(Boolean);
                    setBackupSelection({
                      purchases: !allSelected,
                      todos: !allSelected,
                      hospital: !allSelected,
                      notes: !allSelected,
                      pressure: !allSelected,
                      water: !allSelected,
                      kicks: !allSelected,
                      wishes: !allSelected,
                      calendar: !allSelected,
                      trash: !allSelected,
                    });
                  }}
                  className="text-xs font-semibold text-[#838BCC] hover:underline"
                >
                  {Object.values(backupSelection).every(Boolean)
                    ? 'Снять всё'
                    : 'Выбрать всё'}
                </button>
              </div>

              <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                {(
                  [
                    {
                      key: 'purchases' as const,
                      label: 'Покупки (Планируемые и Фактические)',
                      count: items.length,
                    },
                    {
                      key: 'todos' as const,
                      label: 'Список дел и дедлайны',
                      count: todos.length,
                    },
                    {
                      key: 'calendar' as const,
                      label: 'Календарь',
                      count: calendarEvents.length,
                    },
                    {
                      key: 'hospital' as const,
                      label: 'В роддом',
                      count: hospitalItems.length,
                    },
                    {
                      key: 'notes' as const,
                      label: 'Заметки',
                      count: notes.length,
                    },
                    {
                      key: 'pressure' as const,
                      label: 'Давление',
                      count: pressureEntries.length,
                    },
                    {
                      key: 'water' as const,
                      label: 'Вода',
                      count: waterEntries.length,
                    },
                    {
                      key: 'kicks' as const,
                      label: 'Толчки',
                      count: kickEntries.length,
                    },
                    {
                      key: 'wishes' as const,
                      label: 'Пожелания',
                      count: wishes.length,
                    },
                    {
                      key: 'trash' as const,
                      label: 'Корзина',
                      count: trash.length,
                    },
                  ] as const
                ).map((row) => {
                  const checked = backupSelection[row.key];
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() =>
                        setBackupSelection((prev) => ({
                          ...prev,
                          [row.key]: !prev[row.key],
                        }))
                      }
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        checked ? 'bg-[#FADCFE]/25' : 'bg-[#FEFDF9]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border-[#B8AEE3]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <span className="flex-1 text-sm font-medium text-[#232642] truncate">
                        {row.label}
                      </span>
                      <span className="text-xs text-[#5D6182] tabular-nums shrink-0">
                        {row.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsBackupExportOpen(false)}
                className="min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={!Object.values(backupSelection).some(Boolean)}
                onClick={handleConfirmExportBackup}
                className="min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <Download className="w-4 h-4" />
                <span>Скачать</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Confirmation Modal ("Заменить текущие данные?") */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setPendingImport(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Заменить текущие данные?
              </h3>
              <p className="text-xs text-[#5D6182] leading-relaxed tabular-nums">
                В файле:{' '}
                {[
                  Array.isArray(pendingImport.items)
                    ? `покупок — ${pendingImport.items.length}`
                    : null,
                  Array.isArray(pendingImport.todos)
                    ? `дел — ${pendingImport.todos.length}`
                    : null,
                  Array.isArray(pendingImport.hospitalItems)
                    ? `в роддом — ${pendingImport.hospitalItems.length}`
                    : null,
                  Array.isArray(pendingImport.notes)
                    ? `заметок — ${pendingImport.notes.length}`
                    : null,
                  Array.isArray(pendingImport.pressure)
                    ? `давление — ${pendingImport.pressure.length}`
                    : null,
                  Array.isArray(pendingImport.water)
                    ? `вода — ${pendingImport.water.length}`
                    : null,
                  Array.isArray(pendingImport.kicks)
                    ? `толчки — ${pendingImport.kicks.length}`
                    : null,
                  Array.isArray(pendingImport.wishes)
                    ? `пожелания — ${pendingImport.wishes.length}`
                    : null,
                  Array.isArray(pendingImport.calendar)
                    ? `календарь — ${pendingImport.calendar.length}`
                    : null,
                  Array.isArray(pendingImport.trash)
                    ? `корзина — ${pendingImport.trash.length}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'настройки'}
              </p>
              {(!Array.isArray(pendingImport.items) ||
                !Array.isArray(pendingImport.todos) ||
                !Array.isArray(pendingImport.hospitalItems) ||
                !Array.isArray(pendingImport.notes) ||
                !Array.isArray(pendingImport.pressure) ||
                !Array.isArray(pendingImport.water) ||
                !Array.isArray(pendingImport.kicks) ||
                !Array.isArray(pendingImport.wishes) ||
                !Array.isArray(pendingImport.calendar)) && (
                <p className="text-[11px] text-[#5D6182] leading-snug">
                  Невыбранные разделы останутся без изменений.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void confirmImportAction('replace')}
                className="w-full min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Заменить текущие данные
              </button>
              <button
                type="button"
                onClick={() => void confirmImportAction('merge')}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
              >
                Добавить к существующим
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="w-full min-h-[44px] px-4 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share / Export Lists Modal (PDF & Excel) */}
      {isShareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsShareOpen(false)}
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
                Поделиться списком
              </h3>
              <button
                type="button"
                onClick={() => setIsShareOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="text-xs font-semibold text-[#5D6182]">
                Выберите, что включить в файл:
              </div>

              <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/30 overflow-hidden bg-white">
                {(
                  [
                    {
                      scope: 'planned' as ExportScope,
                      label: 'Планируемые покупки',
                      count: items.filter((i) => i.status === 'planned').length,
                    },
                    {
                      scope: 'actual' as ExportScope,
                      label: 'Фактические покупки',
                      count: items.filter(
                        (i) => i.status === 'actual' && (includeArchivedExport || !i.archived)
                      ).length,
                    },
                    ...hospitalLists.map((l) => ({
                      scope: `hospital:${l.id}` as ExportScope,
                      label: l.name,
                      count: hospitalItems.filter((h) => (h.country ?? 'russia') === l.id).length,
                    })),
                    {
                      scope: 'todos' as ExportScope,
                      label: 'Список дел',
                      count: todos.length,
                    },
                    {
                      scope: 'notes' as ExportScope,
                      label: 'Заметки',
                      count: notes.length,
                    },
                    {
                      scope: 'pressure' as ExportScope,
                      label: 'Дневник давления',
                      count: pressureEntries.length,
                    },
                  ] as const
                ).map((row) => {
                  const checked = selectedExportScopes.includes(row.scope);
                  return (
                    <button
                      key={row.scope}
                      type="button"
                      onClick={() => toggleExportScope(row.scope)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        checked ? 'bg-[#FADCFE]/25' : 'bg-[#FEFDF9]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border-[#B8AEE3]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <span className="flex-1 text-sm font-medium text-[#232642] truncate">
                        {row.label}
                      </span>
                      <span className="text-xs text-[#5D6182] tabular-nums shrink-0">
                        {row.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {archivedCount > 0 && selectedExportScopes.includes('actual') && (
                <button
                  type="button"
                  onClick={() => setIncludeArchivedExport((prev) => !prev)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#FADCFE]/25 border border-[#B8AEE3]/40 text-left"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      includeArchivedExport
                        ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border-[#B8AEE3]'
                    }`}
                  >
                    {includeArchivedExport && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </span>
                  <span className="text-xs font-medium text-[#232642]">
                    Включая архивные покупки ({archivedCount})
                  </span>
                </button>
              )}

              {exportStatus && (
                <p className="text-xs font-medium text-[#838BCC] px-1">{exportStatus}</p>
              )}
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={selectedExportScopes.length === 0 || isExporting}
                onClick={() => void handleShareFormat('xlsx')}
                className="min-h-[46px] px-3 rounded-xl border border-[#838BCC] bg-[#FADCFE]/45 hover:bg-[#FADCFE]/75 text-[#232642] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#838BCC]" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={selectedExportScopes.length === 0 || isExporting}
                onClick={() => void handleShareFormat('pdf')}
                className="min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <FileText className="w-4 h-4" />
                <span>PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generic Delete Confirmation Modal inside Settings */}
      {pendingDeleteAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/50 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                {pendingDeleteAction.title}
              </p>
              {pendingDeleteAction.subtitle && (
                <p className="text-xs text-[#5D6182] leading-relaxed">
                  {pendingDeleteAction.subtitle}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteAction(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = pendingDeleteAction.onConfirm;
                  setPendingDeleteAction(null);
                  await action();
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Release Notes Modal ("О релизах") */}
      {isReleasesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsReleasesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#838BCC]" />
                <h3 className="font-display text-base font-semibold text-[#232642]">
                  О релизах
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReleasesOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-3">
              {RELEASE_NOTES.map((rel, idx) => (
                <div
                  key={rel.version}
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    idx === 0
                      ? 'bg-[#FADCFE]/25 border-[#838BCC]/45'
                      : 'bg-white border-[#B8AEE3]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-[#232642] tabular-nums">
                      Версия {rel.version}
                    </span>
                    {idx === 0 && (
                      <span className="text-[11px] font-semibold text-[#838BCC]">
                        Текущая
                      </span>
                    )}
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#232642] leading-relaxed">
                    {rel.changes.map((chg) => (
                      <li key={chg} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#838BCC] shrink-0"
                        />
                        <span>{chg}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
