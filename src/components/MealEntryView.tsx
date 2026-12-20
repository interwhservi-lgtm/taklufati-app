import React, { useMemo, useState } from 'react';
import { Coffee, Edit3, Moon, Plus, Save, Sun, Trash2, X } from 'lucide-react';
import {
  MEAL_SLOT_LABELS,
  ROLE_LABELS,
  computeMealEntry,
  computeReportTotals,
  type DailyReport,
  type MealSlotKey,
  type UserPublic,
} from '../types.ts';
import { formatDateArabic, formatMoney } from '../lib/format.ts';

interface MealDraft {
  cookedMeals: string;
  servedMeals: string;
  studentCount: string;
  amount: string;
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
    breakfast: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number };
    lunch: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number };
    dinner: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number };
    notes: string;
  }) => Promise<boolean>;
  onDeleteReport: (report: DailyReport) => Promise<void>;
}

const EMPTY_MEAL: MealDraft = {
  cookedMeals: '0',
  servedMeals: '0',
  studentCount: '0',
  amount: '0',
};

const SLOT_ICONS: Record<MealSlotKey, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Sun,
  dinner: Moon,
};

function toDraft(m?: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number }): MealDraft {
  if (!m) return { ...EMPTY_MEAL };
  return {
    cookedMeals: String(m.cookedMeals),
    servedMeals: String(m.servedMeals),
    studentCount: String(m.studentCount),
    amount: String(m.amount),
  };
}

function parseDraft(d: MealDraft) {
  return computeMealEntry({
    cookedMeals: Number(d.cookedMeals) || 0,
    servedMeals: Number(d.servedMeals) || 0,
    studentCount: Number(d.studentCount) || 0,
    amount: Number(d.amount) || 0,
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
        },
        lunch: {
          cookedMeals: Number(lunch.cookedMeals) || 0,
          servedMeals: Number(lunch.servedMeals) || 0,
          studentCount: Number(lunch.studentCount) || 0,
          amount: Number(lunch.amount) || 0,
        },
        dinner: {
          cookedMeals: Number(dinner.cookedMeals) || 0,
          servedMeals: Number(dinner.servedMeals) || 0,
          studentCount: Number(dinner.studentCount) || 0,
          amount: Number(dinner.amount) || 0,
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
            {currentUser.unitName} · {ROLE_LABELS[currentUser.role]} ({currentUser.fullName})
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            تسجيل وحساب تكلفة الوجبات
          </h1>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة يوم جديد</span>
          </button>
        )}
      </div>

      {/* KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">مبلغ اليوم ({formatDateArabic(todayStr)})</p>
          <p className="mt-2 font-num text-2xl font-semibold text-slate-900 dark:text-white text-right">
            {formatMoney(quickStats.todayAmount, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            عدد الطلبة اليوم: {quickStats.todayStudents.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">مجموع الشهر الحالي</p>
          <p className="mt-2 font-num text-2xl font-semibold text-emerald-700 dark:text-emerald-400 text-right">
            {formatMoney(quickStats.monthAmount, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            الوجبات المقدمة: {quickStats.monthServed.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">متوسط تكلفة الطالب الواحد (الشهر)</p>
          <p className="mt-2 font-num text-2xl font-semibold text-teal-700 dark:text-teal-400 text-right">
            {formatMoney(quickStats.monthAvgPerStudent, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            إجمالي الطلبة المسجلين: {quickStats.monthStudents.toLocaleString('en-US')}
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
                {editingReport ? `تعديل تقرير يوم ${formatDateArabic(editingReport.date)}` : 'تسجيل وجبات اليوم (فطور · غداء · عشاء)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                أدخل لكل وجبة: المطهية، المقدمة، عدد الطلبة، والمبلغ — ويُحسب نصيب الطالب الواحد تلقائياً (المبلغ ÷ عدد الطلبة).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="إغلاق النموذج"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">التاريخ</label>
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
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">تسجيل باسم المستخدم</label>
                <select
                  value={selectedOwnerId}
                  onChange={(e) => setSelectedOwnerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[44px]"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} — {u.unitName} ({ROLE_LABELS[u.role]})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isAdmin && !editingReport && users.length > 0 ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">ملاحظات اليوم (اختياري)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: وجبة خاصة أو ملاحظة حول عدد الحضور..."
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
                        {MEAL_SLOT_LABELS[key]}
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      المتبقي: <span className="font-num font-semibold">{remaining}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        الوجبات المطهية
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        dir="ltr"
                        value={draft.cookedMeals}
                        onChange={(e) => setDraft({ ...draft, cookedMeals: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        الوجبات المقدمة
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        dir="ltr"
                        value={draft.servedMeals}
                        onChange={(e) => setDraft({ ...draft, servedMeals: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        عدد الطلبة
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        dir="ltr"
                        value={draft.studentCount}
                        onChange={(e) => setDraft({ ...draft, studentCount: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        المبلغ ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        dir="ltr"
                        value={draft.amount}
                        onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-num text-left min-h-[42px]"
                      />
                    </div>
                  </div>

                  {/* Live Per-Student Cost Formula Result */}
                  <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      تكلفة الطالب الواحد
                    </span>
                    <span className="font-num text-base font-bold text-teal-700 dark:text-teal-400">
                      {formatMoney(calc.costPerStudent, currency)}
                    </span>
                  </div>
                  {calc.studentCount > 0 && calc.amount > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 text-left font-num">
                      {calc.amount} ÷ {calc.studentCount} = {calc.costPerStudent} {currency}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Combined Daily Totals Bar */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <p className="text-slate-500">إجمالي المطهية / المقدمة</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {liveTotals.totalCooked} / {liveTotals.totalServed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">إجمالي الطلبة</p>
                <p className="font-num text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {liveTotals.totalStudents}
                </p>
              </div>
              <div>
                <p className="text-slate-500">إجمالي المبلغ</p>
                <p className="font-num text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatMoney(liveTotals.totalAmount, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">متوسط تكلفة الطالب</p>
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
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'جارٍ الحفظ...' : editingReport ? 'تحديث التقرير' : 'حفظ اليوم'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Saved Daily Records Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            السجل اليومي للوجبات ({reports.length})
          </h2>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                {isAdmin && <th className="py-3 px-4 whitespace-nowrap">المسؤول / الوحدة</th>}
                <th className="py-3 px-4 whitespace-nowrap">فطور الصباح (للطالب)</th>
                <th className="py-3 px-4 whitespace-nowrap">الغداء (للطالب)</th>
                <th className="py-3 px-4 whitespace-nowrap">العشاء (للطالب)</th>
                <th className="py-3 px-4 whitespace-nowrap">إجمالي المبلغ</th>
                <th className="py-3 px-4 whitespace-nowrap">متوسط الطالب</th>
                <th className="py-3 px-4 whitespace-nowrap text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-slate-900 dark:text-white">{formatDateArabic(r.date)}</p>
                    <p className="text-[11px] text-slate-400 font-num text-right">{r.date}</p>
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.ownerName}</p>
                      <p className="text-[11px] text-slate-500">{r.unitName}</p>
                    </td>
                  )}
                  <td className="py-3 px-4 whitespace-nowrap text-xs">
                    <p className="font-num font-semibold text-slate-900 dark:text-white">
                      {formatMoney(r.breakfast.costPerStudent, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      مقدمة: {r.breakfast.servedMeals}/{r.breakfast.cookedMeals} · {r.breakfast.studentCount} طالب
                    </p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs">
                    <p className="font-num font-semibold text-slate-900 dark:text-white">
                      {formatMoney(r.lunch.costPerStudent, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      مقدمة: {r.lunch.servedMeals}/{r.lunch.cookedMeals} · {r.lunch.studentCount} طالب
                    </p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs">
                    <p className="font-num font-semibold text-slate-900 dark:text-white">
                      {formatMoney(r.dinner.costPerStudent, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      مقدمة: {r.dinner.servedMeals}/{r.dinner.cookedMeals} · {r.dinner.studentCount} طالب
                    </p>
                  </td>
                  <td className="py-3 px-4 font-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap text-right">
                    {formatMoney(r.totalAmount, currency)}
                  </td>
                  <td className="py-3 px-4 font-num text-xs font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap text-right">
                    {formatMoney(r.avgCostPerStudent, currency)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-left">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                        aria-label="تعديل التقرير"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteReport(r)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        aria-label="حذف التقرير"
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
                    لم تقم بتسجيل أي وجبات بعد. ابدأ بإدخال بيانات اليوم في النموذج أعلاه.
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
