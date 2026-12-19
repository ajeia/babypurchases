import React from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpDown,
  ArrowUpNarrowWide,
  Check,
  Clock,
  RotateCcw,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  Category,
  Currency,
  FilterState,
  PurchaseUrgency,
  SortConfig,
  SortField,
} from '../types';
import { useBackLayer } from '../utils/backNavigation';

export const EMPTY_FILTER: FilterState = {
  search: '',
  categoryIds: [],
  currencyCodes: [],
  urgencies: [],
  sizes: [],
  materials: [],
  purposes: [],
  brands: [],
  stores: [],
  minPriceRub: '',
  maxPriceRub: '',
  maxAgeMonths: null,
  minAgeMonths: null,
  minRating: null,
  onlyWithPhoto: false,
  onlyWithLink: false,
  onlyWithPrice: false,
  onlyWithAttachments: false,
};

export function countActiveFilters(
  filter: FilterState,
  ignoreCategoryFilter = false,
  ignoreSearch = true
): number {
  let count = 0;
  if (!ignoreSearch && filter.search.trim()) count++;
  if (!ignoreCategoryFilter && filter.categoryIds.length > 0) count++;
  if (filter.currencyCodes.length > 0) count++;
  if ((filter.urgencies?.length || 0) > 0) count++;
  if (filter.sizes.length > 0) count++;
  if (filter.materials.length > 0) count++;
  if ((filter.purposes?.length || 0) > 0) count++;
  if (filter.brands.length > 0) count++;
  if (filter.stores.length > 0) count++;
  if (filter.minPriceRub.trim() || filter.maxPriceRub.trim()) count++;
  if (filter.maxAgeMonths !== null || filter.minAgeMonths !== null) count++;
  if (filter.minRating !== null) count++;
  if (filter.onlyWithPhoto) count++;
  if (filter.onlyWithLink) count++;
  if (filter.onlyWithPrice) count++;
  if (filter.onlyWithAttachments) count++;
  return count;
}

const SORT_OPTIONS: { field: SortField; label: string }[] = [
  { field: 'priority', label: 'По приоритету' },
  { field: 'createdAt', label: 'По дате добавления' },
  { field: 'title', label: 'По наименованию' },
  { field: 'priceRub', label: 'По стоимости (в ₽)' },
  { field: 'rating', label: 'По оценке' },
  { field: 'category', label: 'По категории' },
  { field: 'size', label: 'По размеру' },
  { field: 'quantity', label: 'По единицам' },
  { field: 'material', label: 'По материалу' },
  { field: 'purpose', label: 'По назначению' },
  { field: 'brand', label: 'По бренду' },
  { field: 'store', label: 'По магазину' },
  { field: 'ageMonths', label: 'По возрасту использования' },
  { field: 'hasPhoto', label: 'По наличию фото' },
  { field: 'hasLink', label: 'По наличию ссылки' },
  { field: 'hasAttachments', label: 'По наличию файлов' },
];

interface SortSheetProps {
  isOpen: boolean;
  sort: SortConfig;
  onChange: (next: SortConfig) => void;
  onClose: () => void;
}

export const SortSheet: React.FC<SortSheetProps> = ({
  isOpen,
  sort,
  onChange,
  onClose,
}) => {
  useBackLayer(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-[#838BCC]" />
            <h3 className="font-display text-base font-semibold text-[#232642]">
              Сортировка
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 pb-safe space-y-2 max-h-[75dvh] overflow-y-auto">
          {/* Direction selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#B8AEE3]/25 rounded-xl">
            <button
              type="button"
              onClick={() => onChange({ ...sort, direction: 'asc' })}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sort.direction === 'asc'
                  ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                  : 'text-[#5D6182] hover:text-[#232642]'
              }`}
            >
              <ArrowUpNarrowWide className="w-4 h-4" />
              <span>По возрастанию</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...sort, direction: 'desc' })}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sort.direction === 'desc'
                  ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                  : 'text-[#5D6182] hover:text-[#232642]'
              }`}
            >
              <ArrowDownWideNarrow className="w-4 h-4" />
              <span>По убыванию</span>
            </button>
          </div>

          {/* Sort fields */}
          <div className="divide-y divide-[#B8AEE3]/20">
            {SORT_OPTIONS.map((opt) => {
              const selected = sort.field === opt.field;
              return (
                <button
                  key={opt.field}
                  type="button"
                  onClick={() => {
                    onChange({ ...sort, field: opt.field });
                    onClose();
                  }}
                  className="w-full min-h-[48px] px-3 py-2.5 flex items-center justify-between text-left hover:bg-[#FADCFE]/25 rounded-xl transition-colors"
                >
                  <span
                    className={`text-sm ${
                      selected ? 'font-semibold text-[#838BCC]' : 'font-medium text-[#232642]'
                    }`}
                  >
                    {opt.label}
                  </span>
                  {selected && <Check className="w-4 h-4 text-[#838BCC]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface FilterSheetProps {
  isOpen: boolean;
  filter: FilterState;
  categories: Category[];
  currencies: Currency[];
  availableSizes: string[];
  availableMaterials: string[];
  availablePurposes: string[];
  availableBrands: string[];
  availableStores: string[];
  hideCategoryFilter?: boolean;
  showUrgencyFilter?: boolean;
  onChange: (next: FilterState) => void;
  onClose: () => void;
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  isOpen,
  filter,
  categories,
  currencies,
  availableSizes,
  availableMaterials,
  availablePurposes,
  availableBrands,
  availableStores,
  hideCategoryFilter = false,
  showUrgencyFilter = false,
  onChange,
  onClose,
}) => {
  useBackLayer(isOpen, onClose);

  if (!isOpen) return null;

  const toggleItem = (
    key:
      | 'categoryIds'
      | 'currencyCodes'
      | 'sizes'
      | 'materials'
      | 'purposes'
      | 'brands'
      | 'stores',
    val: string
  ) => {
    const current = filter[key] || [];
    const exists = current.includes(val);
    const next = exists ? current.filter((v) => v !== val) : [...current, val];
    onChange({ ...filter, [key]: next });
  };

  const agePresets: { label: string; min: number | null; max: number | null }[] = [
    { label: 'до 3 мес', min: null, max: 3 },
    { label: 'до 6 мес', min: null, max: 6 },
    { label: 'до 1 года', min: null, max: 12 },
    { label: 'до 2 лет', min: null, max: 24 },
    { label: 'от 1 года', min: 12, max: null },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#838BCC]" />
            <h3 className="font-display text-base font-semibold text-[#232642]">
              Фильтр
            </h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChange({ ...EMPTY_FILTER, search: filter.search })}
              className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#5D6182] hover:text-[#232642] rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
              aria-label="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Categories */}
          {!hideCategoryFilter && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Категория</div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const selected = filter.categoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleItem('categoryIds', cat.id)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Purchase Urgency Filter (Planned) */}
          {showUrgencyFilter && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Когда купить</div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    {
                      id: 'soon' as PurchaseUrgency,
                      label: 'В ближайшее время',
                      iconClass: 'text-red-500',
                    },
                    {
                      id: 'upcoming' as PurchaseUrgency,
                      label: 'Вскоре',
                      iconClass: 'text-amber-500',
                    },
                    {
                      id: 'later' as PurchaseUrgency,
                      label: 'В дальнейшем',
                      iconClass: 'text-emerald-600',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = (filter.urgencies || []).includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const current = filter.urgencies || [];
                        const next = current.includes(opt.id)
                          ? current.filter((u) => u !== opt.id)
                          : [...current, opt.id];
                        onChange({ ...filter, urgencies: next });
                      }}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      <Clock
                        className={`w-3.5 h-3.5 ${selected ? 'text-[#FEFDF9]' : opt.iconClass}`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sizes */}
          {availableSizes.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Размер</div>
              <div className="flex flex-wrap gap-1.5">
                {availableSizes.map((s) => {
                  const selected = filter.sizes.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleItem('sizes', s)}
                      className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Materials */}
          {availableMaterials.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Материал</div>
              <div className="flex flex-wrap gap-1.5">
                {availableMaterials.map((m) => {
                  const selected = filter.materials.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleItem('materials', m)}
                      className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Purposes (Назначение) */}
          {availablePurposes.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Назначение</div>
              <div className="flex flex-wrap gap-1.5">
                {availablePurposes.map((p) => {
                  const selected = (filter.purposes || []).includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleItem('purposes', p)}
                      className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Brands */}
          {availableBrands.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Бренд</div>
              <div className="flex flex-wrap gap-1.5">
                {availableBrands.map((brand) => {
                  const selected = filter.brands.includes(brand);
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => toggleItem('brands', brand)}
                      className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {brand}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stores */}
          {availableStores.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5D6182]">Магазин</div>
              <div className="flex flex-wrap gap-1.5">
                {availableStores.map((store) => {
                  const selected = filter.stores.includes(store);
                  return (
                    <button
                      key={store}
                      type="button"
                      onClick={() => toggleItem('stores', store)}
                      className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                      }`}
                    >
                      {store}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Currencies */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5D6182]">Валюта покупки</div>
            <div className="flex flex-wrap gap-1.5">
              {currencies.map((cur) => {
                const selected = filter.currencyCodes.includes(cur.code);
                return (
                  <button
                    key={cur.code}
                    type="button"
                    onClick={() => toggleItem('currencyCodes', cur.code)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/25'
                    }`}
                  >
                    <span>{cur.symbol}</span>
                    <span>{cur.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Price in RUB */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5D6182]">Стоимость в ₽</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={filter.minPriceRub}
                onChange={(e) => onChange({ ...filter, minPriceRub: e.target.value })}
                placeholder="от ₽"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm tabular-nums text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={filter.maxPriceRub}
                onChange={(e) => onChange({ ...filter, maxPriceRub: e.target.value })}
                placeholder="до ₽"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#B8AEE3]/45 text-sm tabular-nums text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
              />
            </div>
          </div>

          {/* Age Limit */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5D6182]">
              До какого возраста планируется использовать
            </div>
            <div className="flex flex-wrap gap-1.5">
              {agePresets.map((p) => {
                const selected =
                  filter.minAgeMonths === p.min && filter.maxAgeMonths === p.max;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filter,
                        minAgeMonths: selected ? null : p.min,
                        maxAgeMonths: selected ? null : p.max,
                      })
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/30'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rating Filter */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5D6182]">Оценка</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'С оценкой (1+)', value: 1 },
                { label: 'от 3 ★', value: 3 },
                { label: 'от 4 ★', value: 4 },
                { label: '5 ★', value: 5 },
              ].map((opt) => {
                const selected = filter.minRating === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filter,
                        minRating: selected ? null : opt.value,
                      })
                    }
                    className={`min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#838BCC] text-[#FEFDF9]'
                        : 'bg-white border border-[#B8AEE3]/45 text-[#232642] hover:bg-amber-50'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        selected ? 'fill-amber-300 text-amber-300' : 'fill-amber-400 text-amber-500'
                      }`}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick presence toggles */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5D6182]">Дополнительно</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ ...filter, onlyWithPhoto: !filter.onlyWithPhoto })}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  filter.onlyWithPhoto
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                }`}
              >
                Только с фото
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...filter, onlyWithLink: !filter.onlyWithLink })}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  filter.onlyWithLink
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                }`}
              >
                Со ссылкой
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...filter, onlyWithPrice: !filter.onlyWithPrice })}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  filter.onlyWithPrice
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                }`}
              >
                С ценой
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({ ...filter, onlyWithAttachments: !filter.onlyWithAttachments })
                }
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  filter.onlyWithAttachments
                    ? 'bg-[#838BCC] text-[#FEFDF9]'
                    : 'bg-white border border-[#B8AEE3]/45 text-[#232642]'
                }`}
              >
                С файлами
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
          >
            Показать
          </button>
        </div>
      </div>
    </div>
  );
};
