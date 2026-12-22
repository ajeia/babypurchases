import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  FileText,
  HeartPulse,
  Pencil,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { BloodPressureEntry } from '../types';
import { useBackLayer } from '../utils/backNavigation';
import {
  buildBloodPressurePdfBytes,
  shareOrDownloadBinaryFile,
} from '../utils/exportLists';
import {
  analyzeBloodPressure,
  buildPressureInsights,
  classifyPressure,
  formatBpDate,
  formatBpDateTime,
  getPressureCategoryLabel,
  getTimeSlotHours,
  getTimeSlotLabel,
  parseLocalDateTimeInputs,
  PressureCategory,
  PressureReportLang,
  resolvePressureThreshold,
  toLocalDateInput,
  toLocalTimeInput,
} from '../utils/pressureAnalytics';

interface BloodPressureViewProps {
  entries: BloodPressureEntry[];
  thresholdSys: number;
  thresholdDia: number;
  onUpdateThreshold: (sys: number, dia: number) => Promise<void>;
  onBack?: () => void;
  onSaveEntry: (
    entry: Omit<BloodPressureEntry, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

type PeriodFilter = '7d' | '14d' | '30d' | 'all';
type PdfPeriodFilter = 'all' | '7d' | '14d' | '30d' | 'custom';

function getCategoryTextClass(cat: PressureCategory): string {
  switch (cat) {
    case 'high2':
      return 'text-[#DC2626]';
    case 'high1':
      return 'text-[#D97706]';
    case 'elevated':
      return 'text-[#838BCC]';
    case 'low':
      return 'text-[#4E88B8]';
    case 'normal':
    default:
      return 'text-[#232642]';
  }
}

const PERIOD_FULL_LABELS: Record<PeriodFilter, string> = {
  '7d': 'За 7 дней',
  '14d': 'За 14 дней',
  '30d': 'За 30 дней',
  all: 'За всё время',
};

export const BloodPressureView: React.FC<BloodPressureViewProps> = ({
  entries,
  thresholdSys,
  thresholdDia,
  onUpdateThreshold,
  onBack,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const threshold = useMemo(
    () => resolvePressureThreshold({ sys: thresholdSys, dia: thresholdDia }),
    [thresholdSys, thresholdDia]
  );

  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [selectedChartId, setSelectedChartId] = useState<string | null>(null);

  // Phantom quick-entry row state
  const [quickSys, setQuickSys] = useState('');
  const [quickDia, setQuickDia] = useState('');
  const [quickPulse, setQuickPulse] = useState('');
  const [quickArm, setQuickArm] = useState<'' | 'left' | 'right'>('');
  const [quickShowMeta, setQuickShowMeta] = useState(false);
  const [quickTimeTouched, setQuickTimeTouched] = useState(false);
  const [quickDate, setQuickDate] = useState(() => toLocalDateInput(Date.now()));
  const [quickTime, setQuickTime] = useState(() => toLocalTimeInput(Date.now()));
  const [quickNote, setQuickNote] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const quickSysRef = useRef<HTMLInputElement>(null);
  const quickDiaRef = useRef<HTMLInputElement>(null);
  const quickPulseRef = useRef<HTMLInputElement>(null);

  // Edit modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<BloodPressureEntry | null>(null);
  const [dateStr, setDateStr] = useState(() => toLocalDateInput(Date.now()));
  const [timeStr, setTimeStr] = useState(() => toLocalTimeInput(Date.now()));
  const [systolicStr, setSystolicStr] = useState('');
  const [diastolicStr, setDiastolicStr] = useState('');
  const [pulseStr, setPulseStr] = useState('');
  const [arm, setArm] = useState<'' | 'left' | 'right'>('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const modalDiaRef = useRef<HTMLInputElement>(null);

  // Insights modal state
  const [isInsightsOpen, setIsInsightsOpen] = useState(false);

  // Custom threshold modal state
  const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
  const [thrSysStr, setThrSysStr] = useState(String(threshold.sys));
  const [thrDiaStr, setThrDiaStr] = useState(String(threshold.dia));
  const [thrError, setThrError] = useState<string | null>(null);
  const thrDiaRef = useRef<HTMLInputElement>(null);

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<BloodPressureEntry | null>(null);

  // PDF Export modal
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfLang, setPdfLang] = useState<PressureReportLang>('ru');
  const [pdfPeriod, setPdfPeriod] = useState<PdfPeriodFilter>('all');
  const [pdfFromDate, setPdfFromDate] = useState('');
  const [pdfToDate, setPdfToDate] = useState(() => toLocalDateInput(Date.now()));
  const [pdfPatientName, setPdfPatientName] = useState('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);

  useBackLayer(isEditorOpen, () => setIsEditorOpen(false));
  useBackLayer(isInsightsOpen, () => setIsInsightsOpen(false));
  useBackLayer(isThresholdModalOpen, () => setIsThresholdModalOpen(false));
  useBackLayer(Boolean(pendingDelete), () => setPendingDelete(null));
  useBackLayer(isPdfModalOpen, () => setIsPdfModalOpen(false));

  const sortedDesc = useMemo(
    () => [...entries].sort((a, b) => b.measuredAt - a.measuredAt),
    [entries]
  );

  const filteredDesc = useMemo(() => {
    if (period === 'all') return sortedDesc;
    const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return sortedDesc.filter((e) => e.measuredAt >= cutoff);
  }, [sortedDesc, period]);

  const filteredAsc = useMemo(() => [...filteredDesc].reverse(), [filteredDesc]);

  const analytics = useMemo(
    () => analyzeBloodPressure(filteredAsc, threshold),
    [filteredAsc, threshold]
  );
  const insights = useMemo(
    () => buildPressureInsights(analytics, 'ru'),
    [analytics]
  );

  const pdfEntries = useMemo(() => {
    if (pdfPeriod === 'all') return sortedDesc;
    if (pdfPeriod === '7d' || pdfPeriod === '14d' || pdfPeriod === '30d') {
      const days = pdfPeriod === '7d' ? 7 : pdfPeriod === '14d' ? 14 : 30;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      return sortedDesc.filter((e) => e.measuredAt >= cutoff);
    }
    const startTs = pdfFromDate
      ? parseLocalDateTimeInputs(pdfFromDate, '00:00')
      : Number.NEGATIVE_INFINITY;
    const endTs = pdfToDate
      ? parseLocalDateTimeInputs(pdfToDate, '23:59') + 59_999
      : Number.POSITIVE_INFINITY;
    return sortedDesc.filter((e) => e.measuredAt >= startTs && e.measuredAt <= endTs);
  }, [sortedDesc, pdfPeriod, pdfFromDate, pdfToDate]);

  // SVG Chart Geometry
  const chartData = useMemo(() => {
    if (filteredAsc.length === 0) return null;
    const W = 640;
    const H = 224;
    const padLeft = 42;
    const padRight = 14;
    const padTop = 14;
    const padBottom = 30;
    const plotW = W - padLeft - padRight;
    const plotH = H - padTop - padBottom;

    const minVal = Math.min(...filteredAsc.map((e) => e.diastolic), Math.min(60, threshold.dia));
    const maxVal = Math.max(...filteredAsc.map((e) => e.systolic), threshold.sys + 5);
    const yMin = Math.floor((minVal - 10) / 10) * 10;
    const yMax = Math.ceil((maxVal + 10) / 10) * 10;
    const ySpan = Math.max(40, yMax - yMin);

    const toY = (v: number) => padTop + plotH - ((v - yMin) / ySpan) * plotH;

    const ticks: number[] = [];
    for (let t = Math.ceil(yMin / 20) * 20; t <= yMax; t += 20) {
      ticks.push(t);
    }

    const n = filteredAsc.length;
    const points = filteredAsc.map((entry, idx) => {
      const x = n === 1 ? padLeft + plotW / 2 : padLeft + (idx / (n - 1)) * plotW;
      return {
        entry,
        x,
        ySys: toY(entry.systolic),
        yDia: toY(entry.diastolic),
        isHigh: entry.systolic >= threshold.sys || entry.diastolic >= threshold.dia,
      };
    });

    const sysPath = points.map((p) => `${p.x.toFixed(1)},${p.ySys.toFixed(1)}`).join(' ');
    const diaPath = points.map((p) => `${p.x.toFixed(1)},${p.yDia.toFixed(1)}`).join(' ');

    const maxLabels = Math.min(5, n);
    const xLabelIndices: number[] = [];
    if (maxLabels === 1) {
      xLabelIndices.push(0);
    } else {
      for (let i = 0; i < maxLabels; i += 1) {
        const idx = Math.round((i / (maxLabels - 1)) * (n - 1));
        if (!xLabelIndices.includes(idx)) xLabelIndices.push(idx);
      }
    }

    return {
      W,
      H,
      padLeft,
      padRight,
      padTop,
      padBottom,
      yMin,
      yMax,
      ticks,
      yThrSys: threshold.sys >= yMin && threshold.sys <= yMax ? toY(threshold.sys) : null,
      yThrDia: threshold.dia >= yMin && threshold.dia <= yMax ? toY(threshold.dia) : null,
      points,
      sysPath,
      diaPath,
      xLabelIndices,
    };
  }, [filteredAsc, threshold]);

  const selectedChartEntry = useMemo(
    () => filteredAsc.find((e) => e.id === selectedChartId) || null,
    [filteredAsc, selectedChartId]
  );

  const handleQuickSysChange = (raw: string) => {
    setQuickError(null);
    if (/[\\/\s-]/.test(raw)) {
      const parts = raw.split(/[\\/\s-]+/);
      const sDigits = (parts[0] || '').replace(/\D/g, '').slice(0, 3);
      const dDigits = (parts[1] || '').replace(/\D/g, '').slice(0, 3);
      setQuickSys(sDigits);
      if (dDigits) setQuickDia(dDigits);
      quickDiaRef.current?.focus();
      return;
    }
    const digits = raw.replace(/\D/g, '').slice(0, 3);
    setQuickSys(digits);
    const firstDigit = Number(digits[0]);
    if (digits.length === 3 || (digits.length === 2 && firstDigit >= 3)) {
      quickDiaRef.current?.focus();
    }
  };

  const handleQuickDiaChange = (raw: string) => {
    setQuickError(null);
    const digits = raw.replace(/\D/g, '').slice(0, 3);
    setQuickDia(digits);
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = Math.round(Number(quickSys));
    const dia = Math.round(Number(quickDia));
    const pulseRaw = quickPulse.trim();
    const pulseVal = pulseRaw ? Math.round(Number(pulseRaw)) : null;

    if (!quickSys.trim() || !Number.isFinite(sys) || sys < 40 || sys > 280) {
      setQuickError('Укажите верхнее (40–280)');
      quickSysRef.current?.focus();
      return;
    }
    if (!quickDia.trim() || !Number.isFinite(dia) || dia < 30 || dia > 200) {
      setQuickError('Укажите нижнее (30–200)');
      quickDiaRef.current?.focus();
      return;
    }
    if (sys <= dia) {
      setQuickError('Верхнее должно быть больше нижнего');
      return;
    }
    if (
      pulseVal !== null &&
      (!Number.isFinite(pulseVal) || pulseVal < 30 || pulseVal > 240)
    ) {
      setQuickError('Пульс должен быть от 30 до 240');
      quickPulseRef.current?.focus();
      return;
    }

    const measuredAt = quickTimeTouched
      ? parseLocalDateTimeInputs(quickDate, quickTime)
      : Date.now();

    await onSaveEntry({
      measuredAt,
      systolic: sys,
      diastolic: dia,
      pulse: pulseVal,
      arm: quickArm || undefined,
      note: quickNote.trim() || undefined,
    });

    const now = Date.now();
    setQuickSys('');
    setQuickDia('');
    setQuickPulse('');
    setQuickArm('');
    setQuickNote('');
    setQuickError(null);
    setQuickShowMeta(false);
    setQuickTimeTouched(false);
    setQuickDate(toLocalDateInput(now));
    setQuickTime(toLocalTimeInput(now));
  };

  const openThresholdModal = () => {
    setThrSysStr(String(threshold.sys));
    setThrDiaStr(String(threshold.dia));
    setThrError(null);
    setIsThresholdModalOpen(true);
  };

  const handleSaveThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    const s = Math.round(Number(thrSysStr));
    const d = Math.round(Number(thrDiaStr));
    if (!Number.isFinite(s) || s < 90 || s > 220) {
      setThrError('Верхний порог от 90 до 220');
      return;
    }
    if (!Number.isFinite(d) || d < 50 || d > 150) {
      setThrError('Нижний порог от 50 до 150');
      return;
    }
    if (s <= d) {
      setThrError('Верхний порог должен быть выше нижнего');
      return;
    }
    await onUpdateThreshold(s, d);
    setIsThresholdModalOpen(false);
  };

  const openEditModal = (entry: BloodPressureEntry) => {
    setEditingEntry(entry);
    setDateStr(toLocalDateInput(entry.measuredAt));
    setTimeStr(toLocalTimeInput(entry.measuredAt));
    setSystolicStr(String(entry.systolic));
    setDiastolicStr(String(entry.diastolic));
    setPulseStr(entry.pulse ? String(entry.pulse) : '');
    setArm(entry.arm || '');
    setNote(entry.note || '');
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handleSnapNow = () => {
    const now = Date.now();
    setDateStr(toLocalDateInput(now));
    setTimeStr(toLocalTimeInput(now));
  };

  const livePreviewCategory = useMemo(() => {
    const s = Number(systolicStr);
    const d = Number(diastolicStr);
    if (!Number.isFinite(s) || !Number.isFinite(d) || s < 40 || d < 30 || s <= d) {
      return null;
    }
    return classifyPressure(Math.round(s), Math.round(d), threshold);
  }, [systolicStr, diastolicStr, threshold]);

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = Math.round(Number(systolicStr));
    const dia = Math.round(Number(diastolicStr));
    const pulseRaw = pulseStr.trim();
    const pulseVal = pulseRaw ? Math.round(Number(pulseRaw)) : null;

    if (!Number.isFinite(sys) || sys < 40 || sys > 280) {
      setFormError('Укажите верхнее давление от 40 до 280');
      return;
    }
    if (!Number.isFinite(dia) || dia < 30 || dia > 200) {
      setFormError('Укажите нижнее давление от 30 до 200');
      return;
    }
    if (sys <= dia) {
      setFormError('Верхнее давление должно быть выше нижнего');
      return;
    }
    if (pulseVal !== null && (!Number.isFinite(pulseVal) || pulseVal < 30 || pulseVal > 240)) {
      setFormError('Укажите пульс от 30 до 240 или оставьте пустым');
      return;
    }

    const measuredAt = parseLocalDateTimeInputs(dateStr, timeStr);
    await onSaveEntry({
      id: editingEntry?.id,
      createdAt: editingEntry?.createdAt,
      measuredAt,
      systolic: sys,
      diastolic: dia,
      pulse: pulseVal,
      arm: arm || undefined,
      note: note.trim() || undefined,
    });
    setIsEditorOpen(false);
  };

  const openPdfModal = () => {
    const earliest = sortedDesc[sortedDesc.length - 1];
    setPdfFromDate(earliest ? toLocalDateInput(earliest.measuredAt) : toLocalDateInput(Date.now()));
    setPdfToDate(toLocalDateInput(Date.now()));
    setPdfPeriod(
      period === 'all' ? 'all' : period === '7d' ? '7d' : period === '14d' ? '14d' : '30d'
    );
    setPdfMessage(null);
    setIsPdfModalOpen(true);
  };

  const handleGeneratePdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfMessage(null);
    try {
      const dateStrFile = toLocalDateInput(Date.now());
      const ascPdf = [...pdfEntries].sort((a, b) => a.measuredAt - b.measuredAt);
      const fromLbl =
        pdfPeriod === 'custom' && pdfFromDate
          ? formatBpDate(parseLocalDateTimeInputs(pdfFromDate, '12:00'), pdfLang)
          : ascPdf.length > 0
            ? formatBpDate(ascPdf[0].measuredAt, pdfLang)
            : undefined;
      const toLbl =
        pdfPeriod === 'custom' && pdfToDate
          ? formatBpDate(parseLocalDateTimeInputs(pdfToDate, '12:00'), pdfLang)
          : ascPdf.length > 0
            ? formatBpDate(ascPdf[ascPdf.length - 1].measuredAt, pdfLang)
            : undefined;

      const bytes = await buildBloodPressurePdfBytes(pdfEntries, {
        lang: pdfLang,
        thresholdSys: threshold.sys,
        thresholdDia: threshold.dia,
        patientName: pdfPatientName.trim() || undefined,
        dateFromLabel: fromLbl,
        dateToLabel: toLbl,
      });

      const filename =
        pdfLang === 'en'
          ? `blood-pressure-${dateStrFile}.pdf`
          : pdfLang === 'th'
            ? `blood-pressure-th-${dateStrFile}.pdf`
            : `davlenie-${dateStrFile}.pdf`;

      const res = await shareOrDownloadBinaryFile(filename, 'application/pdf', bytes);
      setPdfMessage(
        res === 'download' ? 'Отчёт PDF скачан' : 'Выберите приложение для отправки или печати'
      );
    } catch {
      setPdfMessage('Не удалось сформировать PDF');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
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

          {/* Period segmented selector */}
          <div className="inline-flex items-center p-1 bg-[#B8AEE3]/25 rounded-xl">
            {(
              [
                { id: '7d', label: '7 дн' },
                { id: '14d', label: '14 дн' },
                { id: '30d', label: '30 дн' },
                { id: 'all', label: 'Всё' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPeriod(tab.id);
                  setSelectedChartId(null);
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  period === tab.id
                    ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                    : 'text-[#5D6182] hover:text-[#232642]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openPdfModal}
            className="min-h-[44px] px-3 rounded-xl border border-[#B8AEE3]/55 bg-[#FEFDF9] hover:bg-[#FADCFE]/35 text-[#232642] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-all"
            aria-label="Отчёт PDF"
          >
            <FileText className="w-4 h-4 text-[#838BCC]" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setIsInsightsOpen(true)}
            className="min-h-[44px] min-w-[44px] sm:px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            aria-label="Выводы по давлению"
            title="Выводы"
          >
            <BarChart3 className="w-4 h-4" />
            <span className="hidden sm:inline">Выводы</span>
          </button>
        </div>
      </div>

      {/* Phantom Quick-Entry Row (tap digits directly, "/" pre-filled, 2-option arm toggle) */}
      <form
        onSubmit={handleQuickSave}
        className="rounded-2xl border border-dashed border-[#838BCC]/60 bg-[#FEFDF9] p-3 space-y-2.5 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          {/* Grouped SYS / DIA field with fixed "/" separator */}
          <div className="flex items-center flex-1 min-w-0 h-[46px] px-2 rounded-xl bg-white border border-[#B8AEE3]/60 focus-within:border-[#838BCC]">
            <input
              ref={quickSysRef}
              type="text"
              inputMode="numeric"
              enterKeyHint="next"
              value={quickSys}
              onChange={(e) => handleQuickSysChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === '/') {
                  e.preventDefault();
                  quickDiaRef.current?.focus();
                }
              }}
              placeholder="120"
              aria-label="Верхнее давление"
              className="w-full min-w-0 bg-transparent text-center text-lg font-bold text-[#232642] tabular-nums placeholder:text-[#5D6182]/40 focus:outline-none"
            />
            <span
              className="text-lg font-bold text-[#838BCC] px-1 select-none shrink-0"
              aria-hidden="true"
            >
              /
            </span>
            <input
              ref={quickDiaRef}
              type="text"
              inputMode="numeric"
              enterKeyHint="next"
              value={quickDia}
              onChange={(e) => handleQuickDiaChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !quickDia) {
                  quickSysRef.current?.focus();
                }
              }}
              placeholder="80"
              aria-label="Нижнее давление"
              className="w-full min-w-0 bg-transparent text-center text-lg font-bold text-[#232642] tabular-nums placeholder:text-[#5D6182]/40 focus:outline-none"
            />
          </div>

          {/* Optional Pulse */}
          <input
            ref={quickPulseRef}
            type="text"
            inputMode="numeric"
            enterKeyHint="done"
            value={quickPulse}
            onChange={(e) => {
              setQuickError(null);
              setQuickPulse(e.target.value.replace(/\D/g, '').slice(0, 3));
            }}
            placeholder="Пульс"
            aria-label="Пульс"
            className="w-[74px] h-[46px] px-2 rounded-xl bg-white border border-[#B8AEE3]/60 text-sm font-semibold text-center text-[#232642] tabular-nums placeholder:text-[#5D6182]/50 focus:outline-none focus:border-[#838BCC] shrink-0"
          />

          {/* Quick Save */}
          <button
            type="submit"
            aria-label="Сохранить быструю запись"
            className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
              quickSys.trim() && quickDia.trim()
                ? 'bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9]'
                : 'bg-[#B8AEE3]/25 text-[#5D6182]'
            }`}
          >
            <Check className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Bottom bar: 2-option arm toggle + date/time/note toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5" role="group" aria-label="Рука">
            {(
              [
                { id: 'left', label: 'Левая' },
                { id: 'right', label: 'Правая' },
              ] as const
            ).map((opt) => {
              const selected = quickArm === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setQuickArm((prev) => (prev === opt.id ? '' : opt.id))
                  }
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-[#838BCC] text-[#FEFDF9]'
                      : 'bg-[#FADCFE]/35 border border-[#B8AEE3]/45 text-[#232642] hover:bg-[#FADCFE]/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!quickTimeTouched) {
                const now = Date.now();
                setQuickDate(toLocalDateInput(now));
                setQuickTime(toLocalTimeInput(now));
              }
              setQuickShowMeta((prev) => !prev);
            }}
            className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              quickShowMeta || quickTimeTouched || quickNote.trim()
                ? 'bg-[#C7F3F6]/65 text-[#232642]'
                : 'text-[#5D6182] hover:bg-[#B8AEE3]/20'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-[#838BCC]" />
            <span className="tabular-nums">
              {quickTimeTouched
                ? `${formatBpDate(
                    parseLocalDateTimeInputs(quickDate, quickTime),
                    'ru',
                    false
                  )}, ${quickTime}`
                : 'Сейчас'}
            </span>
          </button>
        </div>

        {quickShowMeta && (
          <div className="pt-1 space-y-2 border-t border-[#B8AEE3]/30">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={quickDate}
                onChange={(e) => {
                  setQuickDate(e.target.value);
                  setQuickTimeTouched(true);
                }}
                aria-label="Дата быстрой записи"
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
              />
              <input
                type="time"
                value={quickTime}
                onChange={(e) => {
                  setQuickTime(e.target.value);
                  setQuickTimeTouched(true);
                }}
                aria-label="Время быстрой записи"
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
              />
            </div>
            <input
              type="text"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Заметка (необязательно)"
              className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] placeholder:text-[#5D6182]/55 focus:outline-none focus:border-[#838BCC]"
            />
          </div>
        )}

        {quickError && (
          <p className="text-xs font-semibold text-red-600">{quickError}</p>
        )}
      </form>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-10 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FADCFE]/65 flex items-center justify-center text-[#838BCC]">
            <HeartPulse className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#232642]">
              Записей давления пока нет
            </p>
            <p className="text-xs text-[#5D6182] max-w-xs mx-auto leading-relaxed">
              Введите цифры в строку выше, отметьте руку и нажмите галочку — здесь сразу появится график, статистика и экспорт в PDF
            </p>
          </div>
        </div>
      ) : filteredDesc.length === 0 ? (
        <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] px-6 py-10 text-center space-y-2.5">
          <p className="text-sm font-semibold text-[#232642]">
            За выбранный период записей нет
          </p>
          <p className="text-xs text-[#5D6182]">
            Всего в дневнике: {entries.length}. Переключите период на «Всё» или добавьте новое измерение.
          </p>
          <button
            type="button"
            onClick={() => setPeriod('all')}
            className="min-h-[40px] px-4 rounded-xl border border-[#B8AEE3]/55 bg-white text-xs font-semibold text-[#232642]"
          >
            Показать всё
          </button>
        </div>
      ) : (
        <>
          {/* Summary Metrics Strip */}
          <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#B8AEE3]/30 overflow-hidden">
            <div className="p-3 border-r sm:border-r-0 border-[#B8AEE3]/30">
              <div className="text-[11px] font-semibold text-[#5D6182]">Среднее</div>
              <div className="mt-0.5 text-lg font-bold text-[#232642] tabular-nums">
                {analytics.avgSys}/{analytics.avgDia}
              </div>
              <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
                {analytics.avgPulse !== null
                  ? `Пульс ${analytics.avgPulse} уд/мин`
                  : `${analytics.count} изм.`}
              </div>
            </div>

            <div className="p-3">
              <div className="text-[11px] font-semibold text-[#5D6182]">Максимум</div>
              <div
                className={`mt-0.5 text-lg font-bold tabular-nums ${
                  analytics.maxEntry &&
                  (analytics.maxEntry.systolic >= threshold.sys ||
                    analytics.maxEntry.diastolic >= threshold.dia)
                    ? 'text-[#DC2626]'
                    : 'text-[#838BCC]'
                }`}
              >
                {analytics.maxEntry
                  ? `${analytics.maxEntry.systolic}/${analytics.maxEntry.diastolic}`
                  : '—'}
              </div>
              <div className="text-[11px] text-[#5D6182] truncate">
                {analytics.maxEntry
                  ? formatBpDateTime(analytics.maxEntry.measuredAt, 'ru', false)
                  : ''}
              </div>
            </div>

            <div className="p-3 border-r sm:border-r-0 border-[#B8AEE3]/30">
              <div className="text-[11px] font-semibold text-[#5D6182]">Минимум</div>
              <div className="mt-0.5 text-lg font-bold text-[#4E88B8] tabular-nums">
                {analytics.minEntry
                  ? `${analytics.minEntry.systolic}/${analytics.minEntry.diastolic}`
                  : '—'}
              </div>
              <div className="text-[11px] text-[#5D6182] truncate">
                {analytics.minEntry
                  ? formatBpDateTime(analytics.minEntry.measuredAt, 'ru', false)
                  : ''}
              </div>
            </div>

            <div className="p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[#5D6182] truncate">
                  Выше {threshold.sys}/{threshold.dia}
                </span>
                <button
                  type="button"
                  onClick={openThresholdModal}
                  aria-label="Изменить порог высокого давления"
                  title="Изменить порог"
                  className="p-1.5 -m-1.5 rounded-lg text-[#838BCC] hover:bg-[#B8AEE3]/25 active:scale-95 transition-colors shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                className={`mt-0.5 text-lg font-bold tabular-nums ${
                  analytics.highThresholdCount > 0 ? 'text-[#DC2626]' : 'text-[#232642]'
                }`}
              >
                {analytics.highThresholdCount}{' '}
                <span className="text-xs font-medium text-[#5D6182]">
                  из {analytics.count}
                </span>
              </div>
              <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
                {analytics.highThresholdCount === 0
                  ? `Все < ${threshold.sys}/${threshold.dia}`
                  : `${Math.round((analytics.highThresholdCount / analytics.count) * 100)}% измерений`}
              </div>
            </div>
          </div>

          {/* Trend Chart */}
          {chartData && (
            <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#838BCC]" />
                  <h2 className="font-display text-sm font-semibold text-[#232642]">
                    Динамика давления
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#838BCC]">
                    <span className="w-2 h-2 rounded-full bg-[#838BCC]" />
                    SYS
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#4E88B8]">
                    <span className="w-2 h-2 rounded-full bg-[#4E88B8]" />
                    DIA
                  </span>
                  <span className="text-[#DC2626] tabular-nums">
                    --- {threshold.sys}/{threshold.dia}
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${chartData.W} ${chartData.H}`}
                className="w-full h-auto block select-none"
                role="img"
                aria-label="График артериального давления"
              >
                {/* Horizontal grid */}
                {chartData.ticks.map((tick) => {
                  const ty =
                    chartData.padTop +
                    (chartData.H - chartData.padTop - chartData.padBottom) -
                    ((tick - chartData.yMin) / Math.max(40, chartData.yMax - chartData.yMin)) *
                      (chartData.H - chartData.padTop - chartData.padBottom);
                  return (
                    <g key={tick}>
                      <line
                        x1={chartData.padLeft}
                        y1={ty}
                        x2={chartData.W - chartData.padRight}
                        y2={ty}
                        stroke="#ECEAF6"
                        strokeWidth={1}
                      />
                      <text
                        x={chartData.padLeft - 6}
                        y={ty + 3.5}
                        textAnchor="end"
                        fill="#5D6182"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Custom threshold dashed lines */}
                {chartData.yThrSys !== null && (
                  <line
                    x1={chartData.padLeft}
                    y1={chartData.yThrSys}
                    x2={chartData.W - chartData.padRight}
                    y2={chartData.yThrSys}
                    stroke="#DC2626"
                    strokeOpacity={0.5}
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                  />
                )}
                {chartData.yThrDia !== null && (
                  <line
                    x1={chartData.padLeft}
                    y1={chartData.yThrDia}
                    x2={chartData.W - chartData.padRight}
                    y2={chartData.yThrDia}
                    stroke="#DC2626"
                    strokeOpacity={0.3}
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                  />
                )}

                {/* Axes */}
                <line
                  x1={chartData.padLeft}
                  y1={chartData.padTop}
                  x2={chartData.padLeft}
                  y2={chartData.H - chartData.padBottom}
                  stroke="#D5CEE9"
                  strokeWidth={1.2}
                />
                <line
                  x1={chartData.padLeft}
                  y1={chartData.H - chartData.padBottom}
                  x2={chartData.W - chartData.padRight}
                  y2={chartData.H - chartData.padBottom}
                  stroke="#D5CEE9"
                  strokeWidth={1.2}
                />

                {/* Vertical stems */}
                {chartData.points.map((pt) => (
                  <line
                    key={`stem-${pt.entry.id}`}
                    x1={pt.x}
                    y1={pt.ySys}
                    x2={pt.x}
                    y2={pt.yDia}
                    stroke="#B8AEE3"
                    strokeOpacity={0.55}
                    strokeWidth={chartData.points.length > 35 ? 1.5 : 2.2}
                  />
                ))}

                {/* DIA and SYS polylines */}
                {chartData.points.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#4E88B8"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chartData.diaPath}
                    />
                    <polyline
                      fill="none"
                      stroke="#838BCC"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chartData.sysPath}
                    />
                  </>
                )}

                {/* Interactive dots */}
                {chartData.points.map((pt) => {
                  const isSel = selectedChartId === pt.entry.id;
                  const r =
                    chartData.points.length > 40 ? 2.8 : isSel ? 5.2 : 3.6;
                  return (
                    <g
                      key={pt.entry.id}
                      onClick={() =>
                        setSelectedChartId((prev) =>
                          prev === pt.entry.id ? null : pt.entry.id
                        )
                      }
                      className="cursor-pointer"
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.ySys}
                        r={r}
                        fill={pt.isHigh ? '#DC2626' : '#838BCC'}
                        stroke="#FEFDF9"
                        strokeWidth={1}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.yDia}
                        r={r}
                        fill={pt.isHigh ? '#DC2626' : '#4E88B8'}
                        stroke="#FEFDF9"
                        strokeWidth={1}
                      />
                    </g>
                  );
                })}

                {/* X-axis dates */}
                {chartData.xLabelIndices.map((idx, pos, arr) => {
                  const pt = chartData.points[idx];
                  if (!pt) return null;
                  const anchor =
                    arr.length > 1 && pos === 0
                      ? 'start'
                      : arr.length > 1 && pos === arr.length - 1
                        ? 'end'
                        : 'middle';
                  return (
                    <text
                      key={`lbl-${idx}`}
                      x={pt.x}
                      y={chartData.H - 10}
                      textAnchor={anchor}
                      fill="#5D6182"
                      fontSize="10"
                      fontWeight="500"
                    >
                      {formatBpDate(pt.entry.measuredAt, 'ru', false)}
                    </text>
                  );
                })}
              </svg>

              {selectedChartEntry && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FADCFE]/35 border border-[#B8AEE3]/45 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-[#232642] tabular-nums">
                      {selectedChartEntry.systolic}/{selectedChartEntry.diastolic}
                    </span>
                    {selectedChartEntry.pulse ? (
                      <span className="text-[#5D6182] tabular-nums">
                        {' '}
                        · пульс {selectedChartEntry.pulse}
                      </span>
                    ) : null}
                    <span className="text-[#5D6182]">
                      {' '}
                      · {formatBpDateTime(selectedChartEntry.measuredAt, 'ru', false)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedChartEntry)}
                    className="text-xs font-semibold text-[#838BCC] shrink-0"
                  >
                    Открыть
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Chronological Measurements List */}
          <div className="rounded-2xl border border-[#B8AEE3]/45 bg-[#FEFDF9] divide-y divide-[#B8AEE3]/30 overflow-hidden">
            {filteredDesc.map((entry) => {
              const cat = classifyPressure(entry.systolic, entry.diastolic, threshold);
              const catLabel = getPressureCategoryLabel(cat, 'ru', threshold);
              const armText =
                entry.arm === 'left'
                  ? 'Левая рука'
                  : entry.arm === 'right'
                    ? 'Правая рука'
                    : null;

              return (
                <div
                  key={entry.id}
                  onClick={() => openEditModal(entry)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openEditModal(entry);
                    }
                  }}
                  className="px-3.5 py-3 flex items-center gap-3 hover:bg-[#FADCFE]/15 active:bg-[#FADCFE]/25 cursor-pointer transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5">
                      <span
                        className={`text-base font-bold tabular-nums ${getCategoryTextClass(
                          cat
                        )}`}
                      >
                        {entry.systolic}/{entry.diastolic}
                      </span>
                      {entry.pulse ? (
                        <span className="text-xs font-medium text-[#5D6182] tabular-nums">
                          пульс {entry.pulse}
                        </span>
                      ) : null}
                      <span
                        className={`text-xs font-semibold ${getCategoryTextClass(cat)}`}
                      >
                        {catLabel}
                      </span>
                    </div>

                    <div className="text-xs text-[#5D6182] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                      <span>{formatBpDateTime(entry.measuredAt, 'ru', true)}</span>
                      {armText && <span>· {armText}</span>}
                    </div>

                    {entry.note?.trim() && (
                      <p className="text-xs text-[#232642]/85 line-clamp-2 pt-0.5 break-words">
                        {entry.note}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingDelete(entry);
                    }}
                    aria-label={`Удалить измерение ${entry.systolic}/${entry.diastolic}`}
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:text-red-600 hover:bg-red-50 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Reading Modal */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/50 backdrop-blur-xs"
          onClick={() => setIsEditorOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                {editingEntry ? 'Изменить измерение' : 'Новое измерение'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="bp-entry-form"
              onSubmit={handleSubmitEntry}
              className="flex-1 overflow-y-auto p-4 space-y-4"
            >
              {/* Date & Time with quick "Сейчас" */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5D6182]">
                    Дата и время измерения
                  </span>
                  <button
                    type="button"
                    onClick={handleSnapNow}
                    className="text-xs font-semibold text-[#838BCC] hover:underline"
                  >
                    Сейчас
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    required
                    aria-label="Дата измерения"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                  />
                  <input
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    required
                    aria-label="Время измерения"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                  />
                </div>
              </div>

              {/* SYS / DIA / Pulse */}
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="col-span-2 space-y-1">
                  <label
                    htmlFor="bp-sys-input"
                    className="block text-xs font-semibold text-[#5D6182]"
                  >
                    Давление (SYS / DIA)
                  </label>
                  <div className="flex items-center h-[46px] px-2 rounded-xl bg-white border border-[#B8AEE3]/50 focus-within:border-[#838BCC]">
                    <input
                      id="bp-sys-input"
                      type="text"
                      inputMode="numeric"
                      enterKeyHint="next"
                      placeholder="120"
                      value={systolicStr}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setFormError(null);
                        if (/[\\/\s-]/.test(raw)) {
                          const parts = raw.split(/[\\/\s-]+/);
                          setSystolicStr((parts[0] || '').replace(/\D/g, '').slice(0, 3));
                          if (parts[1]) {
                            setDiastolicStr(parts[1].replace(/\D/g, '').slice(0, 3));
                          }
                          modalDiaRef.current?.focus();
                          return;
                        }
                        const digits = raw.replace(/\D/g, '').slice(0, 3);
                        setSystolicStr(digits);
                        if (digits.length === 3 || (digits.length === 2 && Number(digits[0]) >= 3)) {
                          modalDiaRef.current?.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === '/') {
                          e.preventDefault();
                          modalDiaRef.current?.focus();
                        }
                      }}
                      autoFocus={!editingEntry}
                      required
                      className="w-full min-w-0 bg-transparent text-base font-bold text-[#232642] tabular-nums text-center placeholder:text-[#5D6182]/45 focus:outline-none"
                    />
                    <span
                      className="text-lg font-bold text-[#838BCC] px-1 select-none shrink-0"
                      aria-hidden="true"
                    >
                      /
                    </span>
                    <input
                      ref={modalDiaRef}
                      id="bp-dia-input"
                      type="text"
                      inputMode="numeric"
                      enterKeyHint="next"
                      placeholder="80"
                      value={diastolicStr}
                      onChange={(e) => {
                        setDiastolicStr(e.target.value.replace(/\D/g, '').slice(0, 3));
                        setFormError(null);
                      }}
                      required
                      className="w-full min-w-0 bg-transparent text-base font-bold text-[#232642] tabular-nums text-center placeholder:text-[#5D6182]/45 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="bp-pulse-input"
                    className="block text-xs font-semibold text-[#5D6182]"
                  >
                    Пульс
                  </label>
                  <input
                    id="bp-pulse-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="72"
                    value={pulseStr}
                    onChange={(e) => {
                      setPulseStr(e.target.value.replace(/\D/g, '').slice(0, 3));
                      setFormError(null);
                    }}
                    className="w-full h-[46px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-base font-semibold text-[#232642] tabular-nums text-center placeholder:text-[#5D6182]/45 focus:outline-none focus:border-[#838BCC]"
                  />
                </div>
              </div>

              {livePreviewCategory && (
                <div className="text-xs font-semibold flex items-center justify-between px-3 py-2 rounded-xl bg-[#FADCFE]/30 border border-[#B8AEE3]/35">
                  <span className="text-[#5D6182]">Оценка показателя:</span>
                  <span className={getCategoryTextClass(livePreviewCategory)}>
                    {getPressureCategoryLabel(livePreviewCategory, 'ru', threshold)}
                  </span>
                </div>
              )}

              {/* Arm 2-option toggle */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#5D6182]">Рука</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'left', label: 'Левая' },
                      { id: 'right', label: 'Правая' },
                    ] as const
                  ).map((opt) => {
                    const selected = arm === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setArm((prev) => (prev === opt.id ? '' : opt.id))
                        }
                        className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-[#838BCC] text-[#FEFDF9]'
                            : 'bg-white border border-[#B8AEE3]/50 text-[#232642] hover:bg-[#FADCFE]/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="bp-note-input"
                  className="block text-xs font-semibold text-[#5D6182]"
                >
                  Заметка
                </label>
                <textarea
                  id="bp-note-input"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Самочувствие, лекарства, покой или после нагрузки"
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/60 focus:outline-none focus:border-[#838BCC] resize-none"
                />
              </div>

              {formError && (
                <p className="text-xs font-semibold text-red-600">{formError}</p>
              )}
            </form>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] flex items-center gap-2.5">
              {editingEntry && (
                <button
                  type="button"
                  onClick={() => {
                    const target = editingEntry;
                    setIsEditorOpen(false);
                    setPendingDelete(target);
                  }}
                  className="min-h-[46px] min-w-[46px] rounded-xl border border-red-200 bg-red-50 text-red-600 flex items-center justify-center shrink-0"
                  aria-label="Удалить измерение"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="flex-1 min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Отмена
              </button>
              <button
                type="submit"
                form="bp-entry-form"
                className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
              >
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-semibold text-[#232642]">
                Точно удалить?
              </h3>
              <p className="text-sm font-semibold text-[#232642] tabular-nums">
                {pendingDelete.systolic}/{pendingDelete.diastolic}
                {pendingDelete.pulse ? ` · пульс ${pendingDelete.pulse}` : ''}
              </p>
              <p className="text-xs text-[#5D6182]">
                {formatBpDateTime(pendingDelete.measuredAt, 'ru', true)} (попадёт в корзину)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Нет
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  await onDeleteEntry(id);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Export Options Modal */}
      {isPdfModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsPdfModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#838BCC]" />
                <h3 className="font-display text-base font-semibold text-[#232642]">
                  Отчёт по давлению (PDF)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Report Language */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#5D6182]">
                  Язык отчёта
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#B8AEE3]/25 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPdfLang('ru')}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                      pdfLang === 'ru'
                        ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    Русский
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfLang('en')}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                      pdfLang === 'en'
                        ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfLang('th')}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                      pdfLang === 'th'
                        ? 'bg-[#FEFDF9] text-[#232642] shadow-xs'
                        : 'text-[#5D6182] hover:text-[#232642]'
                    }`}
                  >
                    ไทย (TH)
                  </button>
                </div>
              </div>

              {/* Period */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#5D6182]">
                  Период измерений
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Весь период' },
                      { id: '7d', label: '7 дней' },
                      { id: '14d', label: '14 дней' },
                      { id: '30d', label: '30 дней' },
                      { id: 'custom', label: 'Свой период' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPdfPeriod(opt.id)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        pdfPeriod === opt.id
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/50 text-[#232642]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {pdfPeriod === 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1.5">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#5D6182]">С</span>
                      <input
                        type="date"
                        value={pdfFromDate}
                        onChange={(e) => setPdfFromDate(e.target.value)}
                        aria-label="Дата начала периода"
                        className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#5D6182]">По</span>
                      <input
                        type="date"
                        value={pdfToDate}
                        onChange={(e) => setPdfToDate(e.target.value)}
                        aria-label="Дата окончания периода"
                        className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-[#B8AEE3]/50 text-xs text-[#232642] tabular-nums focus:outline-none focus:border-[#838BCC]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Patient Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="bp-pdf-patient"
                  className="block text-xs font-semibold text-[#5D6182]"
                >
                  Пациент (необязательно)
                </label>
                <input
                  id="bp-pdf-patient"
                  type="text"
                  value={pdfPatientName}
                  onChange={(e) => setPdfPatientName(e.target.value)}
                  placeholder={
                    pdfLang === 'en'
                      ? 'Full name in Latin'
                      : pdfLang === 'th'
                        ? 'ชื่อผู้ป่วย / Full name'
                        : 'Имя или ФИО'
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#B8AEE3]/50 text-sm text-[#232642] placeholder:text-[#5D6182]/55 focus:outline-none focus:border-[#838BCC]"
                />
              </div>

              <div className="rounded-xl bg-[#FADCFE]/25 border border-[#B8AEE3]/40 p-3 text-xs text-[#232642] space-y-1">
                <div className="font-semibold tabular-nums">
                  В отчёт попадёт измерений: {pdfEntries.length}
                </div>
                <p className="text-[#5D6182] leading-relaxed">
                  Внутри PDF: сводка показателей, график динамики, таблица измерений и выводы в конце.
                </p>
              </div>

              {pdfMessage && (
                <p className="text-xs font-semibold text-[#838BCC]">{pdfMessage}</p>
              )}
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(false)}
                className="min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Закрыть
              </button>
              <button
                type="button"
                disabled={isGeneratingPdf || pdfEntries.length === 0}
                onClick={() => void handleGeneratePdf()}
                className="min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <FileText className="w-4 h-4" />
                <span>{isGeneratingPdf ? 'Готовим…' : 'Скачать PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Insights / Conclusions Modal */}
      {isInsightsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/55 backdrop-blur-xs"
          onClick={() => setIsInsightsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#B8AEE3]/70" />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 text-[#838BCC] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#232642] truncate">
                    Выводы по давлению
                  </h3>
                  <p className="text-[11px] text-[#5D6182] tabular-nums">
                    {PERIOD_FULL_LABELS[period]} · {filteredDesc.length} изм.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsInsightsOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {insights.length === 0 ? (
                <div className="rounded-2xl border border-[#B8AEE3]/40 bg-white px-4 py-8 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-[#232642]">
                    Недостаточно данных для выводов
                  </p>
                  <p className="text-xs text-[#5D6182]">
                    Добавьте хотя бы одно измерение за выбранный период.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    {insights.map((item) => {
                      const isAlert = item.tone === 'alert';
                      const isThrCard = item.id === 'thresholds';
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl border p-3 space-y-1 ${
                            isAlert
                              ? 'bg-red-50/75 border-red-200'
                              : 'bg-white border-[#B8AEE3]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold text-[#5D6182] truncate">
                              {item.label}
                            </span>
                            {isThrCard && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInsightsOpen(false);
                                  openThresholdModal();
                                }}
                                aria-label="Изменить порог высокого давления"
                                className="p-1 -m-1 rounded-lg text-[#838BCC] hover:bg-[#B8AEE3]/25 shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <div
                            className={`text-base font-bold tabular-nums leading-tight ${
                              isAlert
                                ? 'text-[#DC2626]'
                                : item.tone === 'accent'
                                  ? 'text-[#838BCC]'
                                  : 'text-[#232642]'
                            }`}
                          >
                            {item.value}
                          </div>
                          {item.detail && (
                            <div className="text-[11px] text-[#5D6182] tabular-nums truncate">
                              {item.detail}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {analytics.timeSlots.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#5D6182]">
                        По времени суток
                      </h4>
                      <div className="grid grid-cols-2 gap-2.5">
                        {analytics.timeSlots.map((slot) => {
                          const isPeak =
                            analytics.peakTimeSlot?.id === slot.id &&
                            analytics.timeSlots.length > 1;
                          return (
                            <div
                              key={slot.id}
                              className={`rounded-2xl border p-3 ${
                                isPeak
                                  ? 'bg-[#FADCFE]/50 border-[#838BCC]/55'
                                  : 'bg-white border-[#B8AEE3]/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#5D6182]">
                                <span>
                                  {getTimeSlotLabel(slot.id, 'ru')} ·{' '}
                                  {getTimeSlotHours(slot.id)}
                                </span>
                                <span className="tabular-nums">{slot.count} изм.</span>
                              </div>
                              <div className="mt-1 text-base font-bold text-[#232642] tabular-nums">
                                {slot.avgSys}/{slot.avgDia}
                              </div>
                              <div className="text-[11px] text-[#5D6182] tabular-nums">
                                макс. {slot.maxSys}/{slot.maxDia}
                                {slot.avgPulse !== null ? ` · пульс ${slot.avgPulse}` : ''}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-4 pb-safe border-t border-[#B8AEE3]/35 bg-[#FEFDF9] flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsInsightsOpen(false)}
                className="flex-1 min-h-[46px] px-3 rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
              >
                Закрыть
              </button>
              {filteredDesc.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsInsightsOpen(false);
                    openPdfModal();
                  }}
                  className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  <span>Отчёт PDF</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Custom Threshold Modal */}
      {isThresholdModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#232642]/55 backdrop-blur-xs p-4"
          onClick={() => setIsThresholdModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FEFDF9] border border-[#B8AEE3]/45 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#B8AEE3]/35">
              <h3 className="font-display text-sm font-semibold text-[#232642]">
                Порог высокого давления
              </h3>
              <button
                type="button"
                onClick={() => setIsThresholdModalOpen(false)}
                className="min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-xl text-[#5D6182]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveThreshold} className="p-4 space-y-3.5">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#5D6182]">
                  Порог (SYS / DIA)
                </span>
                <div className="flex items-center h-[46px] px-2 rounded-xl bg-white border border-[#B8AEE3]/55 focus-within:border-[#838BCC]">
                  <input
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="next"
                    value={thrSysStr}
                    onChange={(e) => {
                      setThrError(null);
                      const raw = e.target.value;
                      if (/[\\/\s-]/.test(raw)) {
                        const parts = raw.split(/[\\/\s-]+/);
                        setThrSysStr((parts[0] || '').replace(/\D/g, '').slice(0, 3));
                        if (parts[1]) {
                          setThrDiaStr(parts[1].replace(/\D/g, '').slice(0, 3));
                        }
                        thrDiaRef.current?.focus();
                        return;
                      }
                      const digits = raw.replace(/\D/g, '').slice(0, 3);
                      setThrSysStr(digits);
                      if (digits.length === 3) {
                        thrDiaRef.current?.focus();
                      }
                    }}
                    placeholder="140"
                    autoFocus
                    aria-label="Верхний порог давления"
                    className="w-full min-w-0 bg-transparent text-center text-lg font-bold text-[#232642] tabular-nums focus:outline-none"
                  />
                  <span className="text-lg font-bold text-[#838BCC] px-1 select-none shrink-0">
                    /
                  </span>
                  <input
                    ref={thrDiaRef}
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="done"
                    value={thrDiaStr}
                    onChange={(e) => {
                      setThrError(null);
                      setThrDiaStr(e.target.value.replace(/\D/g, '').slice(0, 3));
                    }}
                    placeholder="90"
                    aria-label="Нижний порог давления"
                    className="w-full min-w-0 bg-transparent text-center text-lg font-bold text-[#232642] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { sys: 130, dia: 80 },
                    { sys: 135, dia: 85 },
                    { sys: 140, dia: 90 },
                  ] as const
                ).map((preset) => {
                  const isActive =
                    thrSysStr === String(preset.sys) && thrDiaStr === String(preset.dia);
                  return (
                    <button
                      key={`${preset.sys}/${preset.dia}`}
                      type="button"
                      onClick={() => {
                        setThrSysStr(String(preset.sys));
                        setThrDiaStr(String(preset.dia));
                        setThrError(null);
                      }}
                      className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                        isActive
                          ? 'bg-[#838BCC] text-[#FEFDF9]'
                          : 'bg-white border border-[#B8AEE3]/50 text-[#232642]'
                      }`}
                    >
                      {preset.sys}/{preset.dia}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#5D6182] leading-relaxed">
                Измерения равные или выше этого значения выделяются на графике, в таблице и в отчёте PDF.
              </p>

              {thrError && <p className="text-xs font-semibold text-red-600">{thrError}</p>}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsThresholdModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#B8AEE3]/50 bg-white text-sm font-semibold text-[#232642]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
