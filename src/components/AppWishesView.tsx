import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lightbulb,
  Trash2,
  X,
} from 'lucide-react';
import { WishItem } from '../types';
import { useBackLayer } from '../utils/backNavigation';
import { shareOrDownloadBinaryFile } from '../utils/exportLists';

interface AppWishesViewProps {
  wishes: WishItem[];
  onSaveWish: (
    wish: Omit<WishItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteWish: (id: string) => Promise<void>;
}

function formatWishDate(ts: number): string {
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

export function buildWishesPlainText(wishes: WishItem[]): string {
  if (wishes.length === 0) return '';
  const active = wishes.filter((w) => !w.done);
  const target = active.length > 0 ? active : wishes;
  const chronological = [...target].sort((a, b) => a.createdAt - b.createdAt);
  const dateLabel = new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const lines = chronological.map((w, idx) => `${idx + 1}. ${w.text.trim()}`);
  return `Пожелания к приложению (${dateLabel}):\n\n${lines.join('\n')}`;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const AppWishesView: React.FC<AppWishesViewProps> = ({
  wishes,
  onSaveWish,
  onDeleteWish,
}) => {
  const [quickText, setQuickText] = useState('');
  const quickInputRef = useRef<HTMLTextAreaElement>(null);

  const [copiedAll, setCopiedAll] = useState(false);
  const [exportedFeedback, setExportedFeedback] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [editingWish, setEditingWish] = useState<WishItem | null>(null);
  const [editText, setEditText] = useState('');
  const [copiedSingle, setCopiedSingle] = useState(false);

  const [pendingDeleteWish, setPendingDeleteWish] = useState<WishItem | null>(null);

  useBackLayer(Boolean(editingWish), () => setEditingWish(null));
  useBackLayer(Boolean(pendingDeleteWish), () => setPendingDeleteWish(null));

  const sortedWishes = useMemo(() => {
    const active = wishes
      .filter((w) => !w.done)
      .sort((a, b) => b.createdAt - a.createdAt);
    const done = wishes
      .filter((w) => Boolean(w.done))
      .sort((a, b) => b.createdAt - a.createdAt);
    return { active, done };
  }, [wishes]);

  const activeCount = sortedWishes.active.length;

  const adjustQuickTextareaHeight = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(48, Math.min(el.scrollHeight, 160))}px`;
  };

  const submitQuickWish = async () => {
    const trimmed = quickText.trim();
    if (!trimmed) {
      quickInputRef.current?.focus();
      return;
    }
    await onSaveWish({ text: trimmed });
    setQuickText('');
    if (quickInputRef.current) {
      quickInputRef.current.style.height = 'auto';
      quickInputRef.current.focus();
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuickWish();
  };

  const handleCopyAll = async () => {
    const text = buildWishesPlainText(wishes);
    if (!text) return;
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1800);
    }
  };

  const handleExportTxt = async () => {
    const text = buildWishesPlainText(wishes);
    if (!text || isExporting) return;
    setIsExporting(true);
    setExportedFeedback(null);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const bytes = new TextEncoder().encode(text);
      const res = await shareOrDownloadBinaryFile(
        `wishes-${dateStr}.txt`,
        'text/plain;charset=utf-8',
        bytes
      );
      setExportedFeedback(
        res === 'download' ? 'Файл .txt сохранён' : 'Выберите приложение для отправки'
      );
      window.setTimeout(() => setExportedFeedback(null), 2600);
    } finally {
      setIsExporting(false);
    }
  };

  const handleToggleDone = async (wish: WishItem) => {
    await onSaveWish({
      id: wish.id,
      createdAt: wish.createdAt,
      text: wish.text,
      done: !wish.done || undefined,
    });
  };

  const openEditModal = (wish: WishItem) => {
    setEditingWish(wish);
    setEditText(wish.text);
    setCopiedSingle(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWish) return;
    const trimmed = editText.trim();
    if (!trimmed) return;
    await onSaveWish({
      id: editingWish.id,
      createdAt: editingWish.createdAt,
      text: trimmed,
      done: editingWish.done,
    });
    setEditingWish(null);
  };

  const renderWishRow = (wish: WishItem) => {
    const isDone = Boolean(wish.done);
    return (
      <div
        key={wish.id}
        className={`flex items-start gap-2 px-3 py-2.5 transition-colors ${
          isDone ? 'bg-[#F5F7FC]/65' : 'bg-[#FEFDF9] hover:bg-[#FADCFE]/15'
        }`}
      >
        <button
          type="button"
          onClick={() => void handleToggleDone(wish)}
          aria-label={isDone ? 'Вернуть в активные' : 'Отметить выполненным'}
          className="min-h-[38px] min-w-[34px] -ml-1 flex items-center justify-center shrink-0"
        >
          <span
            className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
              isDone
                ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                : 'border-[#B8AEE3] bg-white hover:border-[#838BCC]'
            }`}
          >
            {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openEditModal(wish)}
          className="flex-1 min-w-0 text-left py-1 space-y-1"
        >
          <p
            className={`text-sm leading-snug whitespace-pre-wrap break-words ${
              isDone ? 'line-through text-[#5D6182]' : 'text-[#232642]'
            }`}
          >
            {wish.text}
          </p>
          <div className="text-[11px] text-[#9095B0] tabular-nums">
            {formatWishDate(wish.createdAt)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPendingDeleteWish(wish)}
          aria-label="Удалить пожелание"
          className="min-h-[38px] min-w-[36px] -mr-1 flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Instant Quick-Entry Row (solid border, unified height button) */}
      <form onSubmit={handleQuickSubmit} className="flex items-stretch gap-2">
        <textarea
          ref={quickInputRef}
          rows={1}
          value={quickText}
          onChange={(e) => {
            setQuickText(e.target.value);
            adjustQuickTextareaHeight(e.target);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void submitQuickWish();
            }
          }}
          aria-label="Текст пожелания"
          className="flex-1 min-w-0 min-h-[48px] px-3.5 py-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/55 text-sm text-[#232642] focus:outline-none focus:border-[#838BCC] resize-none leading-snug"
        />

        <button
          type="submit"
          aria-label="Сохранить пожелание"
          className={`w-12 min-h-[48px] self-stretch rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
            quickText.trim()
              ? 'bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9]'
              : 'bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#838BCC] hover:bg-[#FADCFE]/30'
          }`}
        >
          <Check className="w-5 h-5 stroke-[2.5]" />
        </button>
      </form>

      {/* Action Bar: Count + Instant Copy All & Export .txt */}
      {wishes.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <span className="px-1 text-xs font-medium text-[#5D6182] tabular-nums truncate">
            {activeCount > 0 ? `Активных: ${activeCount}` : `Всего: ${wishes.length}`}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyAll()}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                copiedAll
                  ? 'bg-[#838BCC] text-[#FEFDF9]'
                  : 'bg-[#FEFDF9] border border-[#B8AEE3]/55 text-[#232642] hover:bg-[#FADCFE]/30'
              }`}
            >
              {copiedAll ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#838BCC]" />
                  <span>Скопировать всё</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleExportTxt()}
              disabled={isExporting}
              className="min-h-[38px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Выгрузить</span>
            </button>
          </div>
        </div>
      )}

      {exportedFeedback && (
        <div className="px-1 text-xs font-medium text-[#838BCC]">{exportedFeedback}</div>
      )}

      {/* Empty State or List */}
      {wishes.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] px-6 py-10 text-center space-y-2">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-[#FADCFE]/65 flex items-center justify-center text-[#838BCC]">
            <Lightbulb className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#232642]">Пожеланий пока нет</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedWishes.active.length > 0 && (
            <div className="rounded-2xl border border-[#B8AEE3]/45 divide-y divide-[#B8AEE3]/25 overflow-hidden bg-white">
              {sortedWishes.active.map((wish) => renderWishRow(wish))}
            </div>
          )}

          {sortedWishes.done.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-xs font-semibold text-[#5D6182] tabular-nums">
                Выполнено ({sortedWishes.done.length})
              </div>
              <div className="rounded-2xl border border-[#B8AEE3]/35 divide-y divide-[#B8AEE3]/20 overflow-hidden bg-white">
                {sortedWishes.done.map((wish) => renderWishRow(wish))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Wish Modal */}
      {editingWish && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
          onClick={() => setEditingWish(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/40">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Редактировать пожелание
              </h3>
              <button
                type="button"
                onClick={() => setEditingWish(null)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <textarea
                rows={5}
                autoFocus
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                placeholder="Текст пожелания"
                className="w-full px-3.5 py-3 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] leading-relaxed resize-y min-h-[120px]"
              />
            </div>

            <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/40 bg-[#FEFDF9] flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = editingWish;
                  setEditingWish(null);
                  setPendingDeleteWish(target);
                }}
                className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center"
                aria-label="Удалить пожелание"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {editText.trim() && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafe(editText.trim());
                    if (ok) {
                      setCopiedSingle(true);
                      window.setTimeout(() => setCopiedSingle(false), 1600);
                    }
                  }}
                  className="min-h-[46px] px-3.5 rounded-xl border border-[#B8AEE3]/55 bg-white text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5"
                >
                  {copiedSingle ? (
                    <>
                      <Check className="w-4 h-4 text-[#838BCC]" />
                      <span>Скопировано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#838BCC]" />
                      <span>Копировать</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="submit"
                disabled={!editText.trim()}
                className="flex-1 min-h-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteWish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteWish(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/55 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm font-medium text-[#232642] leading-snug break-words line-clamp-3">
                «{pendingDeleteWish.text}»
              </p>
              <p className="text-xs text-[#5D6182]">
                Пожелание будет перемещено в корзину.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteWish(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeleteWish.id;
                  setPendingDeleteWish(null);
                  await onDeleteWish(id);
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
