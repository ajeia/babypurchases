export interface AgePreset {
  months: number;
  label: string;
}

export const AGE_PRESETS: AgePreset[] = [
  { months: 3, label: '0-3 мес' },
  { months: 3, label: '1-3 мес' },
  { months: 6, label: '3-6 мес' },
  { months: 9, label: '6-9 мес' },
  { months: 12, label: 'до 1 года' },
  { months: 18, label: 'до 1.5 лет' },
  { months: 24, label: 'до 2 лет' },
  { months: 36, label: 'до 3 лет' },
];

export function formatAgeLimit(months: number | null, customLabel?: string): string {
  const trimmedLabel = customLabel?.trim();
  if (trimmedLabel) return trimmedLabel;
  if (months === null || Number.isNaN(months) || months <= 0) return '';
  if (months < 12) {
    return `до ${months} мес`;
  }
  if (months === 12) return 'до 1 года';
  if (months === 18) return 'до 1.5 лет';
  const years = months / 12;
  if (Number.isInteger(years)) {
    if (years === 1) return 'до 1 года';
    return `до ${years} лет`;
  }
  const rounded = Math.round(years * 10) / 10;
  return `до ${String(rounded).replace('.', ',')} лет`;
}

/**
 * Parses flexible age strings like "1-3 мес", "0-6", "1.5 года", "12" into
 * an upper-bound months number (for filtering/sorting) and clean display label.
 */
export function parseAgeInput(raw: string): {
  ageMonths: number | null;
  ageLabel?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { ageMonths: null, ageLabel: undefined };

  const normalized = trimmed.replace(/,/g, '.');
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  const lastNum = matches && matches.length > 0 ? Number(matches[matches.length - 1]) : NaN;

  const isYears = /год|лет/i.test(trimmed);
  let months: number | null = null;
  if (!Number.isNaN(lastNum) && lastNum > 0) {
    months = Math.round(isYears ? lastNum * 12 : lastNum);
  }

  const hasUnit = /мес|год|лет|нед|дн/i.test(trimmed);
  const label = hasUnit ? trimmed : `${trimmed} мес`;

  return { ageMonths: months, ageLabel: label };
}
