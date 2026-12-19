import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { NoteItem } from '../types';
import { useBackLayer } from '../utils/backNavigation';

interface NotesViewProps {
  notes: NoteItem[];
  onBack?: () => void;
  onSaveNote: (
    note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

function formatNoteDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'short',
      year:
        new Date(ts).getFullYear() !== new Date().getFullYear()
          ? 'numeric'
          : undefined,
    });
  } catch {
    return '';
  }
}

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  onBack,
  onSaveNote,
  onDeleteNote,
}) => {
  const [search, setSearch] = useState('');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formPinned, setFormPinned] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<NoteItem | null>(null);

  useBackLayer(isEditorOpen, () => setIsEditorOpen(false));
  useBackLayer(Boolean(pendingDeleteNote), () => setPendingDeleteNote(null));

  const sortedFilteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (!q) return true;
        return `${n.title} ${n.content}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, search]);

  const openEditor = (note: NoteItem | null) => {
    setEditingNote(note);
    if (note) {
      setFormTitle(note.title);
      setFormContent(note.content);
      setFormPinned(Boolean(note.pinned));
    } else {
      setFormTitle('');
      setFormContent('');
      setFormPinned(false);
    }
    setIsEditorOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = formTitle.trim();
    const trimmedContent = formContent.trim();
    if (!trimmedTitle && !trimmedContent) return;

    await onSaveNote({
      id: editingNote?.id,
      createdAt: editingNote?.createdAt,
      title: trimmedTitle,
      content: trimmedContent,
      pinned: formPinned || undefined,
    });
    setIsEditorOpen(false);
  };

  const handleTogglePin = async (note: NoteItem) => {
    await onSaveNote({
      id: note.id,
      createdAt: note.createdAt,
      title: note.title,
      content: note.content,
      pinned: !note.pinned || undefined,
    });
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      // Clipboard may be restricted in some environments
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Bar */}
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
            placeholder="Поиск по заметкам"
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
          onClick={() => openEditor(null)}
          aria-label="Добавить заметку"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {notes.length > 0 && (
        <div className="px-1 text-xs text-[#5D6182] tabular-nums">
          Заметок: {sortedFilteredNotes.length}
        </div>
      )}

      {/* Notes List */}
      {sortedFilteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/50 bg-[#FEFDF9] px-6 py-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#B8AEE3]/30 flex items-center justify-center text-[#838BCC]">
            <StickyNote className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              {search.trim() ? 'Ничего не найдено' : 'Заметок пока нет'}
            </p>
            <p className="text-xs text-[#5D6182] leading-relaxed">
              {search.trim()
                ? 'Попробуйте изменить поисковый запрос'
                : 'Запишите важную информацию: группы крови, контакты врача, размеры или памятки'}
            </p>
          </div>
          {!search.trim() && (
            <button
              type="button"
              onClick={() => openEditor(null)}
              className="min-h-[42px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Новая заметка</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {sortedFilteredNotes.map((note) => {
            const displayTitle = note.title.trim() || 'Без названия';
            const copyPayload = [note.title.trim(), note.content.trim()]
              .filter(Boolean)
              .join('\n');
            const isCopied = copiedId === note.id;

            return (
              <div
                key={note.id}
                role="button"
                tabIndex={0}
                onClick={() => openEditor(note)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openEditor(note);
                  }
                }}
                className={`rounded-2xl border p-3.5 text-left cursor-pointer transition-colors space-y-2 ${
                  note.pinned
                    ? 'bg-[#FADCFE]/22 border-[#838BCC]/55 hover:bg-[#FADCFE]/35'
                    : 'bg-[#FEFDF9] border-[#B8AEE3]/50 hover:bg-[#B8AEE3]/12'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#232642] leading-snug break-words flex-1 min-w-0">
                    {displayTitle}
                  </h3>

                  <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleTogglePin(note);
                      }}
                      aria-label={note.pinned ? 'Открепить' : 'Закрепить'}
                      className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg transition-colors ${
                        note.pinned
                          ? 'text-[#838BCC] bg-[#FEFDF9]/80'
                          : 'text-[#5D6182] hover:bg-[#B8AEE3]/20'
                      }`}
                    >
                      <Pin className={`w-3.5 h-3.5 ${note.pinned ? 'fill-current' : ''}`} />
                    </button>

                    {copyPayload && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopy(copyPayload, note.id);
                        }}
                        aria-label="Скопировать заметку"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#838BCC]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDeleteNote(note);
                      }}
                      aria-label={`Удалить заметку ${displayTitle}`}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#5D6182] hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {note.content.trim() && (
                  <p className="text-xs text-[#5D6182] whitespace-pre-wrap break-words line-clamp-5 leading-relaxed">
                    {note.content}
                  </p>
                )}

                <div className="text-[11px] text-[#9095B0] tabular-nums">
                  {formatNoteDate(note.updatedAt)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Note Editor Modal */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
          onClick={() => setIsEditorOpen(false)}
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
                {editingNote ? 'Заметка' : 'Новая заметка'}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFormPinned((prev) => !prev)}
                  aria-label={formPinned ? 'Открепить' : 'Закрепить'}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                    formPinned
                      ? 'bg-[#FADCFE]/65 text-[#838BCC]'
                      : 'text-[#5D6182] hover:bg-[#B8AEE3]/20'
                  }`}
                >
                  <Pin className={`w-4 h-4 ${formPinned ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                  aria-label="Закрыть"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              <input
                type="text"
                autoFocus={!editingNote}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Заголовок"
                className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm font-semibold text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />

              <textarea
                rows={8}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Текст заметки"
                className="w-full px-3.5 py-3 rounded-xl bg-white border border-[#B8AEE3]/55 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC] leading-relaxed resize-y min-h-[160px]"
              />
            </div>

            <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/40 bg-[#FEFDF9] flex items-center gap-2">
              {editingNote && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditorOpen(false);
                    setPendingDeleteNote(editingNote);
                  }}
                  className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center"
                  aria-label="Удалить заметку"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              {(formTitle.trim() || formContent.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    const text = [formTitle.trim(), formContent.trim()]
                      .filter(Boolean)
                      .join('\n');
                    void handleCopy(text, 'modal');
                  }}
                  className="min-h-[46px] px-3.5 rounded-xl border border-[#B8AEE3]/55 bg-white text-xs font-semibold text-[#232642] inline-flex items-center gap-1.5"
                >
                  {copiedId === 'modal' ? (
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
                disabled={!formTitle.trim() && !formContent.trim()}
                className="flex-1 min-h-[46px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold disabled:opacity-45"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteNote(null)}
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
                «{pendingDeleteNote.title.trim() || pendingDeleteNote.content.slice(0, 40) || 'Заметка'}»
              </p>
              <p className="text-xs text-[#5D6182]">
                Заметка будет перемещена в корзину.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteNote(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/55 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeleteNote.id;
                  setPendingDeleteNote(null);
                  await onDeleteNote(id);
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
