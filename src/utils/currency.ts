import { Currency } from '../types';

export function convertToRub(
  amount: number | null,
  currencyCode: string,
  currencies: Currency[]
): number | null {
  if (amount === null || Number.isNaN(amount)) return null;
  if (currencyCode === 'RUB') return amount;
  const currency = currencies.find((c) => c.code === currencyCode);
  if (!currency) return amount;
  return amount * currency.rateToRub;
}

export function convertFromRub(
  rubAmount: number | null,
  targetCode: string,
  currencies: Currency[]
): number | null {
  if (rubAmount === null || Number.isNaN(rubAmount)) return null;
  if (targetCode === 'RUB') return rubAmount;
  const target = currencies.find((c) => c.code === targetCode);
  if (!target || target.rateToRub <= 0) return null;
  return rubAmount / target.rateToRub;
}

export function getSecondaryConversion(
  amount: number | null,
  currencyCode: string,
  currencies: Currency[],
  secondaryForRubCode: string
): { amount: number; currency: Currency } | null {
  if (amount === null || Number.isNaN(amount) || amount <= 0) return null;

  if (currencyCode !== 'RUB') {
    const rubCurrency = currencies.find((c) => c.code === 'RUB') ?? {
      code: 'RUB',
      symbol: '₽',
      name: 'Рубль',
      rateToRub: 1,
      isBase: true,
    };
    const rubAmount = convertToRub(amount, currencyCode, currencies);
    if (rubAmount === null) return null;
    return { amount: rubAmount, currency: rubCurrency };
  }

  const target =
    currencies.find((c) => c.code === secondaryForRubCode) ??
    currencies.find((c) => c.code === 'THB') ??
    currencies.find((c) => c.code !== 'RUB');

  if (!target || target.rateToRub <= 0) return null;
  const converted = convertFromRub(amount, target.code, currencies);
  if (converted === null) return null;
  return { amount: converted, currency: target };
}

export function formatMoney(amount: number, symbol: string): string {
  const abs = Math.abs(amount);
  let maximumFractionDigits = 0;
  if (abs > 0 && abs < 10) {
    maximumFractionDigits = 2;
  } else if (abs >= 10 && abs < 100 && Math.abs(amount - Math.round(amount)) > 0.01) {
    maximumFractionDigits = 1;
  }

  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(amount);

  return `${formatted} ${symbol}`;
}
