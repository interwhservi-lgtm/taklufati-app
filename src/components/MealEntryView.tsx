import React, { useMemo, useState } from 'react';
import { Coffee, Edit3, Moon, Plus, Save, Sun, Trash2, X } from 'lucide-react';
import {
  computeMealEntry,
  computeReportTotals,
  MAX_INGREDIENTS_LENGTH,
  MAX_MEAL_AMOUNT,
  MAX_MEAL_COUNT,
  type DailyReport,
  type MealSlotKey,
  type UserPublic,
} from '../types.ts';
import { formatDateArabic, formatMoney } from '../lib/format.ts';
import { getMealSlotLabel, getRoleLabel, useLanguage } from '../lib/i18n.tsx';

interface MealDraft {
  cookedMeals: string;
  servedMeals: string;
  studentCount: string;
  amount: string;
  ingredients: string;
}

interface MealEntryViewProps {
  reports: DailyReport[];
  users: UserPublic[];
  currentUser: UserPublic;
  currency: string;
  initialEditReport?: DailyReport | null;
  onClearInitialEditReport?: () => void;
  onSaveReport: (payload: {
    reportId?: string;
    ownerId?: string;
    date: string;
    breakfast: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients: string };
    lunch: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients: string };
    dinner: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients: string };
    notes: string;
  }) => Promise<boolean>;
  onDeleteReport: (report: DailyReport) => Promise<void>;
}

const EMPTY_MEAL: MealDraft = {
  cookedMeals: '0',
  servedMeals: '0',
  studentCount: '0',
  amount: '0',
  ingredients: '',
};

const SLOT_ICONS: Record<MealSlotKey, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Sun,
  dinner: Moon,
};

function toDraft(m?: {
  cookedMeals: number;
  servedMeals: number;
  studentCount: number;
  amount: number;
  ingredients?: string;
}): MealDraft {
  if (!m) return { ...EMPTY_MEAL };
  return {
    cookedMeals: String(m.cookedMeals),
    servedMeals: String(m.servedMeals),
    studentCount: String(m.studentCount),
    amount: String(m.amount),
    ingredients: m.ingredients ?? '',
  };
}

function parseDraft(d: MealDraft) {
  return computeMealEntry({
    cookedMeals: Number(d.cookedMeals) || 0,
    servedMeals: Number(d.servedMeals) || 0,
    studentCount: Number(d.studentCount) || 0,
    amount: Number(d.amount) || 0,
    ingredients: d.ingredients,
  });
}

export function MealEntryView({
  reports,
  users,
  currentUser,
  currency,
  initialEditReport,
  onClearInitialEditReport,
  onSaveReport,
  onDeleteReport,
}: MealEntryViewProps) {
  const { lang, tr } = useLanguage();
  const isEn = lang === 'en';
  const alignClass = isEn ? 'text-left' : 'text-right';
  const endAlignClass = isEn ? 'text-right' : 'text-left';
  const isAdmin = currentUser.role === 'admin';
  const [editingReport, setEditingReport] = useState<DailyReport | null>(null);
  const [showForm, setShowForm] = useState(reports.length === 0);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(currentUser.id);
  const [breakfast, setBreakfast] = useState<MealDraft>({ ...EMPTY_MEAL });
  const [lunch, setLunch] = useState<MealDraft>({ ...EMPTY_MEAL });
  const [dinner, setDinner] = useState<MealDraft>({ ...EMPTY_MEAL });
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (initialEditReport) {
      setEditingReport(initialEditReport);
      setDate(initialEditReport.date);
      setSelectedOwnerId(initialEditReport.ownerId);
      setBreakfast(toDraft(initialEditReport.breakfast));
      setLunch(toDraft(initialEditReport.lunch));
      setDinner(toDraft(initialEditReport.dinner));
      setNotes(initialEditReport.notes);
      setShowForm(true);
      onClearInitialEditReport?.();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [initialEditReport, onClearInitialEditReport]);

  const liveBreakfast = useMemo(() => parseDraft(breakfast), [breakfast]);
  const liveLunch = useMemo(() => parseDraft(lunch), [lunch]);
  const liveDinner = useMemo(() => parseDraft(dinner), [dinner]);
  const liveTotals = useMemo(
    () => computeReportTotals(liveBreakfast, liveLunch, liveDinner),
    [liveBreakfast, liveLunch, liveDinner],
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

  const quickStats = useMemo(() => {
    const todayReports = reports.filter((r) => r.date === todayStr);
    const monthReports = reports.filter((r) => r.date.startsWith(monthStr));
    const sumAmount = (list: DailyReport[]) => list.reduce((s, r) => s + r.totalAmount, 0);
    const sumStudents = (list: DailyReport[]) => list.reduce((s, r) => s + r.totalStudents, 0);
    const monthAmount = sumAmount(monthReports);
    const monthStudents = sumStudents(monthReports);
    return {
      todayAmount: sumAmount(todayReports),
      todayStudents: sumStudents(todayReports),
      monthAmount,
      monthStudents,
      monthAvgPerStudent: monthStudents > 0 ? monthAmount / monthStudents : 0,
      monthServed: monthReports.reduce((s, r) => s + r.totalServed, 0),
    };
  }, [reports, todayStr, monthStr]);

  const resetForm = () => {
    setEditingReport(null);
    setDate(new Date().toISOString().slice(0, 10));
    setSelectedOwnerId(currentUser.id);
    setBreakfast({ ...EMPTY_MEAL });
    setLunch({ ...EMPTY_MEAL });
    setDinner({ ...EMPTY_MEAL });
    setNotes('');
  };

  const openNew = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (r: DailyReport) => {
    setEditingReport(r);
    setDate(r.date);
    setSelectedOwnerId(r.ownerId);
    setBreakfast(toDraft(r.breakfast));
    setLunch(toDraft(r.lunch));
    setDinner(toDraft(r.dinner));
    setNotes(r.notes);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const ok = await onSaveReport({
        reportId: editingReport?.id,
        ownerId: isAdmin ? selectedOwnerId : undefined,
        date,
        breakfast: {
          cookedMeals: Number(breakfast.cookedMeals) || 0,
          servedMeals: Number(breakfast.servedMeals) || 0,
          studentCount: Number(breakfast.studentCount) || 0,
          amount: Number(breakfast.amount) || 0,
          ingredients: breakfast.ingredients.trim(),
        },
        lunch: {
          cookedMeals: Number(lunch.cookedMeals) || 0,
          servedMeals: Number(lunch.servedMeals) || 0,
          studentCount: Number(lunch.studentCount) || 0,
          amount: Number(lunch.amount) || 0,
          ingredients: lunch.ingredients.trim(),
        },
        dinner: {
          cookedMeals: Number(dinner.cookedMeals) || 0,
          servedMeals: Number(dinner.servedMeals) || 0,
          studentCount: Number(dinner.studentCount) || 0,
          amount: Number(dinner.amount) || 0,
          ingredients: dinner.ingredients.trim(),
        },
        notes,
      });
      if (ok) {
        resetForm();
        setShowForm(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const mealSlots: Array<{
    key: MealSlotKey;
    draft: MealDraft;
    setDraft: React.Dispatch<React.SetStateAction<MealDraft>>;
    calc: ReturnType<typeof parseDraft>;
  }> = [
    { key: 'breakfast', draft: breakfast, setDraft: setBreakfast, calc: liveBreakfast },
    { key: 'lunch', draft: lunch, setDraft: setLunch, calc: liveLunch },
    { key: 'dinner', draft: dinner, setDraft: setDinner, calc: liveDinner },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {currentUser.unitName} · {getRoleLabel(currentUser.role, lang)} ({currentUser.fullName})
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {tr('تسجيل وحساب تكلفة الوجبات', 'Meal Entry & Cost Calculation')}
          </h1>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="h-4 w-4" />
            <span>{tr('إضافة يوم جديد', 'Add New Day')}</span>
          </button>
        )}
      </div>

      {/* KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(`مبلغ اليوم (${formatDateArabic(todayStr, lang)})`, `Today's Total (${formatDateArabic(todayStr, lang)})`)}
          </p>
          <p className={`mt-2 font-num text-2xl font-semibold text-slate-900 dark:text-white ${alignClass}`}>
            {formatMoney(quickStats.todayAmount, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {tr('عدد الطلبة اليوم:', "Today's students:")} {quickStats.todayStudents.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr('مجموع الشهر الحالي', 'Current Month Total')}
          </p>
          <p className={`mt-2 font-num text-2xl font-semibold text-emerald-700 dark:text-emerald-400 ${alignClass}`}>
            {formatMoney(quickStats.monthAmount, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {tr('الوجبات المقدمة:', 'Served meals:')} {quickStats.monthServed.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr('متوسط تكلفة الطالب الواحد (الشهر)', 'Avg. Cost / Student (Month)')}
          </p>
          <p className={`mt-2 font-num text-2xl font-semibold text-teal-700 dark:text-teal-400 ${alignClass}`}>
            {formatMoney(quickStats.monthAvgPerStudent, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {tr('إجمالي الطلبة المسجلين:', 'Total students:')} {quickStats.monthStudents.toLocaleString('en-US')}
          </p>
        </div>
      </section>

      {/* Entry Form: 3 Dedicated Separate Boxes (Breakfast / Lunch / Dinner) */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingReport
                  ? tr(
                      `تعديل تقرير يوم ${formatDateArabic(editingReport.date, lang)}`,
                      `Edit report for ${formatDateArabic(editingReport.date, lang)}`,
                    )
                  : tr(
                      'تسجيل وجبات اليوم (فطور · غداء · عشاء)',
                      "Log Today's Meals (Breakfast · Lunch · Dinner)",
                    )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {tr(
                  'أدخل لكل وجبة: المطهية، المقدمة، عدد الطلبة، المبلغ، ومكونات الوجبة — وتُحسب تلقائياً تكلفة الوجبة المطهية، المقدمة، والطالب الواحد.',
                  'Enter cooked, served, students, amount, and ingredients per meal — cooked, served, and per-student costs calculate automatically.',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label={tr('إغلاق النموذج', 'Close form')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {tr('التاريخ', 'Date')}
              </label>
              <input
                type="date"
                required
                dir="ltr"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-left min-h-[44px]"
              />
            </div>

            {isAdmin && !editingReport && users.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tr('تسجيل باسم المستخدم', 'Record for User')}
                </label>
                <select
                  value={selectedOwnerId}
                  onChange={(e) => setSelectedOwnerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[44px]"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} — {u.unitName} ({getRoleLabel(u.role, lang)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isAdmin && !editingReport && users.length > 0 ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {tr('ملاحظات اليوم (اختياري)', 'Daily Notes (optional)')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={tr('مثال: وجبة خاصة أو ملاحظة حول عدد الحضور...', 'e.g., special meal or attendance note...')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
          </div>

          {/* 3 Separate Meal Calculation Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {mealSlots.map(({ key, draft, setDraft, calc }) => {
              const Icon = SLOT_ICONS[key];
              const remaining = calc.cookedMeals - calc.servedMeals;
              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {getMealSlotLabel(key, lang)}
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tr('المتبقي:', 'Remaining:')} <span className="font-num font-semibold">{remaining}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr('الوجبات المطهية', 'Cooked Meals')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={MAX_MEAL_COUNT}
                        step="1"
                        dir="ltr"
                        value={draft.cookedMeals}
                        onChange={(e) => setDraft({ ...draft, cookedMeals: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr('الوجبات المقدمة', 'Served Meals')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={MAX_MEAL_COUNT}
                        step="1"
                        dir="ltr"
                        value={draft.servedMeals}
                        onChange={(e) => setDraft({ ...draft, servedMeals: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr('عدد الطلبة', 'Students')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={MAX_MEAL_COUNT}
                        step="1"
                        dir="ltr"
                        value={draft.studentCount}
                        onChange={(e) => setDraft({ ...draft, studentCount: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr(`المبلغ (${currency})`, `Amount (${currency})`)}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={MAX_MEAL_AMOUNT}
                        step="any"
                        dir="ltr"
                        value={draft.amount}
                        onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {tr('مكونات الوجبة', 'Meal Ingredients')}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={MAX_INGREDIENTS_LENGTH}
                      value={draft.ingredients}
                      onChange={(e) => setDraft({ ...draft, ingredients: e.target.value })}
                      placeholder={
                        key === 'breakfast'
                          ? tr('مثال: خبز، حليب، قهوة، زبدة، مربى...', 'e.g., bread, milk, coffee, butter, jam...')
                          : key === 'lunch'
                            ? tr('مثال: عدس، لحم، خبز، سلطة، فاكهة...', 'e.g., lentils, meat, bread, salad, fruit...')
                            : tr('مثال: أرز، دجاج، حساء، خبز، ياغورت...', 'e.g., rice, chicken, soup, bread, yogurt...')
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-relaxed resize-y"
                    />
                  </div>

                  {/* Live Cost Breakdown (Cooked / Served / Student) */}
                  <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        {tr('تكلفة الوجبة المطهية', 'Cost per cooked meal')}
                      </span>
                      <span className="font-num font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(calc.costPerCooked, currency)}
                      </span>
                    </div>
                    {calc.cookedMeals > 0 && calc.amount > 0 && (
                      <p className={`text-[10.5px] text-slate-500 dark:text-slate-400 font-num ${endAlignClass}`}>
                        {calc.amount} ÷ {calc.cookedMeals} = {calc.costPerCooked} {currency}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        {tr('تكلفة الوجبة المقدمة', 'Cost per served meal')}
                      </span>
                      <span className="font-num font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(calc.costPerServed, currency)}
                      </span>
                    </div>
                    {calc.servedMeals > 0 && calc.amount > 0 && (
                      <p className={`text-[10.5px] text-slate-500 dark:text-slate-400 font-num ${endAlignClass}`}>
                        {calc.amount} ÷ {calc.servedMeals} = {calc.costPerServed} {currency}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {tr('تكلفة الطالب الواحد', 'Cost per student')}
                      </span>
                      <span className="font-num text-base font-bold text-teal-700 dark:text-teal-400">
                        {formatMoney(calc.costPerStudent, currency)}
                      </span>
                    </div>
                    {calc.studentCount > 0 && calc.amount > 0 && (
                      <p className={`text-[10.5px] text-slate-500 dark:text-slate-400 font-num ${endAlignClass}`}>
                        {calc.amount} ÷ {calc.studentCount} = {calc.costPerStudent} {currency}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Combined Daily Totals Bar */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
              <div>
                <p className="text-slate-500">{tr('إجمالي المطهية / المقدمة', 'Total Cooked / Served')}</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {liveTotals.totalCooked} / {liveTotals.totalServed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{tr('إجمالي الطلبة', 'Total Students')}</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {liveTotals.totalStudents}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{tr('إجمالي المبلغ', 'Total Amount')}</p>
                <p className="font-num text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatMoney(liveTotals.totalAmount, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{tr('متوسط الوجبة المطهية', 'Avg. / Cooked')}</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatMoney(liveTotals.avgCostPerCooked, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{tr('متوسط الوجبة المقدمة', 'Avg. / Served')}</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatMoney(liveTotals.avgCostPerServed, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{tr('متوسط تكلفة الطالب', 'Avg. Cost / Student')}</p>
                <p className="font-num text-base font-bold text-teal-700 dark:text-teal-400 mt-0.5">
                  {formatMoney(liveTotals.avgCostPerStudent, currency)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 min-h-[42px]"
              >
                {tr('إلغاء', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
              >
                <Save className="h-4 w-4" />
                <span>
                  {saving
                    ? tr('جارٍ الحفظ...', 'Saving...')
                    : editingReport
                      ? tr('تحديث التقرير', 'Update Report')
                      : tr('حفظ اليوم', 'Save Day')}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Saved Daily Records Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {tr(`السجل اليومي للوجبات (${reports.length})`, `Daily Meal Log (${reports.length})`)}
          </h2>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className={`w-full text-sm ${alignClass}`}>
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                <th className="py-3 px-4 whitespace-nowrap">{tr('التاريخ', 'Date')}</th>
                {isAdmin && <th className="py-3 px-4 whitespace-nowrap">{tr('المسؤول / الوحدة', 'Owner / Unit')}</th>}
                <th className="py-3 px-4 whitespace-nowrap">{tr('فطور الصباح', 'Breakfast')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{tr('وجبة الغداء', 'Lunch')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{tr('وجبة العشاء', 'Dinner')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{tr('إجمالي المبلغ', 'Total Amount')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{tr('متوسط التكلفة', 'Avg. Costs')}</th>
                <th className={`py-3 px-4 whitespace-nowrap ${endAlignClass}`}>{tr('إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors align-top">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-slate-900 dark:text-white">{formatDateArabic(r.date, lang)}</p>
                    <p className={`text-[11px] text-slate-400 font-num ${alignClass}`}>{r.date}</p>
                    {r.notes && (
                      <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400 max-w-[160px] whitespace-normal break-words">
                        {r.notes}
                      </p>
                    )}
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.ownerName}</p>
                      <p className="text-[11px] text-slate-500">{r.unitName}</p>
                    </td>
                  )}
                  {([r.breakfast, r.lunch, r.dinner] as const).map((meal, idx) => (
                    <td key={idx} className="py-3 px-4 text-xs min-w-[175px] max-w-[230px]">
                      <p className="font-num font-bold text-slate-900 dark:text-white">
                        {formatMoney(meal.amount, currency)}
                      </p>
                      <div className="mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        <p>
                          {tr('مطهية:', 'Cooked:')}{' '}
                          <span className="font-num font-medium text-slate-800 dark:text-slate-200">
                            {formatMoney(meal.costPerCooked, currency)}
                          </span>
                        </p>
                        <p>
                          {tr('مقدمة:', 'Served:')}{' '}
                          <span className="font-num font-medium text-slate-800 dark:text-slate-200">
                            {formatMoney(meal.costPerServed, currency)}
                          </span>
                        </p>
                        <p>
                          {tr('طالب:', 'Student:')}{' '}
                          <span className="font-num font-semibold text-teal-700 dark:text-teal-400">
                            {formatMoney(meal.costPerStudent, currency)}
                          </span>
                        </p>
                        <p className="text-[10.5px] text-slate-500">
                          {meal.servedMeals}/{meal.cookedMeals} · {meal.studentCount} {tr('طالب', 'students')}
                        </p>
                      </div>
                      {meal.ingredients && (
                        <p className="mt-1.5 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-600 dark:text-slate-300 whitespace-normal break-words leading-snug">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {tr('المكونات:', 'Ingredients:')}
                          </span>{' '}
                          {meal.ingredients}
                        </p>
                      )}
                    </td>
                  ))}
                  <td className={`py-3 px-4 font-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap ${alignClass}`}>
                    {formatMoney(r.totalAmount, currency)}
                  </td>
                  <td className={`py-3 px-4 text-[11px] whitespace-nowrap ${alignClass}`}>
                    <div className="space-y-0.5">
                      <p className="text-slate-600 dark:text-slate-400">
                        {tr('مطهية:', 'Cooked:')}{' '}
                        <span className="font-num font-medium text-slate-800 dark:text-slate-200">
                          {formatMoney(r.avgCostPerCooked, currency)}
                        </span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-400">
                        {tr('مقدمة:', 'Served:')}{' '}
                        <span className="font-num font-medium text-slate-800 dark:text-slate-200">
                          {formatMoney(r.avgCostPerServed, currency)}
                        </span>
                      </p>
                      <p className="font-bold text-teal-700 dark:text-teal-400">
                        {tr('طالب:', 'Student:')}{' '}
                        <span className="font-num">{formatMoney(r.avgCostPerStudent, currency)}</span>
                      </p>
                    </div>
                  </td>
                  <td className={`py-3 px-4 whitespace-nowrap ${endAlignClass}`}>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                        aria-label={tr('تعديل التقرير', 'Edit report')}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteReport(r)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        aria-label={tr('حذف التقرير', 'Delete report')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {reports.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="py-10 text-center text-sm text-slate-500">
                    {tr(
                      'لم تقم بتسجيل أي وجبات بعد. ابدأ بإدخال بيانات اليوم في النموذج أعلاه.',
                      "No meals logged yet. Start by entering today's data in the form above.",
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
