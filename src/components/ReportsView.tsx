import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Printer, X } from 'lucide-react';
import { type DailyReport, type MealSlotKey, type UserPublic } from '../types.ts';
import { downloadCSV, formatDateArabic, formatMoney, formatMonthArabic } from '../lib/format.ts';
import { getRoleLabel, useLanguage } from '../lib/i18n.tsx';
import {
  buildPrintableReportHtml,
  downloadPrintableHtml,
  printReportDocument,
  type MealTypeKey,
  type PrintMealSection,
  type PrintMealTableRow,
  type PrintReportInput,
} from '../lib/printReport.ts';
import { PrintableReportSheet } from './PrintableReportSheet.tsx';
import { MultiSelectDropdown } from './MultiSelectDropdown.tsx';

interface ReportsViewProps {
  reports: DailyReport[];
  users: UserPublic[];
  currentUser: UserPublic;
  appTitle: string;
  currency: string;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

interface AggRow {
  key: string;
  label: string;
  subLabel?: string;
  breakfastAmt: number;
  breakfastCooked: number;
  breakfastServed: number; // reserved count
  breakfastStudents: number; // served count
  breakfastIngredients: string[];
  lunchAmt: number;
  lunchCooked: number;
  lunchServed: number; // reserved count
  lunchStudents: number; // served count
  lunchIngredients: string[];
  dinnerAmt: number;
  dinnerCooked: number;
  dinnerServed: number; // reserved count
  dinnerStudents: number; // served count
  dinnerIngredients: string[];
  totalCooked: number;
  totalServed: number; // reserved total
  totalStudents: number; // served total
  totalAmount: number;
  notes: string[];
}

const ALL_MEAL_SLOTS: MealSlotKey[] = ['breakfast', 'lunch', 'dinner'];
const ALL_MEAL_TYPES: MealTypeKey[] = ['cooked', 'reserved', 'served'];

function pushUniqueText(list: string[], value?: string) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) return;
  if (!list.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    list.push(clean);
  }
}

function addToAgg(target: AggRow, r: DailyReport) {
  target.breakfastAmt += r.breakfast.amount;
  target.breakfastCooked += r.breakfast.cookedMeals;
  target.breakfastServed += r.breakfast.servedMeals;
  target.breakfastStudents += r.breakfast.studentCount;
  pushUniqueText(target.breakfastIngredients, r.breakfast.ingredients);
  target.lunchAmt += r.lunch.amount;
  target.lunchCooked += r.lunch.cookedMeals;
  target.lunchServed += r.lunch.servedMeals;
  target.lunchStudents += r.lunch.studentCount;
  pushUniqueText(target.lunchIngredients, r.lunch.ingredients);
  target.dinnerAmt += r.dinner.amount;
  target.dinnerCooked += r.dinner.cookedMeals;
  target.dinnerServed += r.dinner.servedMeals;
  target.dinnerStudents += r.dinner.studentCount;
  pushUniqueText(target.dinnerIngredients, r.dinner.ingredients);
  target.totalCooked += r.totalCooked;
  target.totalServed += r.totalServed;
  target.totalStudents += r.totalStudents;
  target.totalAmount += r.totalAmount;
  pushUniqueText(target.notes, r.notes);
}

function emptyAgg(key: string, label: string): AggRow {
  return {
    key,
    label,
    breakfastAmt: 0,
    breakfastCooked: 0,
    breakfastServed: 0,
    breakfastStudents: 0,
    breakfastIngredients: [],
    lunchAmt: 0,
    lunchCooked: 0,
    lunchServed: 0,
    lunchStudents: 0,
    lunchIngredients: [],
    dinnerAmt: 0,
    dinnerCooked: 0,
    dinnerServed: 0,
    dinnerStudents: 0,
    dinnerIngredients: [],
    totalCooked: 0,
    totalServed: 0,
    totalStudents: 0,
    totalAmount: 0,
    notes: [],
  };
}

export function ReportsView({
  reports,
  users,
  currentUser,
  appTitle,
  currency,
  onNotify,
}: ReportsViewProps) {
  const { lang, tr } = useLanguage();
  const isEn = lang === 'en';
  const alignClass = isEn ? 'text-left' : 'text-right';
  const endAlignClass = isEn ? 'text-right' : 'text-left';
  const isAdmin = currentUser.role === 'admin';
  const [tab, setTab] = useState<'daily' | 'monthly' | 'annual'>('monthly');
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [fromDay, setFromDay] = useState<string>('');
  const [toDay, setToDay] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState(() => new Date().toISOString().slice(0, 4));
  const [selectedMeals, setSelectedMeals] = useState<MealSlotKey[]>([...ALL_MEAL_SLOTS]);
  const [selectedMealTypes, setSelectedMealTypes] = useState<MealTypeKey[]>([...ALL_MEAL_TYPES]);

  const toggleMeal = (meal: MealSlotKey) => {
    setSelectedMeals((prev) => {
      if (prev.includes(meal)) {
        if (prev.length === 1) {
          onNotify(tr('يجب اختيار وجبة واحدة على الأقل.', 'Select at least one meal.'), 'err');
          return prev;
        }
        return prev.filter((m) => m !== meal);
      }
      return ALL_MEAL_SLOTS.filter((m) => m === meal || prev.includes(m));
    });
  };

  const toggleMealType = (type: MealTypeKey) => {
    setSelectedMealTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) {
          onNotify(tr('يجب اختيار نوع وجبة واحد على الأقل.', 'Select at least one meal type.'), 'err');
          return prev;
        }
        return prev.filter((t) => t !== type);
      }
      return ALL_MEAL_TYPES.filter((t) => t === type || prev.includes(t));
    });
  };

  const scopedReports = useMemo(() => {
    if (!isAdmin || selectedUserId === 'all') return reports;
    return reports.filter((r) => r.ownerId === selectedUserId);
  }, [reports, isAdmin, selectedUserId]);

  const availableMonths = useMemo(() => {
    const s = new Set<string>();
    const currentYear = new Date().toISOString().slice(0, 4);
    for (let m = 1; m <= 12; m += 1) {
      s.add(`${currentYear}-${String(m).padStart(2, '0')}`);
    }
    s.add(new Date().toISOString().slice(0, 7));
    scopedReports.forEach((r) => s.add(r.date.slice(0, 7)));
    return Array.from(s).sort().reverse();
  }, [scopedReports]);

  const daysInSelectedMonth = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return 31;
    return new Date(y, m, 0).getDate();
  }, [selectedMonth]);

  const dayOptions = useMemo(
    () => Array.from({ length: daysInSelectedMonth }, (_, i) => i + 1),
    [daysInSelectedMonth],
  );

  const normalizedDayRange = useMemo(() => {
    if (!fromDay && !toDay) return null;
    const rawFrom = fromDay ? Number(fromDay) : 1;
    const rawTo = toDay ? Number(toDay) : daysInSelectedMonth;
    const start = Math.max(1, Math.min(rawFrom, rawTo));
    const end = Math.min(daysInSelectedMonth, Math.max(rawFrom, rawTo));
    return { start, end };
  }, [fromDay, toDay, daysInSelectedMonth]);

  const availableYears = useMemo(() => {
    const s = new Set<string>([new Date().toISOString().slice(0, 4)]);
    scopedReports.forEach((r) => s.add(r.date.slice(0, 4)));
    return Array.from(s).sort().reverse();
  }, [scopedReports]);

  const rows: AggRow[] = useMemo(() => {
    if (tab === 'daily') {
      return scopedReports
        .filter((r) => {
          if (!r.date.startsWith(selectedMonth)) return false;
          if (!normalizedDayRange) return true;
          const dayNum = Number(r.date.slice(8, 10));
          return dayNum >= normalizedDayRange.start && dayNum <= normalizedDayRange.end;
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => {
          const row = emptyAgg(r.id, formatDateArabic(r.date, lang));
          if (isAdmin && selectedUserId === 'all') {
            row.subLabel = `${r.ownerName} — ${r.unitName}`;
          }
          addToAgg(row, r);
          return row;
        });
    }

    if (tab === 'monthly') {
      const map = new Map<string, AggRow>();
      for (const r of scopedReports) {
        if (!r.date.startsWith(selectedYear)) continue;
        const ym = r.date.slice(0, 7);
        const row = map.get(ym) ?? emptyAgg(ym, formatMonthArabic(ym, lang));
        addToAgg(row, r);
        map.set(ym, row);
      }
      return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    }

    const map = new Map<string, AggRow>();
    for (const r of scopedReports) {
      const y = r.date.slice(0, 4);
      const row = map.get(y) ?? emptyAgg(y, isEn ? `Year ${y}` : `سنة ${y}`);
      addToAgg(row, r);
      map.set(y, row);
    }
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [scopedReports, tab, selectedMonth, normalizedDayRange, selectedYear, isAdmin, selectedUserId, lang, isEn]);

  const grand = useMemo(() => {
    const g = emptyAgg('grand', isEn ? 'Grand Total' : 'المجموع العام');
    for (const row of rows) {
      g.breakfastAmt += row.breakfastAmt;
      g.breakfastCooked += row.breakfastCooked;
      g.breakfastServed += row.breakfastServed;
      g.breakfastStudents += row.breakfastStudents;
      g.lunchAmt += row.lunchAmt;
      g.lunchCooked += row.lunchCooked;
      g.lunchServed += row.lunchServed;
      g.lunchStudents += row.lunchStudents;
      g.dinnerAmt += row.dinnerAmt;
      g.dinnerCooked += row.dinnerCooked;
      g.dinnerServed += row.dinnerServed;
      g.dinnerStudents += row.dinnerStudents;
      g.totalCooked += row.totalCooked;
      g.totalServed += row.totalServed;
      g.totalStudents += row.totalStudents;
      g.totalAmount += row.totalAmount;
    }
    return g;
  }, [rows, isEn]);

  const avg = (amount: number, count: number) => (count > 0 ? amount / count : 0);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const joinIng = (list: string[]) => list.join(isEn ? ' | ' : ' · ');

  const activeOwnerLabel =
    isAdmin && selectedUserId !== 'all'
      ? users.find((u) => u.id === selectedUserId)?.fullName ?? tr('مستخدم', 'User')
      : isAdmin
        ? tr('جميع الوحدات والأمناء', 'All units and officers')
        : `${currentUser.fullName} — ${currentUser.unitName} (${getRoleLabel(currentUser.role, lang)})`;

  const dayRangeSuffix = normalizedDayRange
    ? normalizedDayRange.start === normalizedDayRange.end
      ? tr(` (يوم ${normalizedDayRange.start})`, ` (Day ${normalizedDayRange.start})`)
      : tr(
          ` (من ${normalizedDayRange.start} إلى ${normalizedDayRange.end})`,
          ` (${normalizedDayRange.start} to ${normalizedDayRange.end})`,
        )
    : '';

  const periodTitle =
    tab === 'daily'
      ? tr(
          `التقرير اليومي لشهر ${formatMonthArabic(selectedMonth, lang)}${dayRangeSuffix}`,
          `Daily Report — ${formatMonthArabic(selectedMonth, lang)}${dayRangeSuffix}`,
        )
      : tab === 'monthly'
        ? tr(`التقرير الشهري لسنة ${selectedYear}`, `Monthly Report — ${selectedYear}`)
        : tr('التقرير السنوي الشامل', 'Annual Summary Report');

  const handleExport = () => {
    downloadCSV(
      `taklufati-${tab}-report.csv`,
      isEn
        ? [
            'Period',
            `Breakfast (${currency})`,
            'Breakfast / Cooked',
            'Breakfast / Reserved',
            'Breakfast / Served',
            'Breakfast Ingredients',
            `Lunch (${currency})`,
            'Lunch / Cooked',
            'Lunch / Reserved',
            'Lunch / Served',
            'Lunch Ingredients',
            `Dinner (${currency})`,
            'Dinner / Cooked',
            'Dinner / Reserved',
            'Dinner / Served',
            'Dinner Ingredients',
            'Cooked Meals',
            'Reserved Meals',
            'Served Meals',
            `Total Amount (${currency})`,
            'Avg Cost / Cooked',
            'Avg Cost / Reserved',
            'Avg Cost / Served',
          ]
        : [
            'الفترة',
            `مبلغ الفطور (${currency})`,
            'الفطور / الوجبة المطهية',
            'الفطور / الوجبة المحجوزة',
            'الفطور / الوجبة المقدمة',
            'مكونات الفطور',
            `مبلغ الغداء (${currency})`,
            'الغداء / الوجبة المطهية',
            'الغداء / الوجبة المحجوزة',
            'الغداء / الوجبة المقدمة',
            'مكونات الغداء',
            `مبلغ العشاء (${currency})`,
            'العشاء / الوجبة المطهية',
            'العشاء / الوجبة المحجوزة',
            'العشاء / الوجبة المقدمة',
            'مكونات العشاء',
            'الوجبات المطهية',
            'الوجبات المحجوزة',
            'الوجبات المقدمة',
            `المبلغ الإجمالي (${currency})`,
            'متوسط الوجبة المطهية',
            'متوسط الوجبة المحجوزة',
            'متوسط الوجبة المقدمة',
          ],
      [
        ...rows.map((r) => [
          r.label,
          r.breakfastAmt,
          round2(avg(r.breakfastAmt, r.breakfastCooked)),
          round2(avg(r.breakfastAmt, r.breakfastServed)),
          round2(avg(r.breakfastAmt, r.breakfastStudents)),
          joinIng(r.breakfastIngredients),
          r.lunchAmt,
          round2(avg(r.lunchAmt, r.lunchCooked)),
          round2(avg(r.lunchAmt, r.lunchServed)),
          round2(avg(r.lunchAmt, r.lunchStudents)),
          joinIng(r.lunchIngredients),
          r.dinnerAmt,
          round2(avg(r.dinnerAmt, r.dinnerCooked)),
          round2(avg(r.dinnerAmt, r.dinnerServed)),
          round2(avg(r.dinnerAmt, r.dinnerStudents)),
          joinIng(r.dinnerIngredients),
          r.totalCooked,
          r.totalServed,
          r.totalStudents,
          r.totalAmount,
          round2(avg(r.totalAmount, r.totalCooked)),
          round2(avg(r.totalAmount, r.totalServed)),
          round2(avg(r.totalAmount, r.totalStudents)),
        ]),
        [
          grand.label,
          grand.breakfastAmt,
          round2(avg(grand.breakfastAmt, grand.breakfastCooked)),
          round2(avg(grand.breakfastAmt, grand.breakfastServed)),
          round2(avg(grand.breakfastAmt, grand.breakfastStudents)),
          '',
          grand.lunchAmt,
          round2(avg(grand.lunchAmt, grand.lunchCooked)),
          round2(avg(grand.lunchAmt, grand.lunchServed)),
          round2(avg(grand.lunchAmt, grand.lunchStudents)),
          '',
          grand.dinnerAmt,
          round2(avg(grand.dinnerAmt, grand.dinnerCooked)),
          round2(avg(grand.dinnerAmt, grand.dinnerServed)),
          round2(avg(grand.dinnerAmt, grand.dinnerStudents)),
          '',
          grand.totalCooked,
          grand.totalServed,
          grand.totalStudents,
          grand.totalAmount,
          round2(avg(grand.totalAmount, grand.totalCooked)),
          round2(avg(grand.totalAmount, grand.totalServed)),
          round2(avg(grand.totalAmount, grand.totalStudents)),
        ],
      ],
    );
    onNotify(tr('تم حفظ وتصدير التقرير بصيغة CSV بنجاح.', 'Report exported as CSV successfully.'), 'ok');
  };

  const mealCostsLines = (amt: number, cooked: number, reserved: number, served: number) => {
    const lines: string[] = [];
    if (selectedMealTypes.includes('cooked')) {
      lines.push(`${tr('مطهية:', 'Cooked:')} ${formatMoney(avg(amt, cooked), currency)}`);
    }
    if (selectedMealTypes.includes('reserved')) {
      lines.push(`${tr('محجوزة:', 'Reserved:')} ${formatMoney(avg(amt, reserved), currency)}`);
    }
    if (selectedMealTypes.includes('served')) {
      lines.push(`${tr('مقدمة:', 'Served:')} ${formatMoney(avg(amt, served), currency)}`);
    }
    return lines;
  };

  const mealCountSub = (cooked: number, reserved: number, served: number) => {
    const parts: string[] = [];
    if (selectedMealTypes.includes('cooked')) {
      parts.push(`${tr('مطهية:', 'C:')} ${cooked}`);
    }
    if (selectedMealTypes.includes('reserved')) {
      parts.push(`${tr('محجوزة:', 'R:')} ${reserved}`);
    }
    if (selectedMealTypes.includes('served')) {
      parts.push(`${tr('مقدمة:', 'S:')} ${served}`);
    }
    return parts.join(' · ');
  };

  const buildMealSection = (key: MealSlotKey, title: string): PrintMealSection => {
    const getMeal = (r: AggRow) =>
      key === 'breakfast'
        ? { amt: r.breakfastAmt, cooked: r.breakfastCooked, served: r.breakfastServed, students: r.breakfastStudents, ing: r.breakfastIngredients }
        : key === 'lunch'
          ? { amt: r.lunchAmt, cooked: r.lunchCooked, served: r.lunchServed, students: r.lunchStudents, ing: r.lunchIngredients }
          : { amt: r.dinnerAmt, cooked: r.dinnerCooked, served: r.dinnerServed, students: r.dinnerStudents, ing: r.dinnerIngredients };

    const g = getMeal(grand);

    const sectionRows: PrintMealTableRow[] = rows.map((r) => {
      const m = getMeal(r);
      return {
        label: r.label,
        subLabel: r.subLabel,
        notes: joinIng(r.notes),
        ingredients: joinIng(m.ing),
        amount: formatMoney(m.amt, currency),
        cookedMeals: String(m.cooked),
        servedMeals: String(m.served),
        studentCount: String(m.students),
        costPerCooked: formatMoney(avg(m.amt, m.cooked), currency),
        costPerServed: formatMoney(avg(m.amt, m.served), currency),
        costPerStudent: formatMoney(avg(m.amt, m.students), currency),
      };
    });

    return {
      key,
      title,
      totalAmountLabel: formatMoney(g.amt, currency),
      rows: sectionRows,
      grandRow:
        rows.length > 0
          ? {
              label: grand.label,
              ingredients: '',
              amount: formatMoney(g.amt, currency),
              cookedMeals: String(g.cooked),
              servedMeals: String(g.served),
              studentCount: String(g.students),
              costPerCooked: formatMoney(avg(g.amt, g.cooked), currency),
              costPerServed: formatMoney(avg(g.amt, g.served), currency),
              costPerStudent: formatMoney(avg(g.amt, g.students), currency),
            }
          : null,
    };
  };

  const buildPrintPayload = (): PrintReportInput => {
    const sectionsAll: PrintMealSection[] = [
      buildMealSection('breakfast', tr('جدول فطور الصباح', 'Breakfast Table')),
      buildMealSection('lunch', tr('جدول وجبة الغداء', 'Lunch Table')),
      buildMealSection('dinner', tr('جدول وجبة العشاء', 'Dinner Table')),
    ];

    return {
      lang,
      appTitle,
      periodTitle,
      ownerLabel: activeOwnerLabel,
      visibleMeals: selectedMeals,
      mealTypes: selectedMealTypes,
      showIngredients: tab === 'daily',
      mealSections:
        tab === 'daily'
          ? sectionsAll.filter((s) => selectedMeals.includes(s.key))
          : undefined,
      rows: rows.map((r) => ({
        label: r.label,
        subLabel: r.subLabel,
        breakfastText: formatMoney(r.breakfastAmt, currency),
        breakfastSub: mealCountSub(r.breakfastCooked, r.breakfastServed, r.breakfastStudents),
        breakfastCosts: mealCostsLines(r.breakfastAmt, r.breakfastCooked, r.breakfastServed, r.breakfastStudents),
        lunchText: formatMoney(r.lunchAmt, currency),
        lunchSub: mealCountSub(r.lunchCooked, r.lunchServed, r.lunchStudents),
        lunchCosts: mealCostsLines(r.lunchAmt, r.lunchCooked, r.lunchServed, r.lunchStudents),
        dinnerText: formatMoney(r.dinnerAmt, currency),
        dinnerSub: mealCountSub(r.dinnerCooked, r.dinnerServed, r.dinnerStudents),
        dinnerCosts: mealCostsLines(r.dinnerAmt, r.dinnerCooked, r.dinnerServed, r.dinnerStudents),
        totalAmount: formatMoney(r.totalAmount, currency),
        avgCookedCost: formatMoney(avg(r.totalAmount, r.totalCooked), currency),
        avgReservedCost: formatMoney(avg(r.totalAmount, r.totalServed), currency),
        avgServedCost: formatMoney(avg(r.totalAmount, r.totalStudents), currency),
        notes: tab === 'daily' ? joinIng(r.notes) : '',
      })),
      grandRow:
        rows.length > 0
          ? {
              label: grand.label,
              breakfastText: formatMoney(grand.breakfastAmt, currency),
              breakfastSub: mealCountSub(grand.breakfastCooked, grand.breakfastServed, grand.breakfastStudents),
              breakfastCosts: mealCostsLines(grand.breakfastAmt, grand.breakfastCooked, grand.breakfastServed, grand.breakfastStudents),
              lunchText: formatMoney(grand.lunchAmt, currency),
              lunchSub: mealCountSub(grand.lunchCooked, grand.lunchServed, grand.lunchStudents),
              lunchCosts: mealCostsLines(grand.lunchAmt, grand.lunchCooked, grand.lunchServed, grand.lunchStudents),
              dinnerText: formatMoney(grand.dinnerAmt, currency),
              dinnerSub: mealCountSub(grand.dinnerCooked, grand.dinnerServed, grand.dinnerStudents),
              dinnerCosts: mealCostsLines(grand.dinnerAmt, grand.dinnerCooked, grand.dinnerServed, grand.dinnerStudents),
              totalAmount: formatMoney(grand.totalAmount, currency),
              avgCookedCost: formatMoney(avg(grand.totalAmount, grand.totalCooked), currency),
              avgReservedCost: formatMoney(avg(grand.totalAmount, grand.totalServed), currency),
              avgServedCost: formatMoney(avg(grand.totalAmount, grand.totalStudents), currency),
            }
          : null,
    };
  };

  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [printedAt, setPrintedAt] = useState<Date>(() => new Date());

  useEffect(() => {
    document.body.classList.add('has-print-sheet');
    const onBeforePrint = () => setPrintedAt(new Date());
    window.addEventListener('beforeprint', onBeforePrint);
    return () => {
      document.body.classList.remove('has-print-sheet');
      window.removeEventListener('beforeprint', onBeforePrint);
    };
  }, []);

  const printPayload = buildPrintPayload();

  const handlePrint = () => {
    setPrintedAt(new Date());
    setShowPrintPreview(true);
    const result = printReportDocument(printPayload);
    if (result === 'downloaded') {
      onNotify(
        tr(
          'تم تنزيل نسخة جاهزة للطباعة (HTML) بشعار التطبيق والتاريخ والوقت.',
          'Downloaded a print-ready HTML copy with logo, date, and time.',
        ),
        'ok',
      );
    }
  };

  const handleDownloadPrintable = () => {
    downloadPrintableHtml(buildPrintableReportHtml(printPayload), `taklufati-${tab}-report`);
    onNotify(
      tr(
        'تم حفظ نسخة التقرير الجاهزة للطباعة مع الشعار والتاريخ والوقت.',
        'Saved print-ready report copy with logo, date, and time.',
      ),
      'ok',
    );
  };

  const mealCheckboxItems: Array<{ key: MealSlotKey; label: string }> = [
    { key: 'breakfast', label: tr('فطور الصباح', 'Breakfast') },
    { key: 'lunch', label: tr('وجبة الغداء', 'Lunch') },
    { key: 'dinner', label: tr('وجبة العشاء', 'Dinner') },
  ];

  const typeCheckboxItems: Array<{ key: MealTypeKey; label: string }> = [
    { key: 'cooked', label: tr('مطهية', 'Cooked') },
    { key: 'reserved', label: tr('محجوزة', 'Reserved') },
    { key: 'served', label: tr('مقدمة', 'Served') },
  ];

  return (
    <div className="space-y-6">
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="taklufati-print-root">
            <PrintableReportSheet data={printPayload} printedAt={printedAt} lang={lang} />
          </div>,
          document.body,
        )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {appTitle} · {activeOwnerLabel}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {periodTitle}
          </h1>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[42px]"
          >
            <Download className="h-4 w-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPrintable}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[42px]"
          >
            <FileText className="h-4 w-4" />
            <span>{tr('نسخة للطباعة', 'Printable Copy')}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap min-h-[42px]"
          >
            <Printer className="h-4 w-4" />
            <span>{tr('طباعة التقرير', 'Print Report')}</span>
          </button>
        </div>
      </div>

      {/* Period & Filter Controls */}
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {(
              [
                ['daily', tr('اليومي', 'Daily')],
                ['monthly', tr('الشهري', 'Monthly')],
                ['annual', tr('السنوي', 'Annual')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTab(val)}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === val
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === 'daily' && (
              <>
                <select
                  aria-label={tr('اختيار الشهر', 'Select month')}
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setFromDay('');
                    setToDay('');
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthArabic(m, lang)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={tr('من يوم', 'From day')}
                  value={fromDay}
                  onChange={(e) => setFromDay(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
                >
                  <option value="">{tr('من يوم: الكل', 'From day: All')}</option>
                  {dayOptions.map((d) => (
                    <option key={d} value={String(d)}>
                      {tr(`من يوم ${d}`, `From day ${d}`)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={tr('إلى يوم', 'To day')}
                  value={toDay}
                  onChange={(e) => setToDay(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
                >
                  <option value="">{tr('إلى يوم: الكل', 'To day: All')}</option>
                  {dayOptions.map((d) => (
                    <option key={d} value={String(d)}>
                      {tr(`إلى يوم ${d}`, `To day ${d}`)}
                    </option>
                  ))}
                </select>
              </>
            )}
            {tab === 'monthly' && (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {isEn ? `Year ${y}` : `سنة ${y}`}
                  </option>
                ))}
              </select>
            )}
            {isAdmin && (
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
              >
                <option value="all">{tr('جميع المستخدمين والوحدات', 'All users & units')}</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} — {u.unitName}
                  </option>
                ))}
              </select>
            )}
            <MultiSelectDropdown
              label={tr('الوجبات للطباعة', 'Meals to print')}
              options={mealCheckboxItems.map((i) => ({ value: i.key, label: i.label }))}
              selected={selectedMeals}
              allLabel={tr('الكل', 'All')}
              onToggle={toggleMeal}
              onSelectAll={() => setSelectedMeals([...ALL_MEAL_SLOTS])}
            />
            <MultiSelectDropdown
              label={tr('نوع الوجبة', 'Meal type')}
              options={typeCheckboxItems.map((i) => ({ value: i.key, label: i.label }))}
              selected={selectedMealTypes}
              allLabel={tr('الكل', 'All')}
              onToggle={toggleMealType}
              onSelectAll={() => setSelectedMealTypes([...ALL_MEAL_TYPES])}
            />
          </div>
        </div>
      </div>

      {/* Summary Cards (screen only — removed from print!) */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {selectedMeals.includes('breakfast') && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">{tr('فطور الصباح', 'Breakfast')}</p>
            <p className={`mt-1.5 font-num text-xl font-bold text-slate-900 dark:text-white ${alignClass}`}>
              {formatMoney(grand.breakfastAmt, currency)}
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {selectedMealTypes.includes('cooked') && (
                <p>{tr('للمطهية:', 'Per cooked:')} <span className="font-num">{formatMoney(avg(grand.breakfastAmt, grand.breakfastCooked), currency)}</span></p>
              )}
              {selectedMealTypes.includes('reserved') && (
                <p>{tr('للمحجوزة:', 'Per reserved:')} <span className="font-num">{formatMoney(avg(grand.breakfastAmt, grand.breakfastServed), currency)}</span></p>
              )}
              {selectedMealTypes.includes('served') && (
                <p className="text-teal-700 dark:text-teal-400 font-semibold">{tr('للمقدمة:', 'Per served:')} <span className="font-num">{formatMoney(avg(grand.breakfastAmt, grand.breakfastStudents), currency)}</span></p>
              )}
            </div>
          </div>
        )}
        {selectedMeals.includes('lunch') && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">{tr('وجبة الغداء', 'Lunch')}</p>
            <p className={`mt-1.5 font-num text-xl font-bold text-slate-900 dark:text-white ${alignClass}`}>
              {formatMoney(grand.lunchAmt, currency)}
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {selectedMealTypes.includes('cooked') && (
                <p>{tr('للمطهية:', 'Per cooked:')} <span className="font-num">{formatMoney(avg(grand.lunchAmt, grand.lunchCooked), currency)}</span></p>
              )}
              {selectedMealTypes.includes('reserved') && (
                <p>{tr('للمحجوزة:', 'Per reserved:')} <span className="font-num">{formatMoney(avg(grand.lunchAmt, grand.lunchServed), currency)}</span></p>
              )}
              {selectedMealTypes.includes('served') && (
                <p className="text-teal-700 dark:text-teal-400 font-semibold">{tr('للمقدمة:', 'Per served:')} <span className="font-num">{formatMoney(avg(grand.lunchAmt, grand.lunchStudents), currency)}</span></p>
              )}
            </div>
          </div>
        )}
        {selectedMeals.includes('dinner') && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">{tr('وجبة العشاء', 'Dinner')}</p>
            <p className={`mt-1.5 font-num text-xl font-bold text-slate-900 dark:text-white ${alignClass}`}>
              {formatMoney(grand.dinnerAmt, currency)}
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {selectedMealTypes.includes('cooked') && (
                <p>{tr('للمطهية:', 'Per cooked:')} <span className="font-num">{formatMoney(avg(grand.dinnerAmt, grand.dinnerCooked), currency)}</span></p>
              )}
              {selectedMealTypes.includes('reserved') && (
                <p>{tr('للمحجوزة:', 'Per reserved:')} <span className="font-num">{formatMoney(avg(grand.dinnerAmt, grand.dinnerServed), currency)}</span></p>
              )}
              {selectedMealTypes.includes('served') && (
                <p className="text-teal-700 dark:text-teal-400 font-semibold">{tr('للمقدمة:', 'Per served:')} <span className="font-num">{formatMoney(avg(grand.dinnerAmt, grand.dinnerStudents), currency)}</span></p>
              )}
            </div>
          </div>
        )}
        <div className="rounded-xl border border-teal-700/25 bg-teal-50/60 dark:bg-teal-950/30 p-4">
          <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">{tr('المجموع العام', 'Grand Total')}</p>
          <p className={`mt-1.5 font-num text-xl font-bold text-teal-800 dark:text-teal-300 ${alignClass}`}>
            {formatMoney(grand.totalAmount, currency)}
          </p>
          <div className="mt-1.5 space-y-0.5 text-[11px] text-teal-800/80 dark:text-teal-300/80">
            {selectedMealTypes.includes('cooked') && (
              <p>{tr('متوسط المطهية:', 'Avg/cooked:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalCooked), currency)}</span></p>
            )}
            {selectedMealTypes.includes('reserved') && (
              <p>{tr('متوسط المحجوزة:', 'Avg/reserved:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalServed), currency)}</span></p>
            )}
            {selectedMealTypes.includes('served') && (
              <p className="font-bold text-teal-800 dark:text-teal-200">{tr('متوسط المقدمة:', 'Avg/served:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalStudents), currency)}</span></p>
            )}
          </div>
        </div>
      </section>

      {/* Detailed Report Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className={`w-full text-sm ${alignClass}`}>
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                <th className="py-3 px-4 whitespace-nowrap">{tr('الفترة', 'Period')}</th>
                {selectedMeals.includes('breakfast') && (
                  <th className="py-3 px-4 whitespace-nowrap">{tr('فطور الصباح', 'Breakfast')}</th>
                )}
                {selectedMeals.includes('lunch') && (
                  <th className="py-3 px-4 whitespace-nowrap">{tr('وجبة الغداء', 'Lunch')}</th>
                )}
                {selectedMeals.includes('dinner') && (
                  <th className="py-3 px-4 whitespace-nowrap">{tr('وجبة العشاء', 'Dinner')}</th>
                )}
                <th className="py-3 px-4 whitespace-nowrap">{tr('الإجمالي', 'Total')}</th>
                <th className={`py-3 px-4 whitespace-nowrap ${endAlignClass}`}>{tr('متوسط التكلفة', 'Avg. Costs')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    <p>{r.label}</p>
                    {r.subLabel && (
                      <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                        {r.subLabel}
                      </p>
                    )}
                    {tab === 'daily' && r.notes.length > 0 && (
                      <p className="mt-1 text-[10.5px] font-normal text-slate-500 dark:text-slate-400 max-w-[160px] whitespace-normal break-words">
                        {joinIng(r.notes)}
                      </p>
                    )}
                  </td>
                  {selectedMeals.map((slot) => {
                    const m =
                      slot === 'breakfast'
                        ? { amt: r.breakfastAmt, cooked: r.breakfastCooked, reserved: r.breakfastServed, served: r.breakfastStudents, ing: r.breakfastIngredients }
                        : slot === 'lunch'
                          ? { amt: r.lunchAmt, cooked: r.lunchCooked, reserved: r.lunchServed, served: r.lunchStudents, ing: r.lunchIngredients }
                          : { amt: r.dinnerAmt, cooked: r.dinnerCooked, reserved: r.dinnerServed, served: r.dinnerStudents, ing: r.dinnerIngredients };
                    return (
                      <td key={slot} className="py-3 px-4 text-xs min-w-[175px] max-w-[230px]">
                        <p className="font-num font-bold text-slate-900 dark:text-white">{formatMoney(m.amt, currency)}</p>
                        <div className="mt-0.5 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedMealTypes.includes('cooked') && (
                            <p>{tr('مطهية:', 'Cooked:')} <span className="font-num text-slate-700 dark:text-slate-200">{formatMoney(avg(m.amt, m.cooked), currency)}</span></p>
                          )}
                          {selectedMealTypes.includes('reserved') && (
                            <p>{tr('محجوزة:', 'Reserved:')} <span className="font-num text-slate-700 dark:text-slate-200">{formatMoney(avg(m.amt, m.reserved), currency)}</span></p>
                          )}
                          {selectedMealTypes.includes('served') && (
                            <p>{tr('مقدمة:', 'Served:')} <span className="font-num font-semibold text-teal-700 dark:text-teal-400">{formatMoney(avg(m.amt, m.served), currency)}</span></p>
                          )}
                          <p className="text-[10.5px] text-slate-500">
                            {mealCountSub(m.cooked, m.reserved, m.served)}
                          </p>
                        </div>
                        {tab === 'daily' && m.ing.length > 0 && (
                          <p className="mt-1.5 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-600 dark:text-slate-300 whitespace-normal break-words leading-snug">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">{tr('المكونات:', 'Ingredients:')}</span>{' '}
                            {joinIng(m.ing)}
                          </p>
                        )}
                      </td>
                    );
                  })}
                  <td className={`py-3 px-4 font-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 ${alignClass} whitespace-nowrap`}>
                    {formatMoney(r.totalAmount, currency)}
                  </td>
                  <td className={`py-3 px-4 text-[11px] whitespace-nowrap ${endAlignClass}`}>
                    <div className="space-y-0.5">
                      {selectedMealTypes.includes('cooked') && (
                        <p className="text-slate-500 dark:text-slate-400">
                          {tr('مطهية:', 'Cooked:')} <span className="font-num text-slate-800 dark:text-slate-200">{formatMoney(avg(r.totalAmount, r.totalCooked), currency)}</span>
                        </p>
                      )}
                      {selectedMealTypes.includes('reserved') && (
                        <p className="text-slate-500 dark:text-slate-400">
                          {tr('محجوزة:', 'Reserved:')} <span className="font-num text-slate-800 dark:text-slate-200">{formatMoney(avg(r.totalAmount, r.totalServed), currency)}</span>
                        </p>
                      )}
                      {selectedMealTypes.includes('served') && (
                        <p className="font-bold text-teal-700 dark:text-teal-400">
                          {tr('مقدمة:', 'Served:')} <span className="font-num">{formatMoney(avg(r.totalAmount, r.totalStudents), currency)}</span>
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length > 0 && (
                <tr className="bg-slate-50 dark:bg-slate-950/60 font-bold border-t border-slate-200 dark:border-slate-700 align-top">
                  <td className="py-3.5 px-4 text-slate-900 dark:text-white">{grand.label}</td>
                  {selectedMeals.map((slot) => {
                    const m =
                      slot === 'breakfast'
                        ? { amt: grand.breakfastAmt, cooked: grand.breakfastCooked, reserved: grand.breakfastServed, served: grand.breakfastStudents }
                        : slot === 'lunch'
                          ? { amt: grand.lunchAmt, cooked: grand.lunchCooked, reserved: grand.lunchServed, served: grand.lunchStudents }
                          : { amt: grand.dinnerAmt, cooked: grand.dinnerCooked, reserved: grand.dinnerServed, served: grand.dinnerStudents };
                    return (
                      <td key={slot} className={`py-3.5 px-4 text-xs ${alignClass}`}>
                        <p className="font-num font-bold">{formatMoney(m.amt, currency)}</p>
                        <div className="mt-0.5 space-y-0.5 text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                          {selectedMealTypes.includes('cooked') && (
                            <p>{tr('مطهية:', 'Cooked:')} <span className="font-num">{formatMoney(avg(m.amt, m.cooked), currency)}</span></p>
                          )}
                          {selectedMealTypes.includes('reserved') && (
                            <p>{tr('محجوزة:', 'Reserved:')} <span className="font-num">{formatMoney(avg(m.amt, m.reserved), currency)}</span></p>
                          )}
                          {selectedMealTypes.includes('served') && (
                            <p className="text-teal-700 dark:text-teal-400 font-semibold">{tr('مقدمة:', 'Served:')} <span className="font-num">{formatMoney(avg(m.amt, m.served), currency)}</span></p>
                          )}
                          <p className="text-slate-500">
                            {mealCountSub(m.cooked, m.reserved, m.served)}
                          </p>
                        </div>
                      </td>
                    );
                  })}
                  <td className={`py-3.5 px-4 font-num text-xs text-emerald-700 dark:text-emerald-400 ${alignClass}`}>
                    {formatMoney(grand.totalAmount, currency)}
                  </td>
                  <td className={`py-3.5 px-4 text-[11px] whitespace-nowrap ${endAlignClass}`}>
                    <div className="space-y-0.5">
                      {selectedMealTypes.includes('cooked') && (
                        <p className="text-slate-600 dark:text-slate-400 font-medium">
                          {tr('مطهية:', 'Cooked:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalCooked), currency)}</span>
                        </p>
                      )}
                      {selectedMealTypes.includes('reserved') && (
                        <p className="text-slate-600 dark:text-slate-400 font-medium">
                          {tr('محجوزة:', 'Reserved:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalServed), currency)}</span>
                        </p>
                      )}
                      {selectedMealTypes.includes('served') && (
                        <p className="text-teal-700 dark:text-teal-400 font-bold">
                          {tr('مقدمة:', 'Served:')} <span className="font-num">{formatMoney(avg(grand.totalAmount, grand.totalStudents), currency)}</span>
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3 + selectedMeals.length} className="py-10 text-center text-sm text-slate-500">
                    {tr('لا توجد بيانات مسجلة ضمن هذه الفترة.', 'No data recorded for this period.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPrintPreview && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={tr('معاينة التقرير للطباعة', 'Report print preview')}
        >
          <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {tr('معاينة التقرير الجاهز للطباعة', 'Print-Ready Report Preview')}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'إذا لم تفتح نافذة الطباعة تلقائياً داخل هذا الإطار، استخدم زر «نسخة للطباعة» ثم اطبع الملف.',
                    'If the print dialog does not open inside this frame, use "Printable Copy" and print the file.',
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPrintable}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[38px]"
                >
                  <FileText className="h-4 w-4" />
                  <span>{tr('نسخة للطباعة', 'Printable Copy')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrintedAt(new Date());
                    const res = printReportDocument(printPayload);
                    if (res === 'downloaded') {
                      onNotify(
                        tr('تم تنزيل نسخة جاهزة للطباعة (HTML).', 'Downloaded print-ready HTML copy.'),
                        'ok',
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 min-h-[38px]"
                >
                  <Printer className="h-4 w-4" />
                  <span>{tr('طباعة الآن', 'Print Now')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                  aria-label={tr('إغلاق المعاينة', 'Close preview')}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-200/70 dark:bg-slate-950 p-3 sm:p-6">
              <div className="mx-auto max-w-4xl rounded-lg border border-slate-300 shadow-md overflow-hidden bg-white">
                <PrintableReportSheet data={printPayload} printedAt={printedAt} lang={lang} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
