import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Link2,
  RotateCcw,
  Scale,
  Search,
  Star,
  StickyNote,
  X,
} from 'lucide-react';
import { Category, Currency, PurchaseItem } from '../types';
import { formatAgeLimit } from '../utils/age';
import { convertToRub, formatMoney } from '../utils/currency';
import { getItemPhotos, sanitizeExternalUrl } from '../utils/image';
import { calculateUnitPrice, formatCompactUnits, formatUnitPrice } from '../utils/units';
import { useBackLayer } from '../utils/backNavigation';

interface CompareViewProps {
  items: PurchaseItem[];
  categories: Category[];
  currencies: Currency[];
  onBack?: () => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

export const CompareView: React.FC<CompareViewProps> = ({
  items,
  categories,
  currencies,
  onBack,
  onRegisterBackHandler,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'actual'>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [detailsItem, setDetailsItem] = useState<PurchaseItem | null>(null);

  useBackLayer(showResult, () => setShowResult(false));
  useBackLayer(Boolean(detailsItem), () => setDetailsItem(null));

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => false);
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const currencyMap = useMemo(
    () => new Map(currencies.map((c) => [c.code, c])),
    [currencies]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) return false;
      if (q) {
        const hay = `${item.title} ${item.brand || ''} ${item.store || ''} ${item.size || ''} ${item.material || ''} ${item.purpose || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, statusFilter, selectedCategoryId]);

  const selectedItems = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return selectedIds
      .map((id) => byId.get(id))
      .filter((i): i is PurchaseItem => Boolean(i));
  }, [items, selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Compute comparison metrics and best values (lowest price/unitPrice in RUB, highest rating)
  const metrics = useMemo(() => {
    const rows = selectedItems.map((item) => {
      const totalRub =
        item.price !== null && item.price > 0
          ? convertToRub(item.price, item.currencyCode, currencies)
          : null;
      const unitOrig = calculateUnitPrice(item.price, item.quantity);
      const unitRub = calculateUnitPrice(totalRub, item.quantity);
      const ageText = formatAgeLimit(item.ageMonths, item.ageLabel);
      return {
        item,
        totalRub,
        unitOrig,
        unitRub,
        ageText,
        unitsLabel: formatCompactUnits(item.quantity),
        currencySymbol: currencyMap.get(item.currencyCode)?.symbol ?? '₽',
      };
    });

    const validTotalRubs = rows
      .map((r) => r.totalRub)
      .filter((v): v is number => v !== null && v > 0);
    const minTotalRub = validTotalRubs.length >= 2 ? Math.min(...validTotalRubs) : null;

    const validUnitRubs = rows
      .map((r) => r.unitRub)
      .filter((v): v is number => v !== null && v > 0);
    const minUnitRub = validUnitRubs.length >= 2 ? Math.min(...validUnitRubs) : null;

    const validRatings = rows
      .map((r) => r.item.rating)
      .filter((v): v is number => v !== undefined && v >= 1);
    const maxRating = validRatings.length >= 2 ? Math.max(...validRatings) : null;

    return {
      rows,
      minTotalRub,
      minUnitRub,
      maxRating,
      hasPrice: rows.some((r) => r.item.price !== null && r.item.price > 0),
      hasUnits: rows.some((r) => Boolean(r.unitsLabel)),
      hasUnitPrice: rows.some((r) => r.unitOrig !== null),
      hasSize: rows.some((r) => Boolean(r.item.size?.trim())),
      hasMaterial: rows.some((r) => Boolean(r.item.material?.trim())),
      hasPurpose: rows.some((r) => Boolean(r.item.purpose?.trim())),
      hasBrand: rows.some((r) => Boolean(r.item.brand?.trim())),
      hasStore: rows.some((r) => Boolean(r.item.store?.trim())),
      hasAge: rows.some((r) => Boolean(r.ageText)),
      hasRating: rows.some((r) => r.item.rating !== undefined && r.item.rating >= 1),
    };
  }, [selectedItems, currencies, currencyMap]);

  const detailsLink = detailsItem ? sanitizeExternalUrl(detailsItem.link) : null;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        {showResult || onBack ? (
          <button
            type="button"
            onClick={() => {
              if (showResult) {
                setShowResult(false);
              } else {
                onBack?.();
              }
            }}
            aria-label={showResult ? 'К выбору товаров' : 'Назад'}
            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#232642] hover:text-[#838BCC] hover:bg-[#B8AEE3]/20 rounded-xl"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        ) : (
          <div className="min-w-[1px]" />
        )}

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSelectedIds([]);
              setShowResult(false);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-xs font-semibold text-[#5D6182] hover:text-[#232642] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Сбросить</span>
          </button>
        )}
      </div>

      {!showResult ? (
        <>
          {/* Search + Filters */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#838BCC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск товаров, например: памперсы"
                className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl bg-[#FEFDF9] border border-[#B8AEE3]/45 text-sm text-[#232642] placeholder:text-[#5D6182]/65 focus:outline-none focus:border-[#838BCC]"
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

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: 'Все' },
                  { id: 'planned', label: 'Планируемые' },
                  { id: 'actual', label: 'Фактические' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#5D6182]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <span className="h-4 w-px bg-[#B8AEE3]/40 shrink-0 mx-0.5" />

              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#FADCFE] text-[#232642] font-semibold'
                    : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#5D6182]'
                }`}
              >
                Все категории
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategoryId === cat.id
                      ? 'bg-[#FADCFE] text-[#232642] font-semibold'
                      : 'bg-[#FEFDF9] border border-[#B8AEE3]/45 text-[#5D6182]'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Selection Action Bar */}
          <div className="rounded-2xl bg-[#FADCFE]/30 border border-[#B8AEE3]/45 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#232642] tabular-nums">
              {selectedIds.length === 0
                ? 'Выберите 2 или более товаров'
                : `Выбрано: ${selectedIds.length}`}
            </span>
            <button
              type="button"
              disabled={selectedIds.length < 2}
              onClick={() => setShowResult(true)}
              className="min-h-[40px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Сравнить ({selectedIds.length})</span>
            </button>
          </div>

          {/* Selectable Items List */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] px-6 py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#232642]">Товары не найдены</p>
              <p className="text-xs text-[#5D6182]">Измените поиск или фильтр</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#B8AEE3]/40 bg-[#FEFDF9] divide-y divide-[#B8AEE3]/30 overflow-hidden">
              {filteredItems.map((item) => {
                const selected = selectedIds.includes(item.id);
                const cover = getItemPhotos(item)[0];
                const cat = categoryMap.get(item.categoryId);
                const cur = currencyMap.get(item.currencyCode);
                const unitPrice = calculateUnitPrice(item.price, item.quantity);
                const units = formatCompactUnits(item.quantity);
                const subtitleParts = [
                  cat?.emoji,
                  item.brand?.trim(),
                  item.store?.trim(),
                  item.size?.trim(),
                  units,
                  unitPrice !== null && cur ? formatUnitPrice(unitPrice, cur.symbol) : null,
                ].filter(Boolean) as string[];

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                      selected ? 'bg-[#FADCFE]/25' : 'hover:bg-[#FADCFE]/15'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        selected
                          ? 'bg-[#838BCC] border-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border-[#B8AEE3]'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>

                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#FADCFE]/45 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0">
                      {cover ? (
                        <img
                          src={cover}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-base leading-none">{cat?.emoji || '🛍️'}</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#232642] truncate">
                        {item.title}
                      </div>
                      {subtitleParts.length > 0 && (
                        <div className="text-xs text-[#5D6182] truncate">
                          {subtitleParts.join(' · ')}
                        </div>
                      )}
                    </div>

                    {item.price !== null && item.price > 0 && cur && (
                      <div className="text-xs font-semibold text-[#232642] tabular-nums whitespace-nowrap shrink-0">
                        {formatMoney(item.price, cur.symbol)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Comparison Table View */
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#B8AEE3]/35 bg-[#FADCFE]/25">
                  <th className="sticky left-0 z-10 bg-[#FDF5FE] min-w-[108px] w-[108px] p-3 text-xs font-semibold text-[#5D6182] align-top border-r border-[#B8AEE3]/30">
                    Параметр
                  </th>
                  {metrics.rows.map(({ item }) => {
                    const cover = getItemPhotos(item)[0];
                    const cat = categoryMap.get(item.categoryId);
                    const hasNote = Boolean(item.note?.trim());
                    const itemUrl = sanitizeExternalUrl(item.link);
                    return (
                      <th
                        key={item.id}
                        className="min-w-[162px] w-[162px] p-3 align-top border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#FADCFE]/45 border border-[#B8AEE3]/40 flex items-center justify-center shrink-0">
                              {cover ? (
                                <img
                                  src={cover}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-base">{cat?.emoji || '🛍️'}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[#232642] leading-snug line-clamp-2">
                                {item.title}
                              </div>
                              <div className="text-[11px] font-normal text-[#5D6182] mt-0.5">
                                {item.status === 'planned' ? 'План' : 'Куплено'}
                              </div>
                            </div>
                          </div>

                          {(hasNote || itemUrl) && (
                            <div className="flex items-center gap-1.5">
                              {hasNote && (
                                <button
                                  type="button"
                                  onClick={() => setDetailsItem(item)}
                                  aria-label="Показать примечание"
                                  title="Примечание"
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl bg-white border border-[#B8AEE3]/50 hover:bg-[#FADCFE]/35 text-[#838BCC] transition-colors"
                                >
                                  <StickyNote className="w-4 h-4" />
                                </button>
                              )}
                              {itemUrl && (
                                <a
                                  href={itemUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label="Открыть ссылку"
                                  title="Открыть ссылку"
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl bg-white border border-[#B8AEE3]/50 hover:bg-[#FADCFE]/35 text-[#838BCC] transition-colors"
                                >
                                  <Link2 className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#B8AEE3]/25 text-xs">
                {metrics.hasPrice && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Общая цена
                    </td>
                    {metrics.rows.map(({ item, totalRub, currencySymbol }) => {
                      const isBest =
                        metrics.minTotalRub !== null &&
                        totalRub !== null &&
                        Math.abs(totalRub - metrics.minTotalRub) < 0.01;
                      return (
                        <td
                          key={item.id}
                          className={`p-3 tabular-nums border-r border-[#B8AEE3]/20 last:border-r-0 ${
                            isBest ? 'bg-emerald-50/75' : ''
                          }`}
                        >
                          {item.price !== null && item.price > 0 ? (
                            <div>
                              <div className="font-semibold text-[#232642]">
                                {formatMoney(item.price, currencySymbol)}
                              </div>
                              {item.currencyCode !== 'RUB' && totalRub !== null && (
                                <div className="text-[11px] text-[#5D6182]">
                                  ≈ {formatMoney(totalRub, '₽')}
                                </div>
                              )}
                              {isBest && (
                                <div className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                                  Дешевле
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#5D6182]/60">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )}

                {metrics.hasUnits && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Единиц
                    </td>
                    {metrics.rows.map(({ item, unitsLabel }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] font-medium tabular-nums border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {unitsLabel || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasUnitPrice && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Цена за ед.
                    </td>
                    {metrics.rows.map(({ item, unitOrig, unitRub, currencySymbol }) => {
                      const isBest =
                        metrics.minUnitRub !== null &&
                        unitRub !== null &&
                        Math.abs(unitRub - metrics.minUnitRub) < 0.001;
                      return (
                        <td
                          key={item.id}
                          className={`p-3 tabular-nums border-r border-[#B8AEE3]/20 last:border-r-0 ${
                            isBest ? 'bg-emerald-50/75' : ''
                          }`}
                        >
                          {unitOrig !== null ? (
                            <div>
                              <div className="font-semibold text-[#232642]">
                                {formatUnitPrice(unitOrig, currencySymbol)}
                              </div>
                              {item.currencyCode !== 'RUB' && unitRub !== null && (
                                <div className="text-[11px] text-[#5D6182]">
                                  ≈ {formatUnitPrice(unitRub, '₽')}
                                </div>
                              )}
                              {isBest && (
                                <div className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                                  Выгоднее за ед.
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#5D6182]/60">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )}

                {metrics.hasSize && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Размер
                    </td>
                    {metrics.rows.map(({ item }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {item.size?.trim() || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasMaterial && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Материал
                    </td>
                    {metrics.rows.map(({ item }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {item.material?.trim() || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasPurpose && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Назначение
                    </td>
                    {metrics.rows.map(({ item }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {item.purpose?.trim() || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasBrand && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Бренд
                    </td>
                    {metrics.rows.map(({ item }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {item.brand?.trim() || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasStore && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Магазин
                    </td>
                    {metrics.rows.map(({ item }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {item.store?.trim() || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasAge && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Возраст
                    </td>
                    {metrics.rows.map(({ item, ageText }) => (
                      <td
                        key={item.id}
                        className="p-3 text-[#232642] border-r border-[#B8AEE3]/20 last:border-r-0"
                      >
                        {ageText || <span className="text-[#5D6182]/60">—</span>}
                      </td>
                    ))}
                  </tr>
                )}

                {metrics.hasRating && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#FEFDF9] p-3 font-semibold text-[#5D6182] border-r border-[#B8AEE3]/30">
                      Оценка
                    </td>
                    {metrics.rows.map(({ item }) => {
                      const isBest =
                        metrics.maxRating !== null &&
                        item.rating !== undefined &&
                        item.rating === metrics.maxRating;
                      return (
                        <td
                          key={item.id}
                          className={`p-3 tabular-nums border-r border-[#B8AEE3]/20 last:border-r-0 ${
                            isBest ? 'bg-amber-50/70' : ''
                          }`}
                        >
                          {item.rating !== undefined && item.rating >= 1 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              <span>{item.rating}</span>
                            </span>
                          ) : (
                            <span className="text-[#5D6182]/60">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Note & Link Modal for Compared Item */}
      {detailsItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setDetailsItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-4 pb-safe space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#232642] leading-snug">
                {detailsItem.title}
              </h3>
              <button
                type="button"
                onClick={() => setDetailsItem(null)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailsItem.note?.trim() && (
              <div className="rounded-xl bg-[#FADCFE]/25 border border-[#B8AEE3]/40 p-3 space-y-1">
                <div className="text-[11px] font-semibold text-[#5D6182] flex items-center gap-1">
                  <StickyNote className="w-3.5 h-3.5 text-[#838BCC]" />
                  <span>Примечание</span>
                </div>
                <p className="text-sm text-[#232642] whitespace-pre-wrap break-words leading-relaxed">
                  {detailsItem.note.trim()}
                </p>
              </div>
            )}

            {detailsLink && (
              <a
                href={detailsLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Открыть ссылку на товар</span>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
