import { BloodPressureEntry } from '../types';

export type PressureReportLang = 'ru' | 'en' | 'th';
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
  maxEntry: BloodPressureEntry | null;
  maxDiaEntry: BloodPressureEntry | null;
  minEntry: BloodPressureEntry | null;
  highThresholdCount: number;
  elevated130Count: number;
  lowCount: number;
  peakDayByReading: DaySummaryStat | null;
  peakDayByAverage: DaySummaryStat | null;
  timeSlots: TimeSlotStat[];
  peakTimeSlot: TimeSlotStat | null;
}

export function getPressureHighScore(
  systolic: number,
  diastolic: number,
  threshold?: Partial<PressureThreshold>
): number {
  const t = resolvePressureThreshold(threshold);
  const isAbove = systolic >= t.sys || diastolic >= t.dia ? 10 : 0;
  return isAbove + systolic / t.sys + diastolic / t.dia;
}

export function getPressureLowScore(systolic: number, diastolic: number): number {
  const isLow = systolic < 90 || diastolic < 60 ? -10 : 0;
  return isLow + systolic / 120 + diastolic / 80;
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
  if (lang === 'th') {
    switch (cat) {
      case 'high2':
        return isCustom ? `>= ${t.sys}/${t.dia}` : 'สูง (ระยะ 2)';
      case 'high1':
        return 'สูง (ระยะ 1)';
      case 'elevated':
        return 'ค่อนข้างสูง';
      case 'low':
        return 'ต่ำ';
      case 'normal':
      default:
        return 'ปกติ';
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
  if (lang === 'th') {
    switch (id) {
      case 'morning':
        return withRange ? 'เช้า (06:00–12:00)' : 'เช้า';
      case 'afternoon':
        return withRange ? 'กลางวัน (12:00–18:00)' : 'กลางวัน';
      case 'evening':
        return withRange ? 'เย็น (18:00–23:00)' : 'เย็น';
      case 'night':
        return withRange ? 'กลางคืน (23:00–06:00)' : 'กลางคืน';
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
    const locale =
      lang === 'en' ? 'en-US' : lang === 'th' ? 'th-TH-u-ca-gregory' : 'ru-RU';
    return new Date(ts).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
    });
  } catch {
    return toLocalDateInput(ts);
  }
}

export function formatBpTime(ts: number): string {
  return toLocalTimeInput(ts);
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
      maxEntry: null,
      maxDiaEntry: null,
      minEntry: null,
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

  let maxEntry = entries[0];
  let maxHighScore = getPressureHighScore(
    entries[0].systolic,
    entries[0].diastolic,
    resolvedThreshold
  );
  let maxDiaEntry = entries[0];
  let minEntry = entries[0];
  let minLowScore = getPressureLowScore(entries[0].systolic, entries[0].diastolic);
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

    const highScore = getPressureHighScore(e.systolic, e.diastolic, resolvedThreshold);
    if (
      highScore > maxHighScore ||
      (highScore === maxHighScore && e.systolic + e.diastolic > maxEntry.systolic + maxEntry.diastolic)
    ) {
      maxEntry = e;
      maxHighScore = highScore;
    }
    if (
      e.diastolic > maxDiaEntry.diastolic ||
      (e.diastolic === maxDiaEntry.diastolic && e.systolic > maxDiaEntry.systolic)
    ) {
      maxDiaEntry = e;
    }
    const lowScore = getPressureLowScore(e.systolic, e.diastolic);
    if (
      lowScore < minLowScore ||
      (lowScore === minLowScore && e.systolic + e.diastolic < minEntry.systolic + minEntry.diastolic)
    ) {
      minEntry = e;
      minLowScore = lowScore;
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
    let peakScore = getPressureHighScore(
      list[0].systolic,
      list[0].diastolic,
      resolvedThreshold
    );
    for (const item of list) {
      dSumSys += item.systolic;
      dSumDia += item.diastolic;
      const itemScore = getPressureHighScore(
        item.systolic,
        item.diastolic,
        resolvedThreshold
      );
      if (
        itemScore > peakScore ||
        (itemScore === peakScore && item.systolic + item.diastolic > peak.systolic + peak.diastolic)
      ) {
        peak = item;
        peakScore = itemScore;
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
  let peakDayByReadingScore = -Infinity;
  let peakDayByAverage: DaySummaryStat | null = null;
  let peakDayByAverageScore = -Infinity;

  for (const ds of dayStats) {
    const readScore = getPressureHighScore(ds.maxSys, ds.maxDia, resolvedThreshold);
    if (
      !peakDayByReading ||
      readScore > peakDayByReadingScore ||
      (readScore === peakDayByReadingScore &&
        ds.maxSys + ds.maxDia > peakDayByReading.maxSys + peakDayByReading.maxDia)
    ) {
      peakDayByReading = ds;
      peakDayByReadingScore = readScore;
    }
    const avgScore = getPressureHighScore(ds.avgSys, ds.avgDia, resolvedThreshold);
    if (
      !peakDayByAverage ||
      avgScore > peakDayByAverageScore ||
      (avgScore === peakDayByAverageScore &&
        ds.avgSys + ds.avgDia > peakDayByAverage.avgSys + peakDayByAverage.avgDia)
    ) {
      peakDayByAverage = ds;
      peakDayByAverageScore = avgScore;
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
    let slotPeak = list[0];
    let slotPeakScore = getPressureHighScore(
      list[0].systolic,
      list[0].diastolic,
      resolvedThreshold
    );
    for (const item of list) {
      sSys += item.systolic;
      sDia += item.diastolic;
      const itemScore = getPressureHighScore(
        item.systolic,
        item.diastolic,
        resolvedThreshold
      );
      if (
        itemScore > slotPeakScore ||
        (itemScore === slotPeakScore &&
          item.systolic + item.diastolic > slotPeak.systolic + slotPeak.diastolic)
      ) {
        slotPeak = item;
        slotPeakScore = itemScore;
      }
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
      maxSys: slotPeak.systolic,
      maxDia: slotPeak.diastolic,
    });
  }

  let peakTimeSlot: TimeSlotStat | null = null;
  let peakTimeSlotScore = -Infinity;
  for (const ts of timeSlots) {
    const score = getPressureHighScore(ts.avgSys, ts.avgDia, resolvedThreshold);
    if (
      !peakTimeSlot ||
      score > peakTimeSlotScore ||
      (score === peakTimeSlotScore &&
        ts.avgSys + ts.avgDia > peakTimeSlot.avgSys + peakTimeSlot.avgDia)
    ) {
      peakTimeSlot = ts;
      peakTimeSlotScore = score;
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
    maxEntry,
    maxDiaEntry,
    minEntry,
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
  const isTh = lang === 'th';
  const t = analytics.threshold;
  const items: PressureInsightItem[] = [];

  if (analytics.maxEntry) {
    const peak = analytics.maxEntry;
    const slotLabel = getTimeSlotLabel(getTimeSlotId(peak.measuredAt), lang);
    const peakDate = formatBpDate(peak.measuredAt, lang, false);
    const peakTime = formatBpTime(peak.measuredAt);
    const isHigh = peak.systolic >= t.sys || peak.diastolic >= t.dia;

    items.push({
      id: 'peak',
      label: isEn ? 'Maximum' : isTh ? 'ค่าสูงสุด' : 'Максимум',
      value: `${peak.systolic}/${peak.diastolic}`,
      detail: `${peakDate}, ${peakTime} · ${slotLabel}`,
      tone: isHigh ? 'alert' : 'accent',
    });
  }

  if (analytics.minEntry) {
    const low = analytics.minEntry;
    const slotLabel = getTimeSlotLabel(getTimeSlotId(low.measuredAt), lang);
    const lowDate = formatBpDate(low.measuredAt, lang, false);
    const lowTime = formatBpTime(low.measuredAt);

    items.push({
      id: 'min',
      label: isEn ? 'Minimum' : isTh ? 'ค่าต่ำสุด' : 'Минимум',
      value: `${low.systolic}/${low.diastolic}`,
      detail: `${lowDate}, ${lowTime} · ${slotLabel}`,
      tone: 'neutral',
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
        : isTh
          ? useAvg
            ? 'วันที่ค่าเฉลี่ยสูงสุด'
            : 'วันที่ค่าสูงสุด'
          : useAvg
            ? 'Пиковый день (ср.)'
            : 'Пиковый день',
      value: `${sysVal}/${diaVal}`,
      detail: isEn
        ? `${formatBpDate(peakDay.dateTs, 'en', false)} · ${peakDay.count}x`
        : isTh
          ? `${formatBpDate(peakDay.dateTs, 'th', false)} · ${peakDay.count} ครั้ง`
          : `${formatBpDate(peakDay.dateTs, 'ru', false)} · ${peakDay.count} изм.`,
      tone: isHigh ? 'alert' : 'neutral',
    });
  }

  if (analytics.peakTimeSlot) {
    const pt = analytics.peakTimeSlot;
    const isHigh = pt.avgSys >= t.sys || pt.avgDia >= t.dia;
    items.push({
      id: 'peak_time',
      label: isEn
        ? 'Peak time of day'
        : isTh
          ? 'ช่วงเวลาที่สูงที่สุด'
          : 'Пиковое время',
      value: `${getTimeSlotLabel(pt.id, lang)} · ${pt.avgSys}/${pt.avgDia}`,
      detail: isEn
        ? `max ${pt.maxSys}/${pt.maxDia} · ${pt.count}x`
        : isTh
          ? `สูงสุด ${pt.maxSys}/${pt.maxDia} · ${pt.count} ครั้ง`
          : `макс. ${pt.maxSys}/${pt.maxDia} · ${pt.count} изм.`,
      tone: isHigh ? 'alert' : 'accent',
    });
  }

  const pctHigh = Math.round((analytics.highThresholdCount / analytics.count) * 100);
  const thrLabel = `${t.sys}/${t.dia}`;

  items.push({
    id: 'thresholds',
    label: isEn
      ? `Above ${thrLabel}`
      : isTh
        ? `เกิน ${thrLabel}`
        : `Выше ${thrLabel}`,
    value: isEn
      ? `${analytics.highThresholdCount} of ${analytics.count} (${pctHigh}%)`
      : isTh
        ? `${analytics.highThresholdCount} จาก ${analytics.count} ครั้ง (${pctHigh}%)`
        : `${analytics.highThresholdCount} из ${analytics.count} (${pctHigh}%)`,
    detail:
      analytics.highThresholdCount === 0
        ? analytics.lowCount > 0
          ? `< 90/60: ${analytics.lowCount}`
          : isEn
            ? `All < ${thrLabel}`
            : isTh
              ? `ทั้งหมด < ${thrLabel}`
              : `Все ниже ${thrLabel}`
        : analytics.lowCount > 0
          ? `< 90/60: ${analytics.lowCount}`
          : undefined,
    tone: analytics.highThresholdCount > 0 ? 'alert' : 'neutral',
  });

  if (analytics.avgPulse !== null && analytics.minPulse !== null && analytics.maxPulse !== null) {
    items.push({
      id: 'pulse',
      label: isEn ? 'Pulse (avg)' : isTh ? 'ชีพจร (เฉลี่ย)' : 'Пульс (ср.)',
      value: isEn
        ? `${analytics.avgPulse} bpm`
        : isTh
          ? `${analytics.avgPulse} ครั้ง/นาที`
          : `${analytics.avgPulse} уд/мин`,
      detail:
        analytics.minPulse !== analytics.maxPulse
          ? isEn
            ? `min ${analytics.minPulse} · max ${analytics.maxPulse}`
            : isTh
              ? `ต่ำสุด ${analytics.minPulse} · สูงสุด ${analytics.maxPulse}`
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

