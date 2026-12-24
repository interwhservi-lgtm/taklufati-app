import { BrandLogo } from './BrandLogo.tsx';
import type { PrintReportInput } from '../lib/printReport.ts';
import type { Language } from '../lib/i18n.tsx';

interface PrintableReportSheetProps {
  data: PrintReportInput;
  printedAt: Date;
  lang?: Language;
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

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="bg-white text-slate-900 p-6 sm:p-8 print:p-0 font-sans"
    >
      {/* Header with logo, title, print date & time */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-teal-700 pb-4 mb-5">
        <div className="flex items-center gap-3">
          <BrandLogo size={48} />
          <div>
            <p className="font-display text-lg font-extrabold text-slate-900 leading-tight">
              {data.appTitle}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {isEn
                ? 'Official report of served meals cost and per-student share'
                : 'تقرير رسمي لتكلفة الوجبات المقدمة وحصة الطالب الواحد'}
            </p>
          </div>
        </div>
        <div className={`${metaAlignClass} text-xs text-slate-700 space-y-1 shrink-0`}>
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
      <div className="mb-4">
        <h2 className="font-display text-base sm:text-lg font-bold text-teal-700">
          {data.periodTitle}
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          {isEn ? 'Responsible / Unit:' : 'المسؤول / الوحدة:'} {data.ownerLabel}
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
        {data.summaryCards.map((c) => (
          <div
            key={c.label}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5"
          >
            <p className="text-[11px] font-semibold text-slate-600">{c.label}</p>
            <p className={`mt-1 font-num text-sm font-extrabold text-slate-900 ${alignClass}`}>
              {c.value}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse text-[11px] ${alignClass}`}>
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Period' : 'الفترة'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Breakfast' : 'فطور الصباح'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Lunch' : 'وجبة الغداء'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Dinner' : 'وجبة العشاء'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Cooked / Served' : 'المطهية / المقدمة'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Students' : 'عدد الطلبة'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Total Amount' : 'إجمالي المبلغ'}
              </th>
              <th className="border border-slate-300 py-2 px-2.5 font-bold whitespace-nowrap">
                {isEn ? 'Cost / Student' : 'تكلفة الطالب'}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.length > 0 ? (
              data.rows.map((r, i) => (
                <tr key={`${r.label}-${i}`} className="bg-white">
                  <td className="border border-slate-300 py-2 px-2.5 font-bold text-slate-900 whitespace-nowrap">
                    {r.label}
                  </td>
                  <td className="border border-slate-300 py-2 px-2.5 whitespace-nowrap">
                    <div className={`font-num font-semibold ${alignClass}`}>{r.breakfastText}</div>
                    <div className="text-[10px] text-slate-500">{r.breakfastSub}</div>
                  </td>
                  <td className="border border-slate-300 py-2 px-2.5 whitespace-nowrap">
                    <div className={`font-num font-semibold ${alignClass}`}>{r.lunchText}</div>
                    <div className="text-[10px] text-slate-500">{r.lunchSub}</div>
                  </td>
                  <td className="border border-slate-300 py-2 px-2.5 whitespace-nowrap">
                    <div className={`font-num font-semibold ${alignClass}`}>{r.dinnerText}</div>
                    <div className="text-[10px] text-slate-500">{r.dinnerSub}</div>
                  </td>
                  <td className={`border border-slate-300 py-2 px-2.5 font-num ${alignClass} whitespace-nowrap`}>
                    {r.cookedServed}
                  </td>
                  <td className={`border border-slate-300 py-2 px-2.5 font-num ${alignClass} whitespace-nowrap`}>
                    {r.students}
                  </td>
                  <td className={`border border-slate-300 py-2 px-2.5 font-num font-bold text-emerald-700 ${alignClass} whitespace-nowrap`}>
                    {r.totalAmount}
                  </td>
                  <td className={`border border-slate-300 py-2 px-2.5 font-num font-bold text-teal-700 ${alignClass} whitespace-nowrap`}>
                    {r.avgCost}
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
              <tr className="bg-teal-50 font-extrabold border-t-2 border-teal-700">
                <td className="border border-slate-300 py-2.5 px-2.5 text-slate-900">
                  {data.grandRow.label}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num ${alignClass}`}>
                  {data.grandRow.breakfastText}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num ${alignClass}`}>
                  {data.grandRow.lunchText}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num ${alignClass}`}>
                  {data.grandRow.dinnerText}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num ${alignClass}`}>
                  {data.grandRow.cookedServed}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num ${alignClass}`}>
                  {data.grandRow.students}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num text-emerald-700 ${alignClass}`}>
                  {data.grandRow.totalAmount}
                </td>
                <td className={`border border-slate-300 py-2.5 px-2.5 font-num text-teal-700 ${alignClass}`}>
                  {data.grandRow.avgCost}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Signatures */}
      <div className="grid grid-cols-2 gap-12 mt-12 text-center text-xs font-bold text-slate-800 print-break-inside-avoid">
        <div>
          <p>{isEn ? 'Officer / Storekeeper Signature' : 'إمضاء المسؤول / أمين المخزني'}</p>
          <div className="mt-12 border-t border-slate-500 w-44 mx-auto" />
        </div>
        <div>
          <p>{isEn ? 'Department Head / Admin Signature' : 'إمضاء رئيس المصلحة / المدير'}</p>
          <div className="mt-12 border-t border-slate-500 w-44 mx-auto" />
        </div>
      </div>
    </div>
  );
}
