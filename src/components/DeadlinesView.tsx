import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Eye,
  EyeOff,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  Currency,
  TodoItem,
  TodoListConfig,
  TodoListId,
} from '../types';
import { useBackLayer } from '../utils/backNavigation';
import { getLocalTodayIso, getRecurrenceShortLabel } from '../utils/todoRecurrence';
import { TodoEditorModal } from './TodoEditorModal';
import { TodoRow } from './TodoRow';

interface DeadlinesViewProps {
  todos: TodoItem[];
  todoLists: TodoListConfig[];
  todoSections: Record<string, string[]>;
  strikethroughDone: boolean;
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  onBack?: () => void;
  onToggleTodo: (id: string) => Promise<void>;
  onToggleArchiveTodo: (todo: TodoItem) => Promise<void>;
  onSaveTodo: (
    todo: Omit<TodoItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<void>;
  onDeleteTodo: (id: string) => Promise<void>;
  onAddSection: (listId: TodoListId, name: string) => Promise<void>;
}

export const DeadlinesView: React.FC<DeadlinesViewProps> = ({
  todos,
  todoLists,
  todoSections,
  strikethroughDone,
  currencies,
  secondaryCurrencyForRub,
  onBack,
  onToggleTodo,
  onToggleArchiveTodo,
  onSaveTodo,
  onDeleteTodo,
  onAddSection,
}) => {
  const [search, setSearch] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [pendingDeleteTodo, setPendingDeleteTodo] = useState<TodoItem | null>(null);

  useBackLayer(Boolean(pendingDeleteTodo), () => setPendingDeleteTodo(null));

  const listNameMap = useMemo(
    () => new Map(todoLists.map((l) => [l.id, l.name])),
    [todoLists]
  );

  const fallbackListId = todoLists[0]?.id || 'short';
  const todayIso = getLocalTodayIso();

  const deadlineTodos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos
      .filter((t) => !t.archived && Boolean(t.deadline?.trim()))
      .filter((t) => (showCompleted ? true : !t.done))
      .filter((t) => {
        if (!q) return true;
        const listId = t.listId || fallbackListId;
        const listName = listNameMap.get(listId) || '';
        const sec = t.section?.trim() || 'Общее';
        const rec = getRecurrenceShortLabel(t.recurrence) || '';
        const hay = `${t.text} ${listName} ${sec} ${t.comment || ''} ${t.deadline || ''} ${rec}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const da = a.deadline!.trim();
        const db = b.deadline!.trim();
        if (da !== db) return da.localeCompare(db);
        if (a.done !== b.done) return a.done ? 1 : -1;
        return b.createdAt - a.createdAt;
      });
  }, [todos, showCompleted, search, fallbackListId, listNameMap]);

  const { overdueCount, todayCount, activeDeadlineTotal } = useMemo(() => {
    let overdue = 0;
    let today = 0;
    let activeTotal = 0;
    for (const t of todos) {
      if (t.archived || t.done || !t.deadline?.trim()) continue;
      activeTotal += 1;
      const d = t.deadline.trim();
      if (d < todayIso) overdue += 1;
      else if (d === todayIso) today += 1;
    }
    return { overdueCount: overdue, todayCount: today, activeDeadlineTotal: activeTotal };
  }, [todos, todayIso]);

  const openNewDeadlineTodo = () => {
    setEditingTodo(null);
    setIsEditorOpen(true);
  };

  return (
    <div className="space-y-3">
      {/* Header row: Back button + Search + Show Completed + Add */}
      <div className="flex items-center gap-1.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl shrink-0"
            aria-label="Назад"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по дедлайнам"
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
          onClick={() => setShowCompleted((prev) => !prev)}
          aria-label={showCompleted ? 'Скрыть выполненные' : 'Показать выполненные'}
          title={showCompleted ? 'Скрыть выполненные' : 'Показать выполненные'}
          className={`min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
            showCompleted
              ? 'bg-[#838BCC] text-[#FEFDF9]'
              : 'bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#232642] hover:bg-[#FADCFE]/35'
          }`}
        >
          {showCompleted ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={openNewDeadlineTodo}
          aria-label="Добавить задачу с дедлайном"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Summary Bar */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-xs text-[#5D6182] tabular-nums">
        <span>Активных с дедлайном: {activeDeadlineTotal}</span>
        {overdueCount > 0 && (
          <span className="font-semibold text-rose-600">· просрочено: {overdueCount}</span>
        )}
        {todayCount > 0 && (
          <span className="font-semibold text-amber-600">· сегодня: {todayCount}</span>
        )}
      </div>

      {/* Sorted List */}
      {deadlineTodos.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] px-6 py-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FADCFE]/60 flex items-center justify-center text-[#838BCC]">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              {search.trim()
                ? 'Ничего не найдено'
                : 'Нет задач с дедлайнами'}
            </p>
            <p className="text-xs text-[#5D6182]">
              {search.trim()
                ? 'Попробуйте изменить поисковый запрос'
                : 'Задачи со сроком из всех списков и разделов появятся здесь по мере приближения'}
            </p>
          </div>
          {!search.trim() && (
            <button
              type="button"
              onClick={openNewDeadlineTodo}
              className="min-h-[42px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить задачу</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] overflow-hidden">
          {deadlineTodos.map((todo) => {
            const listId = todo.listId || fallbackListId;
            const listName = listNameMap.get(listId) || 'Список дел';
            const sectionName = todo.section?.trim() || 'Общее';
            return (
              <TodoRow
                key={todo.id}
                todo={todo}
                strikethroughDone={strikethroughDone}
                currencies={currencies}
                secondaryCurrencyForRub={secondaryCurrencyForRub}
                contextLabel={`${listName} · ${sectionName}`}
                onToggle={(id) => void onToggleTodo(id)}
                onEdit={(it) => {
                  setEditingTodo(it);
                  setIsEditorOpen(true);
                }}
                onToggleArchive={(it) => void onToggleArchiveTodo(it)}
                onRequestDelete={setPendingDeleteTodo}
              />
            );
          })}
        </div>
      )}

      {/* Shared Todo Editor Modal */}
      <TodoEditorModal
        isOpen={isEditorOpen}
        editingTodo={editingTodo}
        defaultListId={fallbackListId}
        defaultDeadline={editingTodo ? undefined : todayIso}
        todoLists={todoLists}
        todoSections={todoSections}
        allTodos={todos}
        currencies={currencies}
        secondaryCurrencyForRub={secondaryCurrencyForRub}
        onAddSection={onAddSection}
        onSave={onSaveTodo}
        onRequestDelete={setPendingDeleteTodo}
        onClose={() => setIsEditorOpen(false)}
      />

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
