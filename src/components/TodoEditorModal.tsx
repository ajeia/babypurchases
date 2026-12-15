import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  Currency,
  TodoItem,
  TodoListConfig,
  TodoListId,
  TodoRecurrence,
} from '../types';
import { formatMoney, getSecondaryConversion } from '../utils/currency';
import { useBackLayer } from '../utils/backNavigation';
import {
  addDaysIso,
  getLocalTodayIso,
  RECURRENCE_OPTIONS,
} from '../utils/todoRecurrence';

interface TodoEditorModalProps {
  isOpen: boolean;
  editingTodo: TodoItem | null;
  defaultListId: TodoListId;
  defaultSection?: string;
  defaultDeadline?: string;
  todoLists: TodoListConfig[];
  todoSections: Record<string, string[]>;
  allTodos: TodoItem[];
  currencies: Currency[];
  secondaryCurrencyForRub: string;
  onAddSection: (listId: TodoListId, name: string) => Promise<void>;
  onSave: (
    todo: Omit<TodoItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<void>;
  onRequestDelete?: (todo: TodoItem) => void;
  onClose: () => void;
}

export const TodoEditorModal: React.FC<TodoEditorModalProps> = ({
  isOpen,
  editingTodo,
  defaultListId,
  defaultSection,
  defaultDeadline,
  todoLists,
  todoSections,
  allTodos,
  currencies,
  secondaryCurrencyForRub,
  onAddSection,
  onSave,
  onRequestDelete,
  onClose,
}) => {
  const [formListId, setFormListId] = useState<TodoListId>(defaultListId);
  const [formSection, setFormSection] = useState('');
  const [formCustomSection, setFormCustomSection] = useState('');
  const [formText, setFormText] = useState('');
  const [formDeadline, setFormDeadline] = useState('');
  const [formRecurrence, setFormRecurrence] = useState<TodoRecurrence>('none');
  const [formPrice, setFormPrice] = useState('');
  const [formCurrency, setFormCurrency] = useState('RUB');
  const [formComment, setFormComment] = useState('');
  const [formDone, setFormDone] = useState(false);
  const [formCompletedAt, setFormCompletedAt] = useState('');
  const [formActualPrice, setFormActualPrice] = useState('');
  const [formActualCurrency, setFormActualCurrency] = useState('RUB');
  const [formArchived, setFormArchived] = useState(false);

  useBackLayer(isOpen, onClose);

  const sectionsForFormList = useMemo(() => {
    const base = [...(todoSections[formListId] || [])];
    const seen = new Set(base);
    for (const t of allTodos) {
      const tListId = t.listId || todoLists[0]?.id || 'short';
      const sec = t.section?.trim() || 'Общее';
      if (tListId === formListId && !seen.has(sec)) {
        seen.add(sec);
        base.push(sec);
      }
    }
    return base;
  }, [todoSections, formListId, allTodos, todoLists]);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTodo) {
      const listId = editingTodo.listId || defaultListId;
      setFormListId(listId);
      setFormSection(editingTodo.section?.trim() || 'Общее');
      setFormCustomSection('');
      setFormText(editingTodo.text);
      setFormDeadline(editingTodo.deadline || '');
      setFormRecurrence(editingTodo.recurrence || 'none');
      setFormPrice(
        editingTodo.price !== null &&
          editingTodo.price !== undefined &&
          editingTodo.price > 0
          ? String(editingTodo.price)
          : ''
      );
      const plannedCur = editingTodo.currencyCode || 'RUB';
      setFormCurrency(plannedCur);
      setFormComment(editingTodo.comment || '');
      setFormDone(editingTodo.done);
      setFormCompletedAt(
        editingTodo.completedAt || (editingTodo.done ? getLocalTodayIso() : '')
      );
      setFormActualPrice(
        editingTodo.actualPrice !== null &&
          editingTodo.actualPrice !== undefined &&
          editingTodo.actualPrice > 0
          ? String(editingTodo.actualPrice)
          : ''
      );
      setFormActualCurrency(editingTodo.actualCurrencyCode || plannedCur || 'RUB');
      setFormArchived(Boolean(editingTodo.archived));
    } else {
      setFormListId(defaultListId);
      const initialSecs = [...(todoSections[defaultListId] || [])];
      const fallbackSec = defaultSection || initialSecs[0] || '';
      setFormSection(fallbackSec);
      setFormCustomSection('');
      setFormText('');
      setFormDeadline(defaultDeadline || '');
      setFormRecurrence('none');
      setFormPrice('');
      setFormCurrency('RUB');
      setFormComment('');
      setFormDone(false);
      setFormCompletedAt('');
      setFormActualPrice('');
      setFormActualCurrency('RUB');
      setFormArchived(false);
    }
  }, [isOpen, editingTodo, defaultListId, defaultSection, defaultDeadline, todoSections]);

  const parsedFormPrice = useMemo(() => {
    if (!formPrice.trim()) return null;
    const n = Number(formPrice.replace(',', '.'));
    return Number.isNaN(n) || n <= 0 ? null : n;
  }, [formPrice]);

  const formSecondaryConversion = useMemo(
    () =>
      getSecondaryConversion(parsedFormPrice, formCurrency, currencies, secondaryCurrencyForRub),
    [parsedFormPrice, formCurrency, currencies, secondaryCurrencyForRub]
  );

  const parsedFormActualPrice = useMemo(() => {
    if (!formActualPrice.trim()) return null;
    const n = Number(formActualPrice.replace(',', '.'));
    return Number.isNaN(n) || n <= 0 ? null : n;
  }, [formActualPrice]);

  const formActualSecondaryConversion = useMemo(
    () =>
      getSecondaryConversion(
        parsedFormActualPrice,
        formActualCurrency,
        currencies,
        secondaryCurrencyForRub
      ),
    [parsedFormActualPrice, formActualCurrency, currencies, secondaryCurrencyForRub]
  );

  if (!isOpen) return null;

  const handleToggleFormDone = () => {
    setFormDone((prev) => {
      const next = !prev;
      if (next) {
        if (!formCompletedAt.trim()) {
          setFormCompletedAt(getLocalTodayIso());
        }
        if (!formActualPrice.trim() && parsedFormPrice !== null) {
          setFormActualCurrency(formCurrency);
        }
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedText = formText.trim();
    if (!trimmedText) return;

    const chosenSection =
      formSection === '__new__'
        ? formCustomSection.trim() || 'Общее'
        : formSection.trim() || formCustomSection.trim() || 'Общее';

    const listSections = todoSections[formListId] || [];
    if (!listSections.includes(chosenSection)) {
      await onAddSection(formListId, chosenSection);
    }

    const effectiveCompletedAt = formDone
      ? formCompletedAt.trim() || getLocalTodayIso()
      : undefined;

    await onSave({
      id: editingTodo?.id,
      createdAt: editingTodo?.createdAt,
      order: editingTodo?.order,
      text: trimmedText,
      done: formDone,
      completedAt: effectiveCompletedAt,
      listId: formListId,
      section: chosenSection,
      deadline: formDeadline.trim() || undefined,
      recurrence: formRecurrence !== 'none' ? formRecurrence : undefined,
      price: parsedFormPrice,
      currencyCode: parsedFormPrice !== null ? formCurrency : undefined,
      actualPrice: parsedFormActualPrice,
      actualCurrencyCode:
        parsedFormActualPrice !== null ? formActualCurrency : undefined,
      comment: formComment.trim() || undefined,
      archived: formArchived || undefined,
      archivedAt: formArchived ? editingTodo?.archivedAt ?? Date.now() : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/40">
          <h3 className="font-display text-base font-semibold text-[#232642]">
            {editingTodo ? 'Редактировать задачу' : 'Новая задача'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182]"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {/* Task Text */}
          <input
            type="text"
            autoFocus={!editingTodo}
            value={formText}
            onChange={(e) => setFormText(e.target.value)}
            placeholder="Задача"
            className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm font-medium text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
          />

          {/* List & Section Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#5D6182] mb-1 px-0.5">
                Список
              </label>
              <div className="relative">
                <select
                  value={formListId}
                  onChange={(e) => {
                    const nextListId = e.target.value;
                    setFormListId(nextListId);
                    const nextSecs = [...(todoSections[nextListId] || [])];
                    for (const t of allTodos) {
                      const tListId = t.listId || todoLists[0]?.id || 'short';
                      const sec = t.section?.trim() || 'Общее';
                      if (tListId === nextListId && !nextSecs.includes(sec)) {
                        nextSecs.push(sec);
                      }
                    }
                    setFormSection(nextSecs[0] || '');
                  }}
                  className="appearance-none w-full min-h-[44px] pl-3.5 pr-9 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC]"
                >
                  {todoLists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#5D6182] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#5D6182] mb-1 px-0.5">
                Раздел
              </label>
              {sectionsForFormList.length > 0 ? (
                <div className="relative">
                  <select
                    value={formSection}
                    onChange={(e) => setFormSection(e.target.value)}
                    className="appearance-none w-full min-h-[44px] pl-3.5 pr-9 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC]"
                  >
                    {sectionsForFormList.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                    <option value="__new__">+ Новый раздел…</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#5D6182] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              ) : (
                <input
                  type="text"
                  value={formCustomSection}
                  onChange={(e) => setFormCustomSection(e.target.value)}
                  placeholder="Раздел (по умолч. Общее)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
                />
              )}
            </div>
          </div>

          {sectionsForFormList.length > 0 && formSection === '__new__' && (
            <input
              type="text"
              value={formCustomSection}
              onChange={(e) => setFormCustomSection(e.target.value)}
              placeholder="Название нового раздела"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
            />
          )}

          {/* Deadline */}
          <div className="rounded-xl bg-[#C7F3F6]/45 border border-[#B8AEE3]/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="todo-deadline-input"
                className="text-xs font-semibold text-[#5D6182] inline-flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-[#838BCC]" />
                <span>Дедлайн</span>
              </label>
              {formDeadline && (
                <button
                  type="button"
                  onClick={() => setFormDeadline('')}
                  className="text-xs font-semibold text-[#838BCC] hover:underline"
                >
                  Очистить
                </button>
              )}
            </div>

            <div className="relative">
              <input
                id="todo-deadline-input"
                type="date"
                value={formDeadline}
                onChange={(e) => setFormDeadline(e.target.value)}
                className="appearance-none w-full min-h-[42px] pl-3.5 pr-9 py-1.5 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC] [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
              />
              <ChevronDown className="w-4 h-4 text-[#5D6182] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Сегодня', value: addDaysIso(0) },
                { label: 'Завтра', value: addDaysIso(1) },
                { label: '+7 дней', value: addDaysIso(7) },
                { label: '+30 дней', value: addDaysIso(30) },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setFormDeadline(preset.value)}
                  className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium transition-colors ${
                    formDeadline === preset.value
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-white border border-[#B8AEE3]/50 text-[#5D6182] hover:text-[#232642]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Recurrence */}
          <div className="rounded-xl bg-[#C7F3F6]/30 border border-[#B8AEE3]/50 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5D6182]">
              <Repeat className="w-3.5 h-3.5 text-[#838BCC]" />
              <span>Повтор</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RECURRENCE_OPTIONS.map((opt) => {
                const active = formRecurrence === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormRecurrence(opt.id)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/50 text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {formRecurrence !== 'none' && (
              <p className="text-[11px] text-[#5D6182] leading-snug">
                При отметке выполненной автоматически создастся следующая задача со сдвигом даты.
              </p>
            )}
          </div>

          {/* Planned Multi-currency Cost */}
          <div className="rounded-xl bg-[#C7F3F6]/35 border border-[#B8AEE3]/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5D6182]">
                Плановая стоимость
              </span>
              {formSecondaryConversion && (
                <span className="text-xs font-medium text-[#838BCC] tabular-nums">
                  ≈{' '}
                  {formatMoney(
                    formSecondaryConversion.amount,
                    formSecondaryConversion.currency.symbol
                  )}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={formPrice}
                onChange={(e) => setFormPrice(e.target.value)}
                placeholder="0"
                className="w-32 min-h-[42px] px-3 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm font-semibold tabular-nums text-[#232642] focus:outline-none focus:border-[#838BCC]"
              />

              <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                {currencies.map((cur) => {
                  const active = formCurrency === cur.code;
                  return (
                    <button
                      key={cur.code}
                      type="button"
                      onClick={() => setFormCurrency(cur.code)}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/55 text-[#232642]'
                      }`}
                    >
                      {cur.symbol}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Comment */}
          <textarea
            rows={2}
            value={formComment}
            onChange={(e) => setFormComment(e.target.value)}
            placeholder="Примечание"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] resize-none"
          />

          {/* Done & Archive Status Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleToggleFormDone}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                formDone
                  ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                  : 'bg-white border-[#B8AEE3]/55 text-[#232642]'
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{formDone ? 'Выполнено' : 'Отметить выполн.'}</span>
            </button>
            <button
              type="button"
              onClick={() => setFormArchived((prev) => !prev)}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                formArchived
                  ? 'bg-[#FADCFE]/60 border-[#838BCC]/55 text-[#232642]'
                  : 'bg-white border-[#B8AEE3]/55 text-[#5D6182]'
              }`}
            >
              {formArchived ? (
                <ArchiveRestore className="w-4 h-4 text-[#838BCC] shrink-0" />
              ) : (
                <Archive className="w-4 h-4 shrink-0" />
              )}
              <span>{formArchived ? 'В архиве' : 'В архив'}</span>
            </button>
          </div>

          {/* Fact of Completion: Date + Actual Spent Amount */}
          {(formDone || parsedFormActualPrice !== null || Boolean(formCompletedAt)) && (
            <div className="rounded-xl bg-[#FADCFE]/35 border border-[#B8AEE3]/55 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5">
                  <CalendarCheck2 className="w-3.5 h-3.5 text-[#838BCC]" />
                  <span>Факт выполнения</span>
                </span>
                {parsedFormPrice !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormActualPrice(String(parsedFormPrice));
                      setFormActualCurrency(formCurrency);
                    }}
                    className="text-xs font-semibold text-[#838BCC] hover:underline"
                  >
                    = Плановой
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="todo-completed-date-input"
                    className="text-[11px] font-semibold text-[#5D6182]"
                  >
                    Дата выполнения
                  </label>
                  {formCompletedAt && (
                    <button
                      type="button"
                      onClick={() => setFormCompletedAt('')}
                      className="text-[11px] font-semibold text-[#838BCC] hover:underline"
                    >
                      Очистить
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="todo-completed-date-input"
                    type="date"
                    value={formCompletedAt}
                    onChange={(e) => setFormCompletedAt(e.target.value)}
                    className="appearance-none w-full min-h-[42px] pl-3.5 pr-9 py-1.5 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC] [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                  />
                  <ChevronDown className="w-4 h-4 text-[#5D6182] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#5D6182]">
                    Потрачено фактически
                  </span>
                  {formActualSecondaryConversion && (
                    <span className="text-xs font-medium text-[#838BCC] tabular-nums">
                      ≈{' '}
                      {formatMoney(
                        formActualSecondaryConversion.amount,
                        formActualSecondaryConversion.currency.symbol
                      )}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={formActualPrice}
                    onChange={(e) => setFormActualPrice(e.target.value)}
                    placeholder="0"
                    className="w-32 min-h-[42px] px-3 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm font-semibold tabular-nums text-[#232642] focus:outline-none focus:border-[#838BCC]"
                  />

                  <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {currencies.map((cur) => {
                      const active = formActualCurrency === cur.code;
                      return (
                        <button
                          key={cur.code}
                          type="button"
                          onClick={() => setFormActualCurrency(cur.code)}
                          className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-[#838BCC] text-[#FEFDF9]'
                              : 'bg-white border border-[#B8AEE3]/55 text-[#232642]'
                          }`}
                        >
                          {cur.symbol}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/40 bg-[#FEFDF9] flex items-center gap-2">
          {editingTodo && onRequestDelete && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestDelete(editingTodo);
              }}
              className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center"
              aria-label="Удалить задачу"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={!formText.trim()}
            className="flex-1 min-h-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
          >
            {editingTodo ? 'Сохранить' : 'Добавить'}
          </button>
        </div>
      </form>
    </div>
  );
};
