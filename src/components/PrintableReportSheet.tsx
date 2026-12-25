import { BrandLogo } from './BrandLogo.tsx';
import type {
  PrintMealSection,
  PrintReportInput,
  PrintReportRow,
} from '../lib/printReport.ts';
import type { Language } from '../lib/i18n.tsx';

interface PrintableReportSheetProps {
  data: PrintReportInput;
  printedAt: Date;
  lang?: Language;
}

function MealCell({
  amountText,
  subText,
  costs,
  ingredients,
  ingredientsLabel,
  showIngredients,
  alignClass,
}: {
  amountText: string;
  subText: string;
  costs?: string[];
  ingredients?: string;
  ingredientsLabel: string;
  showIngredients: boolean;
  alignClass: string;
}) {
  return (
    <div className="space-y-0.5 leading-snug">
      <div className={`font-num font-bold text-slate-900 ${alignClass}`}>{amountText}</div>
      {costs &&
        costs.map((line, i) => (
          <div key={i} className="text-[9.5px] text-slate-700">
            {line}
          </div>
        ))}
      {subText && <div className="text-[9px] text-slate-500">{subText}</div>}
      {showIngredients && ingredients && (
        <div className="mt-1 pt-1 border-t border-dashed border-slate-300 text-[9px] text-slate-700 whitespace-normal break-words">
          <strong className="text-slate-900">{ingredientsLabel}:</strong> {ingredients}
        </div>
      )}
    </div>
  );
}

function AvgCostsCell({ row, isEn }: { row: PrintReportRow; isEn: boolean }) {
  return (
    <div className="space-y-0.5 text-[9.5px] leading-snug">
      {row.avgCookedCost && (
        <div className="text-slate-700">
          <strong className="text-slate-800">{isEn ? 'Cooked:' : 'مطهية:'}</strong>{' '}
          <span className="font-num">{row.avgCookedCost}</span>
        </div>
      )}
      {row.avgServedCost && (
        <div className="text-slate-700">
          <strong className="text-slate-800">{isEn ? 'Served:' : 'مقدمة:'}</strong>{' '}
          <span className="font-num">{row.avgServedCost}</span>
        </div>
      )}
      <div className="font-bold text-teal-700">
        {isEn ? 'Student:' : 'طالب:'} <span className="font-num">{row.avgCost}</span>
      </div>
    </div>
  );
}

function CostFormulaCell({
  cost,
  formula,
  highlight,
  alignClass,
}: {
  cost: string;
  formula?: string;
  highlight?: boolean;
  alignClass: string;
}) {
  return (
    <div className={alignClass}>
      <div className={`font-num font-bold ${highlight ? 'text-teal-700' : 'text-slate-900'}`}>
        {cost}
      </div>
      {formula && (
        <div className="font-num text-[8.5px] text-slate-500 mt-0.5">{formula}</div>
      )}
    </div>
  );
}

function SeparateMealTables({
  sections,
  data,
  isEn,
  alignClass,
}: {
  sections: PrintMealSection[];
  data: PrintReportInput;
  isEn: boolean;
  alignClass: string;
}) {
  const notesLabel = isEn ? 'Note' : 'ملاحظة';

  return (
    <div className="space-y-5 print:space-y-0">
      {sections.map((sec, idx) => (
        <section
          key={sec.key}
          className={idx > 0 ? 'print:break-before-page' : ''}
        >
          <div className="flex items-center justify-between gap-3 bg-teal-50 border border-teal-200 border-b-2 border-b-teal-700 rounded-t-lg px-3 py-2 print:break-after-avoid">
            <div>
              <h3 className="font-display text-sm font-extrabold text-teal-700 leading-tight">
                {sec.title}
              </h3>
              <p className="text-[9.5px] text-slate-600 mt-0.5">
                {data.appTitle} · {data.periodTitle} · {data.ownerLabel}
              </p>
            </div>
            <div className="text-xs text-slate-800 shrink-0">
              <span>{isEn ? 'Meal Total:' : 'إجمالي الوجبة:'}</span>{' '}
              <strong className="font-num text-emerald-700">{sec.totalAmountLabel}</strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className={`w-full border-collapse table-fixed text-[10px] ${alignClass}`}>
              <thead className="print:table-header-group">
                <tr className="bg-slate-100 text-slate-800">
                  <th className="w-[13%] border border-slate-300 py-1.5 px-2 font-bold">
                    {isEn ? 'Date' : 'التاريخ'}
                  </th>
                  <th className="w-[23%] border border-slate-300 py-1.5 px-2 font-bold">
                    {isEn ? 'Meal Ingredients' : 'مكونات الوجبة'}
                  </th>
                  <th className="w-[10%] border border-slate-300 py-1.5 px-1.5 font-bold">
                    {isEn ? 'Amount' : 'المبلغ'}
                  </th>
                  <th className="w-[6.5%] border border-slate-300 py-1.5 px-1 font-bold">
                    {isEn ? 'Cooked' : 'المطهية'}
                  </th>
                  <th className="w-[6.5%] border border-slate-300 py-1.5 px-1 font-bold">
                    {isEn ? 'Served' : 'المقدمة'}
                  </th>
                  <th className="w-[6.5%] border border-slate-300 py-1.5 px-1 font-bold">
                    {isEn ? 'Students' : 'الطلبة'}
                  </th>
                  <th className="w-[11.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                    {isEn ? 'Cost / Cooked' : 'تكلفة المطهية'}
                  </th>
                  <th className="w-[11.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                    {isEn ? 'Cost / Served' : 'تكلفة المقدمة'}
                  </th>
                  <th className="w-[11.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                    {isEn ? 'Cost / Student' : 'تكلفة الطالب'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sec.rows.length > 0 ? (
                  sec.rows.map((r, i) => (
                    <tr
                      key={`${sec.key}-${r.label}-${i}`}
                      className="bg-white align-top print-break-inside-avoid"
                    >
                      <td className="border border-slate-300 py-1.5 px-2 break-words">
                        <div className="font-bold text-slate-900">{r.label}</div>
                        {r.subLabel && (
                          <div className="text-[9px] text-slate-500 mt-0.5">{r.subLabel}</div>
                        )}
                        {r.notes && (
                          <div className="mt-1 pt-1 border-t border-dashed border-slate-300 text-[8.5px] text-slate-700 break-words">
                            <strong className="text-slate-900">{notesLabel}:</strong> {r.notes}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-[9.5px] text-slate-700 whitespace-normal break-words leading-relaxed">
                        {r.ingredients || '—'}
                      </td>
                      <td className={`border border-slate-300 py-1.5 px-1.5 font-num font-bold text-emerald-700 align-middle ${alignClass}`}>
                        {r.amount}
                      </td>
                      <td className={`border border-slate-300 py-1.5 px-1 font-num align-middle ${alignClass}`}>
                        {r.cookedMeals}
                      </td>
                      <td className={`border border-slate-300 py-1.5 px-1 font-num align-middle ${alignClass}`}>
                        {r.servedMeals}
                      </td>
                      <td className={`border border-slate-300 py-1.5 px-1 font-num align-middle ${alignClass}`}>
                        {r.studentCount}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-1.5 align-middle">
                        <CostFormulaCell
                          cost={r.costPerCooked}
                          formula={r.cookedFormula}
                          alignClass={alignClass}
                        />
                      </td>
                      <td className="border border-slate-300 py-1.5 px-1.5 align-middle">
                        <CostFormulaCell
                          cost={r.costPerServed}
                          formula={r.servedFormula}
                          alignClass={alignClass}
                        />
                      </td>
                      <td className="border border-slate-300 py-1.5 px-1.5 align-middle">
                        <CostFormulaCell
                          cost={r.costPerStudent}
                          formula={r.studentFormula}
                          highlight
                          alignClass={alignClass}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="border border-slate-300 py-5 text-center text-slate-500"
                    >
                      {isEn
                        ? 'No data recorded for this meal.'
                        : 'لا توجد بيانات مسجلة لهذه الوجبة.'}
                    </td>
                  </tr>
                )}

                {sec.grandRow && (
                  <tr className="bg-teal-50 font-extrabold border-t-2 border-teal-700 print-break-inside-avoid">
                    <td className="border border-slate-300 py-2 px-2 text-slate-900 align-middle">
                      {sec.grandRow.label}
                    </td>
                    <td className="border border-slate-300 py-2 px-2 text-slate-400 align-middle">
                      —
                    </td>
                    <td className={`border border-slate-300 py-2 px-1.5 font-num text-emerald-700 align-middle ${alignClass}`}>
                      {sec.grandRow.amount}
                    </td>
                    <td className={`border border-slate-300 py-2 px-1 font-num align-middle ${alignClass}`}>
                      {sec.grandRow.cookedMeals}
                    </td>
                    <td className={`border border-slate-300 py-2 px-1 font-num align-middle ${alignClass}`}>
                      {sec.grandRow.servedMeals}
                    </td>
                    <td className={`border border-slate-300 py-2 px-1 font-num align-middle ${alignClass}`}>
                      {sec.grandRow.studentCount}
                    </td>
                    <td className="border border-slate-300 py-2 px-1.5 align-middle">
                      <CostFormulaCell
                        cost={sec.grandRow.costPerCooked}
                        formula={sec.grandRow.cookedFormula}
                        alignClass={alignClass}
                      />
                    </td>
                    <td className="border border-slate-300 py-2 px-1.5 align-middle">
                      <CostFormulaCell
                        cost={sec.grandRow.costPerServed}
                        formula={sec.grandRow.servedFormula}
                        alignClass={alignClass}
                      />
                    </td>
                    <td className="border border-slate-300 py-2 px-1.5 align-middle">
                      <CostFormulaCell
                        cost={sec.grandRow.costPerStudent}
                        formula={sec.grandRow.studentFormula}
                        highlight
                        alignClass={alignClass}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

export function PrintableReportSheet({
  data,
  printedAt,
  lang = 'ar',
}: PrintableReportSheetProps) {
  const isEn = lang === 'en';
  const printDate = printedAt.toLocaleDateString(isEn ? 'en-US' : 'ar-DZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const printTime = printedAt.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const alignClass = isEn ? 'text-left' : 'text-right';
  const metaAlignClass = isEn ? 'text-right' : 'text-left';
  const ingredientsLabel = isEn ? 'Ingredients' : 'المكونات';
  const notesLabel = isEn ? 'Note' : 'ملاحظة';
  const hasSeparateMeals = Boolean(data.mealSections && data.mealSections.length > 0);
  const showIngredients = Boolean(data.showIngredients);

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="bg-white text-slate-900 p-5 sm:p-7 print:p-0 font-sans"
    >
      {/* Header with logo, title, print date & time */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-teal-700 pb-3.5 mb-4">
        <div className="flex items-center gap-3">
          <BrandLogo size={46} />
          <div>
            <p className="font-display text-lg font-extrabold text-slate-900 leading-tight">
              {data.appTitle}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {hasSeparateMeals
                ? isEn
                  ? 'Daily official report — separate table per meal with ingredients and cost breakdown'
                  : 'تقرير يومي رسمي — جدول مستقل لكل وجبة مع المكونات وتقسيم المبلغ'
                : isEn
                  ? 'Official report of cooked, served & per-student meal costs'
                  : 'تقرير رسمي لتكلفة الوجبات المطهية والمقدمة وحصة الطالب الواحد'}
            </p>
          </div>
        </div>
        <div className={`${metaAlignClass} text-[11px] text-slate-700 space-y-0.5 shrink-0`}>
          <p>
            <strong className="text-slate-900">
              {isEn ? 'Print date:' : 'تاريخ الطباعة:'}
            </strong>{' '}
            {printDate}
          </p>
          <p>
            <strong className="text-slate-900">
              {isEn ? 'Print time:' : 'وقت الطباعة:'}
            </strong>{' '}
            <span className="font-num">{printTime}</span>
          </p>
        </div>
      </div>

      {/* Period & Owner */}
      <div className="mb-3.5">
        <h2 className="font-display text-base font-bold text-teal-700">
          {data.periodTitle}
        </h2>
        <p className="text-[11px] text-slate-600 mt-0.5">
          {isEn ? 'Responsible / Unit:' : 'المسؤول / الوحدة:'} {data.ownerLabel}
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {data.summaryCards.map((c) => (
          <div
            key={c.label}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
          >
            <p className="text-[10.5px] font-bold text-slate-600">{c.label}</p>
            <p className={`mt-0.5 font-num text-sm font-extrabold text-slate-900 ${alignClass}`}>
              {c.value}
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-600">{c.sub}</p>
            {c.extraLines &&
              c.extraLines.map((line, idx) => (
                <p key={idx} className="text-[9.5px] text-slate-600 leading-snug">
                  {line}
                </p>
              ))}
          </div>
        ))}
      </div>

      {/* Table(s) */}
      {hasSeparateMeals ? (
        <SeparateMealTables
          sections={data.mealSections!}
          data={data}
          isEn={isEn}
          alignClass={alignClass}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full border-collapse table-fixed text-[10px] ${alignClass}`}>
            <thead>
              <tr className="bg-slate-100 text-slate-800">
                <th className="w-[14%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Period' : 'الفترة'}
                </th>
                <th className="w-[20%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Breakfast' : 'فطور الصباح'}
                </th>
                <th className="w-[20%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Lunch' : 'وجبة الغداء'}
                </th>
                <th className="w-[20%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Dinner' : 'وجبة العشاء'}
                </th>
                <th className="w-[12%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Total Amount' : 'إجمالي المبلغ'}
                </th>
                <th className="w-[14%] border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Avg. Costs' : 'متوسط التكلفة'}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length > 0 ? (
                data.rows.map((r, i) => (
                  <tr key={`${r.label}-${i}`} className="bg-white align-top print-break-inside-avoid">
                    <td className="border border-slate-300 py-1.5 px-2 break-words">
                      <div className="font-bold text-slate-900">{r.label}</div>
                      {r.subLabel && <div className="text-[9px] text-slate-500 mt-0.5">{r.subLabel}</div>}
                      {r.notes && (
                        <div className="mt-1 pt-1 border-t border-dashed border-slate-300 text-[9px] text-slate-700 break-words">
                          <strong className="text-slate-900">{notesLabel}:</strong> {r.notes}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2">
                      <MealCell
                        amountText={r.breakfastText}
                        subText={r.breakfastSub}
                        costs={r.breakfastCosts}
                        ingredients={r.breakfastIngredients}
                        ingredientsLabel={ingredientsLabel}
                        showIngredients={showIngredients}
                        alignClass={alignClass}
                      />
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2">
                      <MealCell
                        amountText={r.lunchText}
                        subText={r.lunchSub}
                        costs={r.lunchCosts}
                        ingredients={r.lunchIngredients}
                        ingredientsLabel={ingredientsLabel}
                        showIngredients={showIngredients}
                        alignClass={alignClass}
                      />
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2">
                      <MealCell
                        amountText={r.dinnerText}
                        subText={r.dinnerSub}
                        costs={r.dinnerCosts}
                        ingredients={r.dinnerIngredients}
                        ingredientsLabel={ingredientsLabel}
                        showIngredients={showIngredients}
                        alignClass={alignClass}
                      />
                    </td>
                    <td className={`border border-slate-300 py-1.5 px-2 font-num font-bold text-emerald-700 align-middle ${alignClass}`}>
                      {r.totalAmount}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2 align-middle">
                      <AvgCostsCell row={r} isEn={isEn} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="border border-slate-300 py-6 text-center text-slate-500">
                    {isEn ? 'No data recorded for this period.' : 'لا توجد بيانات مسجلة ضمن هذه الفترة.'}
                  </td>
                </tr>
              )}
              {data.grandRow && (
                <tr className="bg-teal-50 font-extrabold border-t-2 border-teal-700 print-break-inside-avoid">
                  <td className="border border-slate-300 py-2 px-2 text-slate-900 align-middle">
                    {data.grandRow.label}
                  </td>
                  <td className="border border-slate-300 py-2 px-2">
                    <MealCell
                      amountText={data.grandRow.breakfastText}
                      subText={data.grandRow.breakfastSub}
                      costs={data.grandRow.breakfastCosts}
                      ingredientsLabel={ingredientsLabel}
                      showIngredients={false}
                      alignClass={alignClass}
                    />
                  </td>
                  <td className="border border-slate-300 py-2 px-2">
                    <MealCell
                      amountText={data.grandRow.lunchText}
                      subText={data.grandRow.lunchSub}
                      costs={data.grandRow.lunchCosts}
                      ingredientsLabel={ingredientsLabel}
                      showIngredients={false}
                      alignClass={alignClass}
                    />
                  </td>
                  <td className="border border-slate-300 py-2 px-2">
                    <MealCell
                      amountText={data.grandRow.dinnerText}
                      subText={data.grandRow.dinnerSub}
                      costs={data.grandRow.dinnerCosts}
                      ingredientsLabel={ingredientsLabel}
                      showIngredients={false}
                      alignClass={alignClass}
                    />
                  </td>
                  <td className={`border border-slate-300 py-2 px-2 font-num text-emerald-700 align-middle ${alignClass}`}>
                    {data.grandRow.totalAmount}
                  </td>
                  <td className="border border-slate-300 py-2 px-2 align-middle">
                    <AvgCostsCell row={data.grandRow} isEn={isEn} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Signatures */}
      <div className="grid grid-cols-2 gap-12 mt-10 text-center text-xs font-bold text-slate-800 print-break-inside-avoid">
        <div>
          <p>{isEn ? 'Officer / Storekeeper Signature' : 'إمضاء المسؤول / أمين المخزني'}</p>
          <div className="mt-10 border-t border-slate-500 w-44 mx-auto" />
        </div>
        <div>
          <p>{isEn ? 'Department Head / Admin Signature' : 'إمضاء رئيس المصلحة / المدير'}</p>
          <div className="mt-10 border-t border-slate-500 w-44 mx-auto" />
        </div>
      </div>
    </div>
  );
}
