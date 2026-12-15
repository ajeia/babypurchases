import React from 'react';
import { Layers, Settings2, X } from 'lucide-react';
import { Category, Currency, PurchaseItem } from '../types';
import { convertToRub, formatMoney } from '../utils/currency';
import { useBackLayer } from '../utils/backNavigation';

interface CategoryDrawerProps {
  isOpen: boolean;
  selectedCategoryId: string | 'all';
  categories: Category[];
  items: PurchaseItem[];
  currencies: Currency[];
  onSelectCategory: (categoryId: string | 'all') => void;
  onClose: () => void;
  onOpenCategorySettings: () => void;
}

export const CategoryDrawer: React.FC<CategoryDrawerProps> = ({
  isOpen,
  selectedCategoryId,
  categories,
  items,
  currencies,
  onSelectCategory,
  onClose,
  onOpenCategorySettings,
}) => {
  useBackLayer(isOpen, onClose);

  const totalRub = items.reduce((sum, item) => {
    const rub = convertToRub(item.price, item.currencyCode, currencies);
    return sum + (rub ?? 0);
  }, 0);

  const getCategoryStats = (catId: string) => {
    const filtered = items.filter((item) => item.categoryId === catId);
    const sumRub = filtered.reduce((acc, item) => {
      const rub = convertToRub(item.price, item.currencyCode, currencies);
      return acc + (rub ?? 0);
    }, 0);
    return { count: filtered.length, sumRub };
  };

  const drawerContent = (
    <div className="flex flex-col h-full bg-[#FEFDF9]">
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[#B8AEE3]/35">
        <span className="font-display text-base font-semibold text-[#232642]">
          Категории
        </span>
        <button
          type="button"
          onClick={onClose}
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
          aria-label="Закрыть панель категорий"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {/* All purchases */}
        <button
          type="button"
          onClick={() => {
            onSelectCategory('all');
            onClose();
          }}
          className={`w-full min-h-[48px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
            selectedCategoryId === 'all'
              ? 'bg-[#838BCC] text-[#FEFDF9]'
              : 'text-[#232642] hover:bg-[#FADCFE]/25'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers
              className={`w-4 h-4 shrink-0 ${
                selectedCategoryId === 'all' ? 'text-[#FEFDF9]' : 'text-[#838BCC]'
              }`}
            />
            <span className="text-sm font-semibold truncate">Все покупки</span>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-semibold tabular-nums">{items.length}</div>
            {totalRub > 0 && (
              <div
                className={`text-[10px] tabular-nums ${
                  selectedCategoryId === 'all' ? 'text-[#FEFDF9]/85' : 'text-[#5D6182]'
                }`}
              >
                {formatMoney(totalRub, '₽')}
              </div>
            )}
          </div>
        </button>

        <div className="my-2 border-t border-[#B8AEE3]/30" />

        {/* Individual categories */}
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;
          const stats = getCategoryStats(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectCategory(cat.id);
                onClose();
              }}
              className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                isSelected
                  ? 'bg-[#838BCC] text-[#FEFDF9]'
                  : 'text-[#232642] hover:bg-[#FADCFE]/25'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg leading-none shrink-0">{cat.emoji}</span>
                <span className="text-sm font-medium truncate">{cat.name}</span>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-semibold tabular-nums">{stats.count}</div>
                {stats.sumRub > 0 && (
                  <div
                    className={`text-[10px] tabular-nums ${
                      isSelected ? 'text-[#FEFDF9]/85' : 'text-[#5D6182]'
                    }`}
                  >
                    {formatMoney(stats.sumRub, '₽')}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="p-3 pb-safe border-t border-[#B8AEE3]/35">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCategorySettings();
          }}
          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FADCFE]/35 hover:bg-[#FADCFE]/55 text-[#232642] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Settings2 className="w-4 h-4 text-[#838BCC]" />
          <span>Настроить категории</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Slide-out Left Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="absolute inset-0 bg-[#232642]/40 backdrop-blur-xs"
          onClick={onClose}
        />
        <aside
          className={`relative w-[78vw] max-w-[300px] h-full shadow-2xl transition-transform duration-200 ease-out ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {drawerContent}
        </aside>
      </div>

      {/* Desktop Docked Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#B8AEE3]/35 bg-[#FEFDF9] rounded-l-2xl overflow-hidden">
        {drawerContent}
      </aside>
    </>
  );
};
