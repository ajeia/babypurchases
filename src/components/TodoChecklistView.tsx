import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderPlus,
  ListPlus,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  Currency,
  TodoItem,
  TodoListConfig,
  TodoListId,
} from '../types';
import { convertFromRub, convertToRub, formatMoney } from '../utils/currency';
import { useBackLayer } from '../utils/backNavigation';
import { getRecurrenceShortLabel } from '../utils/todoRecurrence';
import { TodoEditorModal } from './TodoEditorModal';
import { TodoRow } from './TodoRow';

interface TodoChecklistViewProps {
  todos: TodoItem[];
  todoLists: TodoListConfig[];
  todoSections: Record<string, string[]>;
  collapsedSections: Record<string, boolean>;
  showCompleted: boolean;
  showArchived: boolean;
  strikethroughDone: boolean;
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  onChangeCollapsedSections: (next: Record<string, boolean>) => Promise<void>;
  onToggleShowCompleted: () => Promise<void>;
  onToggleShowArchived: () => Promise<void>;
  onToggleStrikethroughDone: () => Promise<void>;
  onUpdateLists: (nextLists: TodoListConfig[]) => Promise<void>;
  onDeleteList: (listId: string) => Promise<void>;
  onBack?: () => void;
  onToggleTodo: (id: string) => Promise<void>;
  onToggleArchiveTodo: (todo: TodoItem) => Promise<void>;
  onSaveTodo: (
    todo: Omit<TodoItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<void>;
  onDeleteTodo: (id: string) => Promise<void>;
  onAddList: (name: string) => Promise<TodoListConfig | null>;
  onAddSection: (listId: TodoListId, name: string) => Promise<void>;
  onRenameSection: (listId: TodoListId, oldName: string, newName: string) => Promise<void>;
  onDeleteSection: (listId: TodoListId, sectionName: string) => Promise<void>;
}

export const TodoChecklistView: React.FC<TodoChecklistViewProps> = ({
  todos,
  todoLists,
  todoSections,
  collapsedSections,
  showCompleted,
  showArchived,
  strikethroughDone,
  currencies,
  secondaryCurrencyForRub,
  onChangeCollapsedSections,
  onToggleShowCompleted,
  onToggleShowArchived,
  onToggleStrikethroughDone,
  onUpdateLists,
  onDeleteList,
  onBack,
  onToggleTodo,
  onToggleArchiveTodo,
  onSaveTodo,
  onDeleteTodo,
  onAddList,
  onAddSection,
  onRenameSection,
  onDeleteSection,
}) => {
  const visibleLists = useMemo(() => {
    const visible = todoLists.filter((l) => !l.hidden);
    return visible.length > 0 ? visible : todoLists;
  }, [todoLists]);

  const [activeListId, setActiveListId] = useState<TodoListId>(visibleLists[0]?.id || 'short');
  const [search, setSearch] = useState('');

  // Unified + menu state
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isAddListModalOpen, setIsAddListModalOpen] = useState(false);

  // Todo settings gear modal + list/section delete confirmations
  const [isListSettingsOpen, setIsListSettingsOpen] = useState(false);
  const [pendingDeleteList, setPendingDeleteList] = useState<TodoListConfig | null>(null);
  const [pendingDeleteSection, setPendingDeleteSection] = useState<string | null>(null);

  // Section create / rename state
  const [newSectionName, setNewSectionName] = useState('');
  const [isAddSectionModalOpen, setIsAddSectionModalOpen] = useState(false);
  const [renamingSection, setRenamingSection] = useState<{
    oldName: string;
    value: string;
  } | null>(null);

  // Edit / Add todo modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [editorDefaultSection, setEditorDefaultSection] = useState<string | undefined>(undefined);

  // Delete item confirmation modal
  const [pendingDeleteTodo, setPendingDeleteTodo] = useState<TodoItem | null>(null);

  useEffect(() => {
    if (!visibleLists.some((l) => l.id === activeListId) && visibleLists[0]) {
      setActiveListId(visibleLists[0].id);
    }
  }, [visibleLists, activeListId]);

  useBackLayer(isAddMenuOpen, () => setIsAddMenuOpen(false));
  useBackLayer(isAddListModalOpen, () => setIsAddListModalOpen(false));
  useBackLayer(isAddSectionModalOpen, () => setIsAddSectionModalOpen(false));
  useBackLayer(Boolean(renamingSection), () => setRenamingSection(null));
  useBackLayer(isListSettingsOpen, () => setIsListSettingsOpen(false));
  useBackLayer(Boolean(pendingDeleteTodo), () => setPendingDeleteTodo(null));
  useBackLayer(Boolean(pendingDeleteList), () => setPendingDeleteList(null));
  useBackLayer(Boolean(pendingDeleteSection), () => setPendingDeleteSection(null));

  const fallbackListId = todoLists[0]?.id || 'short';
  const normalizedTodos = useMemo(
    () =>
      todos.map((t) => ({
        ...t,
        listId: t.listId || (todoLists.some((l) => l.id === 'short') ? 'short' : fallbackListId),
        section: t.section?.trim() || 'Общее',
      })),
    [todos, todoLists, fallbackListId]
  );

  const listTodos = useMemo(
    () => normalizedTodos.filter((t) => t.listId === activeListId),
    [normalizedTodos, activeListId]
  );

  const activeListVisibleTodos = useMemo(
    () => listTodos.filter((t) => showArchived || !t.archived),
    [listTodos, showArchived]
  );

  const sectionsForActiveList = useMemo(() => {
    const base = [...(todoSections[activeListId] || [])];
    const seen = new Set(base);
    for (const t of listTodos) {
      if (!showArchived && t.archived) continue;
      if (t.section && !seen.has(t.section)) {
        seen.add(t.section);
        base.push(t.section);
      }
    }
    return base;
  }, [todoSections, activeListId, listTodos, showArchived]);

  const archivedCountInList = useMemo(
    () => listTodos.filter((t) => Boolean(t.archived)).length,
    [listTodos]
  );

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = activeListVisibleTodos
      .filter((t) => {
        if (!showCompleted && t.done) return false;
        if (q) {
          const rec = getRecurrenceShortLabel(t.recurrence) || '';
          const hay = `${t.text} ${t.section} ${t.comment || ''} ${t.deadline || ''} ${t.completedAt || ''} ${rec}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.archived) !== Boolean(b.archived)) return a.archived ? 1 : -1;
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (a.deadline && b.deadline && a.deadline !== b.deadline) {
          return a.deadline.localeCompare(b.deadline);
        }
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        return b.createdAt - a.createdAt;
      });

    const groups = new Map<string, TodoItem[]>();
    for (const sec of sectionsForActiveList) {
      groups.set(sec, []);
    }
    for (const t of filtered) {
      const list = groups.get(t.section) ?? [];
      list.push(t);
      groups.set(t.section, list);
    }

    return Array.from(groups.entries()).filter(([sec, list]) => {
      if (list.length > 0) return true;
      const totalInSec = activeListVisibleTodos.filter((t) => t.section === sec).length;
      return totalInSec === 0 && !q;
    });
  }, [activeListVisibleTodos, sectionsForActiveList, showCompleted, search]);

  const visibleCount = groupedSections.reduce((acc, [, list]) => acc + list.length, 0);
  const visibleDoneCount = groupedSections.reduce(
    (acc, [, list]) => acc + list.filter((t) => t.done).length,
    0
  );

  const { visiblePlannedRub, visibleActualRub } = useMemo(() => {
    let planned = 0;
    let actual = 0;
    for (const [, list] of groupedSections) {
      for (const t of list) {
        const pRub = convertToRub(t.price ?? null, t.currencyCode || 'RUB', currencies);
        if (pRub && pRub > 0) planned += pRub;
        const aRub = convertToRub(
          t.actualPrice ?? null,
          t.actualCurrencyCode || t.currencyCode || 'RUB',
          currencies
        );
        if (aRub && aRub > 0) actual += aRub;
      }
    }
    return { visiblePlannedRub: planned, visibleActualRub: actual };
  }, [groupedSections, currencies]);

  const secondaryCurrency = useMemo(() => {
    return (
      currencies.find((c) => c.code === secondaryCurrencyForRub) ??
      currencies.find((c) => c.code === 'THB') ??
      currencies.find((c) => c.code !== 'RUB')
    );
  }, [currencies, secondaryCurrencyForRub]);

  const primarySummaryRub = visibleActualRub > 0 ? visibleActualRub : visiblePlannedRub;
  const visibleTotalSecondary = useMemo(() => {
    if (!secondaryCurrency || primarySummaryRub <= 0) return null;
    return convertFromRub(primarySummaryRub, secondaryCurrency.code, currencies);
  }, [primarySummaryRub, secondaryCurrency, currencies]);

  const handleSelectList = (nextId: TodoListId) => {
    if (nextId === activeListId) return;
    setActiveListId(nextId);
    setSearch('');
  };

  const toggleSectionCollapse = (sectionName: string) => {
    const key = `${activeListId}::${sectionName}`;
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
    groupedSections.every(([sec]) => Boolean(collapsedSections[`${activeListId}::${sec}`]));

  const handleToggleCollapseAll = () => {
    const target = !allCollapsed;
    const next = { ...collapsedSections };
    for (const [sec] of groupedSections) {
      const key = `${activeListId}::${sec}`;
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
    await onAddSection(activeListId, trimmed);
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
      setActiveListId(created.id);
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

    await onRenameSection(activeListId, oldName, nextName);
    const oldKey = `${activeListId}::${oldName}`;
    const newKey = `${activeListId}::${nextName}`;
    if (oldKey in collapsedSections) {
      const next = { ...collapsedSections, [newKey]: collapsedSections[oldKey] };
      delete next[oldKey];
      void onChangeCollapsedSections(next);
    }
  };

  const openEditor = (todo: TodoItem | null, presetSection?: string) => {
    setEditingTodo(todo);
    setEditorDefaultSection(presetSection);
    setIsEditorOpen(true);
  };

  const activeListName = todoLists.find((l) => l.id === activeListId)?.name || 'Список дел';

  return (
    <div className="space-y-3">
      {/* Top Sub-view Header */}
      <div className="relative flex items-center justify-between gap-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#C7F3F6]/45 rounded-xl shrink-0"
            aria-label="Назад"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        ) : (
          <div className="min-w-[1px]" />
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsListSettingsOpen(true)}
            aria-label="Настройки списка дел"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#232642] hover:bg-[#C7F3F6]/40 flex items-center justify-center active:scale-95 transition-transform"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsAddMenuOpen((prev) => !prev)}
              aria-label="Добавить список, раздел или задачу"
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
                <div className="absolute right-0 mt-1.5 w-44 z-50 rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-xl py-1.5 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      setNewListName('');
                      setIsAddListModalOpen(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#C7F3F6]/45"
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
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#C7F3F6]/45"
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
                    className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#232642] hover:bg-[#C7F3F6]/55"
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

      {/* Lists Switcher (Distinct Aqua #C7F3F6 palette) */}
      <div
        className={
          visibleLists.length <= 2
            ? 'grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#C7F3F6]/65'
            : 'flex items-center gap-1 p-1 rounded-2xl bg-[#C7F3F6]/65 overflow-x-auto no-scrollbar'
        }
      >
        {visibleLists.map((list) => (
          <button
            key={list.id}
            type="button"
            onClick={() => handleSelectList(list.id)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              visibleLists.length <= 2 ? 'truncate' : 'shrink-0'
            } ${
              activeListId === list.id
                ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                : 'text-[#5D6182] hover:text-[#232642]'
            }`}
          >
            {list.name}
          </button>
        ))}
      </div>

      {/* Search + Completed/Archived Toggles */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по делам"
            className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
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
          onClick={() => void onToggleShowCompleted()}
          aria-label={showCompleted ? 'Скрыть выполненные' : 'Показать выполненные'}
          title={showCompleted ? 'Скрыть выполненные' : 'Показать выполненные'}
          className={`min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
            showCompleted
              ? 'bg-[#838BCC] text-[#FEFDF9]'
              : 'bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#232642] hover:bg-[#C7F3F6]/40'
          }`}
        >
          {showCompleted ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => void onToggleShowArchived()}
          aria-label={showArchived ? 'Скрыть архив' : 'Показать архив'}
          title={
            showArchived
              ? 'Скрыть архив'
              : `Показать архив${archivedCountInList > 0 ? ` (${archivedCountInList})` : ''}`
          }
          className={`relative min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
            showArchived
              ? 'bg-[#838BCC] text-[#FEFDF9]'
              : 'bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#232642] hover:bg-[#C7F3F6]/40'
          }`}
        >
          <Archive className="w-4 h-4" />
        </button>
      </div>

      {/* Summary Line + Collapse All */}
      <div className="flex items-center justify-between gap-2 px-1 text-xs text-[#5D6182] min-w-0">
        <span className="tabular-nums truncate">
          Выполнено {visibleDoneCount} из {visibleCount}
          {visibleActualRub > 0 && ` · факт: ${formatMoney(visibleActualRub, '₽')}`}
          {visiblePlannedRub > 0 &&
            (visibleActualRub > 0
              ? ` (план: ${formatMoney(visiblePlannedRub, '₽')})`
              : ` · ${formatMoney(visiblePlannedRub, '₽')}`)}
          {visibleTotalSecondary !== null &&
            secondaryCurrency &&
            visibleTotalSecondary > 0 &&
            ` · ≈ ${formatMoney(visibleTotalSecondary, secondaryCurrency.symbol)}`}
        </span>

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

      {/* Grouped Sections */}
      {groupedSections.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] px-6 py-10 text-center space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              {activeListVisibleTodos.length === 0
                ? `«${activeListName}» пока пуст`
                : !showCompleted && activeListVisibleTodos.every((t) => t.done)
                  ? 'Все задачи выполнены'
                  : 'Ничего не найдено'}
            </p>
            <p className="text-xs text-[#5D6182]">
              {activeListVisibleTodos.length === 0
                ? 'Создайте раздел или добавьте первую задачу'
                : !showCompleted && activeListVisibleTodos.every((t) => t.done)
                  ? 'Включите показ выполненных кнопкой с глазом выше'
                  : 'Измените поиск или фильтры отображения'}
            </p>
          </div>
          {activeListVisibleTodos.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setNewSectionName('');
                  setIsAddSectionModalOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-white border border-[#B8AEE3]/60 text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5"
              >
                <FolderPlus className="w-4 h-4 text-[#838BCC]" />
                <span>Новый раздел</span>
              </button>
              <button
                type="button"
                onClick={() => openEditor(null)}
                className="min-h-[42px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Добавить задачу</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedSections.map(([sectionName, list]) => {
            const secDone = list.filter((t) => t.done).length;
            const isCollapsed = Boolean(collapsedSections[`${activeListId}::${sectionName}`]);
            return (
              <section
                key={sectionName}
                className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSectionCollapse(sectionName)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSectionCollapse(sectionName);
                    }
                  }}
                  className={`px-3 py-1.5 bg-[#C7F3F6]/65 flex items-center justify-between gap-2 cursor-pointer select-none ${
                    !isCollapsed ? 'border-b border-[#B8AEE3]/45' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#838BCC] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#838BCC] shrink-0" />
                    )}
                    <h3 className="font-display text-xs font-semibold text-[#232642] leading-snug truncate">
                      {sectionName}
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <span className="text-[11px] font-semibold text-[#5D6182] tabular-nums mr-1">
                      {secDone}/{list.length}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditor(null, sectionName);
                      }}
                      aria-label={`Добавить задачу в раздел ${sectionName}`}
                      title="Добавить в раздел"
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#838BCC] hover:bg-white/60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingSection({ oldName: sectionName, value: sectionName });
                      }}
                      aria-label={`Переименовать раздел ${sectionName}`}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#232642] hover:bg-white/60"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDeleteSection(sectionName);
                      }}
                      aria-label={`Удалить раздел ${sectionName}`}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-white/60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div>
                    {list.length === 0 ? (
                      <div className="px-3.5 py-3 flex items-center justify-between gap-2 text-xs text-[#5D6182]">
                        <span>В разделе пока нет задач</span>
                        <button
                          type="button"
                          onClick={() => openEditor(null, sectionName)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#C7F3F6]/70 hover:bg-[#C7F3F6] text-[#232642] font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#838BCC]" />
                          <span>Добавить</span>
                        </button>
                      </div>
                    ) : (
                      list.map((todo) => (
                        <TodoRow
                          key={todo.id}
                          todo={todo}
                          strikethroughDone={strikethroughDone}
                          currencies={currencies}
                          secondaryCurrencyForRub={secondaryCurrencyForRub}
                          onToggle={(id) => void onToggleTodo(id)}
                          onEdit={(it) => openEditor(it)}
                          onToggleArchive={(it) => void onToggleArchiveTodo(it)}
                          onRequestDelete={setPendingDeleteTodo}
                        />
                      ))
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Add List Modal */}
      {isAddListModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setIsAddListModalOpen(false)}
        >
          <form
            onSubmit={handleCreateList}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Новый список дел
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
              placeholder="Название списка"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsAddListModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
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
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-4 space-y-3"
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
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsAddSectionModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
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
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-4 space-y-3"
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
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRenamingSection(null)}
                className="min-h-[42px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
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

      {/* Reusable Todo Editor Modal */}
      <TodoEditorModal
        isOpen={isEditorOpen}
        editingTodo={editingTodo}
        defaultListId={activeListId}
        defaultSection={editorDefaultSection}
        todoLists={todoLists}
        todoSections={todoSections}
        allTodos={normalizedTodos}
        currencies={currencies}
        secondaryCurrencyForRub={secondaryCurrencyForRub}
        onAddSection={onAddSection}
        onSave={onSaveTodo}
        onRequestDelete={setPendingDeleteTodo}
        onClose={() => setIsEditorOpen(false)}
      />

      {/* Todo Settings Modal */}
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

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/40">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Настройки списка дел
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

            <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-3">
              {/* Strikethrough Toggle */}
              <div className="rounded-2xl bg-white border border-[#B8AEE3]/50 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#232642]">
                    Зачёркивать выполненные
                  </div>
                  <div className="text-xs text-[#5D6182] mt-0.5">
                    Отмеченные дела перечёркиваются
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={strikethroughDone}
                  onClick={() => void onToggleStrikethroughDone()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    strikethroughDone ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      strikethroughDone ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Show Completed Toggle */}
              <div className="rounded-2xl bg-white border border-[#B8AEE3]/50 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#232642]">
                    Показывать выполненные
                  </div>
                  <div className="text-xs text-[#5D6182] mt-0.5">
                    Отображать завершённые задачи в списках
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompleted}
                  onClick={() => void onToggleShowCompleted()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    showCompleted ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      showCompleted ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Show Archived Toggle */}
              <div className="rounded-2xl bg-white border border-[#B8AEE3]/50 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#232642]">
                    Показывать архив
                  </div>
                  <div className="text-xs text-[#5D6182] mt-0.5">
                    Отображать задачи, перенесённые в архив
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showArchived}
                  onClick={() => void onToggleShowArchived()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    showArchived ? 'bg-[#838BCC]' : 'bg-[#B8AEE3]/50'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-[#FEFDF9] shadow-sm transition-transform ${
                      showArchived ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Manage Lists */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Списки ({todoLists.length})
                  </span>
                </div>

                <div className="rounded-2xl border border-[#B8AEE3]/50 divide-y divide-[#B8AEE3]/35 overflow-hidden bg-white">
                  {todoLists.map((list, idx) => {
                    const listCount = normalizedTodos.filter((t) => t.listId === list.id).length;
                    const visibleCountTotal = todoLists.filter((l) => !l.hidden).length;
                    const cannotHide = !list.hidden && visibleCountTotal <= 1;
                    const cannotDelete = todoLists.length <= 1;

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
                            {listCount} задач
                            {list.hidden ? ' · Скрыт' : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const copy = [...todoLists];
                              const [moved] = copy.splice(idx, 1);
                              copy.splice(idx - 1, 0, moved);
                              void onUpdateLists(copy);
                            }}
                            aria-label={`Поднять список ${list.name}`}
                            className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#C7F3F6]/50 disabled:opacity-25"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === todoLists.length - 1}
                            onClick={() => {
                              const copy = [...todoLists];
                              const [moved] = copy.splice(idx, 1);
                              copy.splice(idx + 1, 0, moved);
                              void onUpdateLists(copy);
                            }}
                            aria-label={`Опустить список ${list.name}`}
                            className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:bg-[#C7F3F6]/50 disabled:opacity-25"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={cannotHide}
                            onClick={() => {
                              const next = todoLists.map((l) =>
                                l.id === list.id ? { ...l, hidden: !l.hidden } : l
                              );
                              void onUpdateLists(next);
                            }}
                            aria-label={list.hidden ? `Показать ${list.name}` : `Скрыть ${list.name}`}
                            title={list.hidden ? 'Показать список' : 'Скрыть список'}
                            className={`min-h-[38px] min-w-[36px] flex items-center justify-center rounded-lg disabled:opacity-25 ${
                              list.hidden
                                ? 'text-[#5D6182] hover:bg-[#C7F3F6]/45'
                                : 'text-[#838BCC] hover:bg-[#C7F3F6]/45'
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
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить список?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                Вы уверены, что хотите удалить «{pendingDeleteList.name}»?
              </p>
              <p className="text-xs text-[#5D6182] leading-relaxed">
                Все задачи из этого списка будут перемещены в корзину.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteList(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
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
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-5 space-y-4"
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
                  const count = listTodos.filter(
                    (t) => t.section === pendingDeleteSection
                  ).length;
                  return count > 0
                    ? `Задач в разделе: ${count} — они будут перемещены в корзину.`
                    : 'Раздел будет удалён из текущего списка.';
                })()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteSection(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const secName = pendingDeleteSection;
                  setPendingDeleteSection(null);
                  await onDeleteSection(activeListId, secName);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Todo Confirmation Modal */}
      {pendingDeleteTodo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteTodo(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words">
                «{pendingDeleteTodo.text}»
              </p>
              <p className="text-xs text-[#5D6182]">
                Задача будет перемещена в корзину.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteTodo(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeleteTodo.id;
                  setPendingDeleteTodo(null);
                  await onDeleteTodo(id);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
