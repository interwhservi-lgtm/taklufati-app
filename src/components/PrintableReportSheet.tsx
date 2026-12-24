import { BrandLogo } from './BrandLogo.tsx';
import type { PrintReportInput, PrintReportRow } from '../lib/printReport.ts';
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
  alignClass,
}: {
  amountText: string;
  subText: string;
  costs?: string[];
  ingredients?: string;
  ingredientsLabel: string;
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
      {ingredients && (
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
              {isEn
                ? 'Official report of cooked, served & per-student meal costs and ingredients'
                : 'تقرير رسمي لتكلفة الوجبات المطهية والمقدمة وحصة الطالب والمكونات'}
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

      {/* Table */}
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse table-fixed text-[10px] ${alignClass}`}>
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="w-[12%] border border-slate-300 py-1.5 px-2 font-bold">
                {isEn ? 'Period' : 'الفترة'}
              </th>
              <th className="w-[18%] border border-slate-300 py-1.5 px-2 font-bold">
                {isEn ? 'Breakfast' : 'فطور الصباح'}
              </th>
              <th className="w-[18%] border border-slate-300 py-1.5 px-2 font-bold">
                {isEn ? 'Lunch' : 'وجبة الغداء'}
              </th>
              <th className="w-[18%] border border-slate-300 py-1.5 px-2 font-bold">
                {isEn ? 'Dinner' : 'وجبة العشاء'}
              </th>
              <th className="w-[7.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                {isEn ? 'Cooked / Served' : 'المطهية / المقدمة'}
              </th>
              <th className="w-[7.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                {isEn ? 'Students' : 'عدد الطلبة'}
              </th>
              <th className="w-[7.5%] border border-slate-300 py-1.5 px-1.5 font-bold">
                {isEn ? 'Total Amount' : 'إجمالي المبلغ'}
              </th>
              <th className="w-[11.5%] border border-slate-300 py-1.5 px-2 font-bold">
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
                      alignClass={alignClass}
                    />
                  </td>
                  <td className={`border border-slate-300 py-1.5 px-1.5 font-num align-middle ${alignClass}`}>
                    {r.cookedServed}
                  </td>
                  <td className={`border border-slate-300 py-1.5 px-1.5 font-num align-middle ${alignClass}`}>
                    {r.students}
                  </td>
                  <td className={`border border-slate-300 py-1.5 px-1.5 font-num font-bold text-emerald-700 align-middle ${alignClass}`}>
                    {r.totalAmount}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2 align-middle">
                    <AvgCostsCell row={r} isEn={isEn} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="border border-slate-300 py-6 text-center text-slate-500">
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
                    alignClass={alignClass}
                  />
                </td>
                <td className="border border-slate-300 py-2 px-2">
                  <MealCell
                    amountText={data.grandRow.lunchText}
                    subText={data.grandRow.lunchSub}
                    costs={data.grandRow.lunchCosts}
                    ingredientsLabel={ingredientsLabel}
                    alignClass={alignClass}
                  />
                </td>
                <td className="border border-slate-300 py-2 px-2">
                  <MealCell
                    amountText={data.grandRow.dinnerText}
                    subText={data.grandRow.dinnerSub}
                    costs={data.grandRow.dinnerCosts}
                    ingredientsLabel={ingredientsLabel}
                    alignClass={alignClass}
                  />
                </td>
                <td className={`border border-slate-300 py-2 px-1.5 font-num align-middle ${alignClass}`}>
                  {data.grandRow.cookedServed}
                </td>
                <td className={`border border-slate-300 py-2 px-1.5 font-num align-middle ${alignClass}`}>
                  {data.grandRow.students}
                </td>
                <td className={`border border-slate-300 py-2 px-1.5 font-num text-emerald-700 align-middle ${alignClass}`}>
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
