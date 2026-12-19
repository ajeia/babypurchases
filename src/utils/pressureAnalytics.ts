import { BloodPressureEntry } from '../types';

export type PressureReportLang = 'ru' | 'en';
export type PressureCategory = 'low' | 'normal' | 'elevated' | 'high1' | 'high2';
export type TimeSlotId = 'morning' | 'afternoon' | 'evening' | 'night';

export interface TimeSlotStat {
  id: TimeSlotId;
  count: number;
  avgSys: number;
  avgDia: number;
  avgPulse: number | null;
  maxSys: number;
  maxDia: number;
}

export interface DaySummaryStat {
  dateKey: string;
  dateTs: number;
  count: number;
  avgSys: number;
  avgDia: number;
  maxSys: number;
  maxDia: number;
  peakEntry: BloodPressureEntry;
}

export interface PressureThreshold {
  sys: number;
  dia: number;
}

export const DEFAULT_PRESSURE_THRESHOLD: PressureThreshold = {
  sys: 140,
  dia: 90,
};

export function resolvePressureThreshold(
  threshold?: Partial<PressureThreshold>
): PressureThreshold {
  const sys =
    typeof threshold?.sys === 'number' &&
    Number.isFinite(threshold.sys) &&
    threshold.sys >= 90 &&
    threshold.sys <= 220
      ? Math.round(threshold.sys)
      : DEFAULT_PRESSURE_THRESHOLD.sys;
  const dia =
    typeof threshold?.dia === 'number' &&
    Number.isFinite(threshold.dia) &&
    threshold.dia >= 50 &&
    threshold.dia <= 150
      ? Math.round(threshold.dia)
      : DEFAULT_PRESSURE_THRESHOLD.dia;
  if (sys <= dia) return { ...DEFAULT_PRESSURE_THRESHOLD };
  return { sys, dia };
}

export interface PressureAnalytics {
  count: number;
  threshold: PressureThreshold;
  avgSys: number;
  avgDia: number;
  avgPulse: number | null;
  minPulse: number | null;
  maxPulse: number | null;
  maxSysEntry: BloodPressureEntry | null;
  maxDiaEntry: BloodPressureEntry | null;
  minSysEntry: BloodPressureEntry | null;
  highThresholdCount: number;
  elevated130Count: number;
  lowCount: number;
  peakDayByReading: DaySummaryStat | null;
  peakDayByAverage: DaySummaryStat | null;
  timeSlots: TimeSlotStat[];
  peakTimeSlot: TimeSlotStat | null;
}

export function isPressureAboveThreshold(
  systolic: number,
  diastolic: number,
  threshold?: Partial<PressureThreshold>
): boolean {
  const t = resolvePressureThreshold(threshold);
  return systolic >= t.sys || diastolic >= t.dia;
}

export function classifyPressure(
  systolic: number,
  diastolic: number,
  threshold?: Partial<PressureThreshold>
): PressureCategory {
  const t = resolvePressureThreshold(threshold);
  if (systolic >= t.sys || diastolic >= t.dia) return 'high2';
  if (systolic >= 130 || diastolic >= 80) return 'high1';
  if (systolic >= 120 && diastolic < 80) return 'elevated';
  if (systolic < 90 || diastolic < 60) return 'low';
  return 'normal';
}

export function getPressureCategoryLabel(
  cat: PressureCategory,
  lang: PressureReportLang = 'ru',
  threshold?: Partial<PressureThreshold>
): string {
  const t = resolvePressureThreshold(threshold);
  const isCustom =
    t.sys !== DEFAULT_PRESSURE_THRESHOLD.sys ||
    t.dia !== DEFAULT_PRESSURE_THRESHOLD.dia;

  if (lang === 'en') {
    switch (cat) {
      case 'high2':
        return isCustom ? `>= ${t.sys}/${t.dia}` : 'High (Stage 2)';
      case 'high1':
        return 'High (Stage 1)';
      case 'elevated':
        return 'Elevated';
      case 'low':
        return 'Low';
      case 'normal':
      default:
        return 'Normal';
    }
  }
  switch (cat) {
    case 'high2':
      return isCustom ? `Выше ${t.sys}/${t.dia}` : 'Высокое (II)';
    case 'high1':
      return 'Высокое (I)';
    case 'elevated':
      return 'Повышенное';
    case 'low':
      return 'Пониженное';
    case 'normal':
    default:
      return 'Норма';
  }
}

export function getTimeSlotId(ts: number): TimeSlotId {
  const hour = new Date(ts).getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

export function getTimeSlotHours(id: TimeSlotId): string {
  switch (id) {
    case 'morning':
      return '06–12';
    case 'afternoon':
      return '12–18';
    case 'evening':
      return '18–23';
    case 'night':
      return '23–06';
  }
}

export function getTimeSlotLabel(
  id: TimeSlotId,
  lang: PressureReportLang = 'ru',
  withRange = false
): string {
  if (lang === 'en') {
    switch (id) {
      case 'morning':
        return withRange ? 'Morning (06:00–12:00)' : 'Morning';
      case 'afternoon':
        return withRange ? 'Afternoon (12:00–18:00)' : 'Afternoon';
      case 'evening':
        return withRange ? 'Evening (18:00–23:00)' : 'Evening';
      case 'night':
        return withRange ? 'Night (23:00–06:00)' : 'Night';
    }
  }
  switch (id) {
    case 'morning':
      return withRange ? 'Утро (06:00–12:00)' : 'Утро';
    case 'afternoon':
      return withRange ? 'День (12:00–18:00)' : 'День';
    case 'evening':
      return withRange ? 'Вечер (18:00–23:00)' : 'Вечер';
    case 'night':
      return withRange ? 'Ночь (23:00–06:00)' : 'Ночь';
  }
}

export function toLocalDateInput(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalTimeInput(ts: number): string {
  const d = new Date(ts);
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

export function parseLocalDateTimeInputs(dateStr: string, timeStr: string): number {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  const [hh, mm] = (timeStr || '00:00').split(':').map((n) => Number(n));
  if (!y || !m || !d) return Date.now();
  const dt = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0);
  const ms = dt.getTime();
  return Number.isNaN(ms) ? Date.now() : ms;
}

export function formatBpDate(ts: number, lang: PressureReportLang = 'ru', withYear = true): string {
  try {
    return new Date(ts).toLocaleDateString(lang === 'en' ? 'en-US' : 'ru-RU', {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
    });
  } catch {
    return toLocalDateInput(ts);
  }
}

export function formatBpTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return toLocalTimeInput(ts);
  }
}

export function formatBpDateTime(
  ts: number,
  lang: PressureReportLang = 'ru',
  withYear = true
): string {
  return `${formatBpDate(ts, lang, withYear)}, ${formatBpTime(ts)}`;
}

export function analyzeBloodPressure(
  entries: BloodPressureEntry[],
  threshold?: Partial<PressureThreshold>
): PressureAnalytics {
  const resolvedThreshold = resolvePressureThreshold(threshold);
  if (entries.length === 0) {
    return {
      count: 0,
      threshold: resolvedThreshold,
      avgSys: 0,
      avgDia: 0,
      avgPulse: null,
      minPulse: null,
      maxPulse: null,
      maxSysEntry: null,
      maxDiaEntry: null,
      minSysEntry: null,
      highThresholdCount: 0,
      elevated130Count: 0,
      lowCount: 0,
      peakDayByReading: null,
      peakDayByAverage: null,
      timeSlots: [],
      peakTimeSlot: null,
    };
  }

  let sumSys = 0;
  let sumDia = 0;
  let sumPulse = 0;
  let pulseCount = 0;
  let minPulse: number | null = null;
  let maxPulse: number | null = null;

  let maxSysEntry = entries[0];
  let maxDiaEntry = entries[0];
  let minSysEntry = entries[0];
  let highThresholdCount = 0;
  let elevated130Count = 0;
  let lowCount = 0;

  const dayMap = new Map<string, BloodPressureEntry[]>();
  const slotMap = new Map<TimeSlotId, BloodPressureEntry[]>();

  for (const e of entries) {
    sumSys += e.systolic;
    sumDia += e.diastolic;

    if (e.pulse !== null && e.pulse !== undefined && e.pulse > 0) {
      sumPulse += e.pulse;
      pulseCount += 1;
      minPulse = minPulse === null ? e.pulse : Math.min(minPulse, e.pulse);
      maxPulse = maxPulse === null ? e.pulse : Math.max(maxPulse, e.pulse);
    }

    if (
      e.systolic > maxSysEntry.systolic ||
      (e.systolic === maxSysEntry.systolic && e.diastolic > maxSysEntry.diastolic)
    ) {
      maxSysEntry = e;
    }
    if (
      e.diastolic > maxDiaEntry.diastolic ||
      (e.diastolic === maxDiaEntry.diastolic && e.systolic > maxDiaEntry.systolic)
    ) {
      maxDiaEntry = e;
    }
    if (
      e.systolic < minSysEntry.systolic ||
      (e.systolic === minSysEntry.systolic && e.diastolic < minSysEntry.diastolic)
    ) {
      minSysEntry = e;
    }

    if (e.systolic >= resolvedThreshold.sys || e.diastolic >= resolvedThreshold.dia) {
      highThresholdCount += 1;
    }
    if (e.systolic >= 130 || e.diastolic >= 80) {
      elevated130Count += 1;
    }
    if (e.systolic < 90 || e.diastolic < 60) {
      lowCount += 1;
    }

    const dk = toLocalDateInput(e.measuredAt);
    const dayArr = dayMap.get(dk) ?? [];
    dayArr.push(e);
    dayMap.set(dk, dayArr);

    const slotId = getTimeSlotId(e.measuredAt);
    const slotArr = slotMap.get(slotId) ?? [];
    slotArr.push(e);
    slotMap.set(slotId, slotArr);
  }

  const dayStats: DaySummaryStat[] = [];
  for (const [dateKey, list] of dayMap.entries()) {
    let dSumSys = 0;
    let dSumDia = 0;
    let peak = list[0];
    for (const item of list) {
      dSumSys += item.systolic;
      dSumDia += item.diastolic;
      if (
        item.systolic > peak.systolic ||
        (item.systolic === peak.systolic && item.diastolic > peak.diastolic)
      ) {
        peak = item;
      }
    }
    dayStats.push({
      dateKey,
      dateTs: list[0].measuredAt,
      count: list.length,
      avgSys: Math.round(dSumSys / list.length),
      avgDia: Math.round(dSumDia / list.length),
      maxSys: peak.systolic,
      maxDia: peak.diastolic,
      peakEntry: peak,
    });
  }

  let peakDayByReading: DaySummaryStat | null = null;
  let peakDayByAverage: DaySummaryStat | null = null;

  for (const ds of dayStats) {
    if (
      !peakDayByReading ||
      ds.maxSys > peakDayByReading.maxSys ||
      (ds.maxSys === peakDayByReading.maxSys && ds.maxDia > peakDayByReading.maxDia)
    ) {
      peakDayByReading = ds;
    }
    if (
      !peakDayByAverage ||
      ds.avgSys > peakDayByAverage.avgSys ||
      (ds.avgSys === peakDayByAverage.avgSys && ds.avgDia > peakDayByAverage.avgDia)
    ) {
      peakDayByAverage = ds;
    }
  }

  const slotOrder: TimeSlotId[] = ['morning', 'afternoon', 'evening', 'night'];
  const timeSlots: TimeSlotStat[] = [];
  for (const slotId of slotOrder) {
    const list = slotMap.get(slotId);
    if (!list || list.length === 0) continue;
    let sSys = 0;
    let sDia = 0;
    let sPulse = 0;
    let pCnt = 0;
    let mSys = 0;
    let mDia = 0;
    for (const item of list) {
      sSys += item.systolic;
      sDia += item.diastolic;
      mSys = Math.max(mSys, item.systolic);
      mDia = Math.max(mDia, item.diastolic);
      if (item.pulse !== null && item.pulse !== undefined && item.pulse > 0) {
        sPulse += item.pulse;
        pCnt += 1;
      }
    }
    timeSlots.push({
      id: slotId,
      count: list.length,
      avgSys: Math.round(sSys / list.length),
      avgDia: Math.round(sDia / list.length),
      avgPulse: pCnt > 0 ? Math.round(sPulse / pCnt) : null,
      maxSys: mSys,
      maxDia: mDia,
    });
  }

  let peakTimeSlot: TimeSlotStat | null = null;
  for (const ts of timeSlots) {
    if (
      !peakTimeSlot ||
      ts.avgSys > peakTimeSlot.avgSys ||
      (ts.avgSys === peakTimeSlot.avgSys && ts.avgDia > peakTimeSlot.avgDia)
    ) {
      peakTimeSlot = ts;
    }
  }

  return {
    count: entries.length,
    threshold: resolvedThreshold,
    avgSys: Math.round(sumSys / entries.length),
    avgDia: Math.round(sumDia / entries.length),
    avgPulse: pulseCount > 0 ? Math.round(sumPulse / pulseCount) : null,
    minPulse,
    maxPulse,
    maxSysEntry,
    maxDiaEntry,
    minSysEntry,
    highThresholdCount,
    elevated130Count,
    lowCount,
    peakDayByReading,
    peakDayByAverage,
    timeSlots,
    peakTimeSlot,
  };
}

export interface PressureInsightItem {
  id: string;
  label: string;
  value: string;
  detail?: string;
  tone?: 'alert' | 'accent' | 'neutral';
}

export function buildPressureInsights(
  analytics: PressureAnalytics,
  lang: PressureReportLang = 'ru'
): PressureInsightItem[] {
  if (analytics.count === 0) return [];
  const isEn = lang === 'en';
  const t = analytics.threshold;
  const items: PressureInsightItem[] = [];

  if (analytics.maxSysEntry) {
    const peak = analytics.maxSysEntry;
    const slotLabel = getTimeSlotLabel(getTimeSlotId(peak.measuredAt), lang);
    const peakDate = formatBpDate(peak.measuredAt, lang, false);
    const peakTime = formatBpTime(peak.measuredAt);
    const isHigh = peak.systolic >= t.sys || peak.diastolic >= t.dia;

    items.push({
      id: 'peak',
      label: isEn ? 'Peak reading' : 'Макс. пик',
      value: `${peak.systolic}/${peak.diastolic}`,
      detail: `${peakDate}, ${peakTime} · ${slotLabel}`,
      tone: isHigh ? 'alert' : 'accent',
    });
  }

  const peakDay =
    analytics.peakDayByAverage && analytics.peakDayByAverage.count >= 2
      ? analytics.peakDayByAverage
      : analytics.peakDayByReading;

  if (peakDay) {
    const useAvg = peakDay.count >= 2;
    const sysVal = useAvg ? peakDay.avgSys : peakDay.maxSys;
    const diaVal = useAvg ? peakDay.avgDia : peakDay.maxDia;
    const isHigh = sysVal >= t.sys || diaVal >= t.dia;
    items.push({
      id: 'peak_day',
      label: isEn
        ? useAvg
          ? 'Peak day (avg)'
          : 'Peak day'
        : useAvg
          ? 'Пиковый день (ср.)'
          : 'Пиковый день',
      value: `${sysVal}/${diaVal}`,
      detail: isEn
        ? `${formatBpDate(peakDay.dateTs, 'en', false)} · ${peakDay.count}x`
        : `${formatBpDate(peakDay.dateTs, 'ru', false)} · ${peakDay.count} изм.`,
      tone: isHigh ? 'alert' : 'neutral',
    });
  }

  if (analytics.peakTimeSlot) {
    const pt = analytics.peakTimeSlot;
    const isHigh = pt.avgSys >= t.sys || pt.avgDia >= t.dia;
    items.push({
      id: 'peak_time',
      label: isEn ? 'Peak time of day' : 'Пиковое время',
      value: `${getTimeSlotLabel(pt.id, lang)} · ${pt.avgSys}/${pt.avgDia}`,
      detail: isEn
        ? `max ${pt.maxSys}/${pt.maxDia} · ${pt.count}x`
        : `макс. ${pt.maxSys}/${pt.maxDia} · ${pt.count} изм.`,
      tone: isHigh ? 'alert' : 'accent',
    });
  }

  const pctHigh = Math.round((analytics.highThresholdCount / analytics.count) * 100);
  const thrLabel = `${t.sys}/${t.dia}`;

  items.push({
    id: 'thresholds',
    label: isEn ? `Above ${thrLabel}` : `Выше ${thrLabel}`,
    value: isEn
      ? `${analytics.highThresholdCount} of ${analytics.count} (${pctHigh}%)`
      : `${analytics.highThresholdCount} из ${analytics.count} (${pctHigh}%)`,
    detail:
      analytics.highThresholdCount === 0
        ? analytics.lowCount > 0
          ? `< 90/60: ${analytics.lowCount}`
          : isEn
            ? `All < ${thrLabel}`
            : `Все ниже ${thrLabel}`
        : analytics.lowCount > 0
          ? `< 90/60: ${analytics.lowCount}`
          : undefined,
    tone: analytics.highThresholdCount > 0 ? 'alert' : 'neutral',
  });

  if (analytics.avgPulse !== null && analytics.minPulse !== null && analytics.maxPulse !== null) {
    items.push({
      id: 'pulse',
      label: isEn ? 'Pulse (avg)' : 'Пульс (ср.)',
      value: isEn ? `${analytics.avgPulse} bpm` : `${analytics.avgPulse} уд/мин`,
      detail:
        analytics.minPulse !== analytics.maxPulse
          ? isEn
            ? `min ${analytics.minPulse} · max ${analytics.maxPulse}`
            : `мин. ${analytics.minPulse} · макс. ${analytics.maxPulse}`
          : undefined,
      tone: 'neutral',
    });
  }

  return items;
}

export function buildPressureConclusions(
  analytics: PressureAnalytics,
  lang: PressureReportLang = 'ru'
): string[] {
  return buildPressureInsights(analytics, lang).map((item) =>
    item.detail ? `${item.label}: ${item.value} (${item.detail})` : `${item.label}: ${item.value}`
  );
}

