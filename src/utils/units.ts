export function parseUnitCount(raw?: string): number | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/,/g, '.');
  const match = normalized.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  if (Number.isNaN(num) || num <= 0) return null;
  return num;
}

export function calculateUnitPrice(price: number | null, unitsRaw?: string): number | null {
  if (price === null || Number.isNaN(price) || price <= 0) return null;
  const units = parseUnitCount(unitsRaw);
  if (!units || units <= 0) return null;
  return price / units;
}

export function formatUnitPrice(amount: number, symbol: string): string {
  const abs = Math.abs(amount);
  let maximumFractionDigits = 2;
  if (abs >= 100 && Math.abs(amount - Math.round(amount)) < 0.01) {
    maximumFractionDigits = 0;
  } else if (abs >= 100) {
    maximumFractionDigits = 1;
  }
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(amount);
  return `${formatted} ${symbol}/ед`;
}

export function formatCompactUnits(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return /^\d+([.,]\d+)?$/.test(trimmed) ? `${trimmed} ед` : trimmed;
}

export function formatThumbnailUnits(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/\s*ед\.?$/i, '').trim();
  return cleaned || null;
}
