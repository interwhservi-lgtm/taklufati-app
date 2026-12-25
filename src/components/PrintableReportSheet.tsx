import { BrandLogo } from './BrandLogo.tsx';
import type {
  MealSlotKeyPrint,
  MealTypeKey,
  PrintMealSection,
  PrintMealTableRow,
  PrintReportInput,
  PrintReportRow,
} from '../lib/printReport.ts';
import type { Language } from '../lib/i18n.tsx';

interface PrintableReportSheetProps {
  data: PrintReportInput;
  printedAt: Date;
  lang?: Language;
}

const ALL_MEALS: MealSlotKeyPrint[] = ['breakfast', 'lunch', 'dinner'];
const ALL_TYPES: MealTypeKey[] = ['cooked', 'reserved', 'served'];

function normalizeMeals(meals?: MealSlotKeyPrint[]): MealSlotKeyPrint[] {
  if (!meals || meals.length === 0) return ALL_MEALS;
  const set = new Set(meals);
  const ordered = ALL_MEALS.filter((m) => set.has(m));
  return ordered.length > 0 ? ordered : ALL_MEALS;
}

function normalizeTypes(types?: MealTypeKey[]): MealTypeKey[] {
  if (!types || types.length === 0) return ALL_TYPES;
  const set = new Set(types);
  const ordered = ALL_TYPES.filter((t) => set.has(t));
  return ordered.length > 0 ? ordered : ALL_TYPES;
}

function getTypeMeta(type: MealTypeKey, isEn: boolean) {
  if (type === 'cooked') {
    return {
      key: type,
      countLabel: isEn ? 'Cooked' : 'المطهية',
      costLabel: isEn ? 'Cost / Cooked' : 'تكلفة المطهية',
      getCount: (r: PrintMealTableRow) => r.cookedMeals,
      getCost: (r: PrintMealTableRow) => r.costPerCooked,
      highlight: false,
    };
  }
  if (type === 'reserved') {
    return {
      key: type,
      countLabel: isEn ? 'Reserved' : 'المحجوزة',
      costLabel: isEn ? 'Cost / Reserved' : 'تكلفة المحجوزة',
      getCount: (r: PrintMealTableRow) => r.servedMeals,
      getCost: (r: PrintMealTableRow) => r.costPerServed,
      highlight: false,
    };
  }
  return {
    key: type,
    countLabel: isEn ? 'Served' : 'المقدمة',
    costLabel: isEn ? 'Cost / Served' : 'تكلفة المقدمة',
    getCount: (r: PrintMealTableRow) => r.studentCount,
    getCost: (r: PrintMealTableRow) => r.costPerStudent,
    highlight: true,
  };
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

function AvgCostsCell({
  row,
  activeTypes,
  isEn,
}: {
  row: PrintReportRow;
  activeTypes: MealTypeKey[];
  isEn: boolean;
}) {
  const showCooked = activeTypes.includes('cooked') && Boolean(row.avgCookedCost);
  const showReserved = activeTypes.includes('reserved') && Boolean(row.avgReservedCost);
  const showServed = activeTypes.includes('served') && Boolean(row.avgServedCost);

  if (!showCooked && !showReserved && !showServed) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="space-y-0.5 text-[9.5px] leading-snug">
      {showCooked && (
        <div className="text-slate-700">
          <strong className="text-slate-800">{isEn ? 'Cooked:' : 'مطهية:'}</strong>{' '}
          <span className="font-num">{row.avgCookedCost}</span>
        </div>
      )}
      {showReserved && (
        <div className="text-slate-700">
          <strong className="text-slate-800">{isEn ? 'Reserved:' : 'محجوزة:'}</strong>{' '}
          <span className="font-num">{row.avgReservedCost}</span>
        </div>
      )}
      {showServed && (
        <div className="font-bold text-teal-700">
          {isEn ? 'Served:' : 'مقدمة:'} <span className="font-num">{row.avgServedCost}</span>
        </div>
      )}
    </div>
  );
}

function CostValueCell({
  cost,
  highlight,
  alignClass,
}: {
  cost: string;
  highlight?: boolean;
  alignClass: string;
}) {
  return (
    <div className={`font-num font-bold ${highlight ? 'text-teal-700' : 'text-slate-900'} ${alignClass}`}>
      {cost}
    </div>
  );
}

function SeparateMealTables({
  sections,
  data,
  activeMeals,
  activeTypes,
  isEn,
  alignClass,
}: {
  sections: PrintMealSection[];
  data: PrintReportInput;
  activeMeals: MealSlotKeyPrint[];
  activeTypes: MealTypeKey[];
  isEn: boolean;
  alignClass: string;
}) {
  const notesLabel = isEn ? 'Note' : 'ملاحظة';
  const mealSet = new Set(activeMeals);
  const filteredSections = sections.filter((s) => mealSet.has(s.key));
  const typeMetas = activeTypes.map((t) => getTypeMeta(t, isEn));
  const totalCols = 3 + typeMetas.length * 2;

  const dateW = 13;
  const amtW = 10;
  const ingW = typeMetas.length === 1 ? 39 : typeMetas.length === 2 ? 30 : 23;
  const remW = 100 - dateW - amtW - ingW;
  const perTypeCountW = Number(((remW * 0.36) / typeMetas.length).toFixed(2));
  const perTypeCostW = Number(((remW * 0.64) / typeMetas.length).toFixed(2));

  return (
    <div className="space-y-5 print:space-y-0">
      {filteredSections.map((sec, idx) => (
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
              <colgroup>
                <col style={{ width: `${dateW}%` }} />
                <col style={{ width: `${ingW}%` }} />
                <col style={{ width: `${amtW}%` }} />
                {typeMetas.map((tm) => (
                  <col key={`cnt-${tm.key}`} style={{ width: `${perTypeCountW}%` }} />
                ))}
                {typeMetas.map((tm) => (
                  <col key={`cost-${tm.key}`} style={{ width: `${perTypeCostW}%` }} />
                ))}
              </colgroup>
              <thead className="print:table-header-group">
                <tr className="bg-slate-100 text-slate-800">
                  <th className="border border-slate-300 py-1.5 px-2 font-bold">
                    {isEn ? 'Date' : 'التاريخ'}
                  </th>
                  <th className="border border-slate-300 py-1.5 px-2 font-bold">
                    {isEn ? 'Meal Ingredients' : 'مكونات الوجبة'}
                  </th>
                  <th className="border border-slate-300 py-1.5 px-1.5 font-bold">
                    {isEn ? 'Amount' : 'المبلغ'}
                  </th>
                  {typeMetas.map((tm) => (
                    <th key={`th-cnt-${tm.key}`} className="border border-slate-300 py-1.5 px-1 font-bold">
                      {tm.countLabel}
                    </th>
                  ))}
                  {typeMetas.map((tm) => (
                    <th key={`th-cost-${tm.key}`} className="border border-slate-300 py-1.5 px-1.5 font-bold">
                      {tm.costLabel}
                    </th>
                  ))}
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
                      {typeMetas.map((tm) => (
                        <td
                          key={`td-cnt-${tm.key}`}
                          className={`border border-slate-300 py-1.5 px-1 font-num align-middle ${alignClass}`}
                        >
                          {tm.getCount(r)}
                        </td>
                      ))}
                      {typeMetas.map((tm) => (
                        <td key={`td-cost-${tm.key}`} className="border border-slate-300 py-1.5 px-1.5 align-middle">
                          <CostValueCell cost={tm.getCost(r)} highlight={tm.highlight} alignClass={alignClass} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={totalCols}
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
                    {typeMetas.map((tm) => (
                      <td
                        key={`gr-cnt-${tm.key}`}
                        className={`border border-slate-300 py-2 px-1 font-num align-middle ${alignClass}`}
                      >
                        {tm.getCount(sec.grandRow!)}
                      </td>
                    ))}
                    {typeMetas.map((tm) => (
                      <td key={`gr-cost-${tm.key}`} className="border border-slate-300 py-2 px-1.5 align-middle">
                        <CostValueCell
                          cost={tm.getCost(sec.grandRow!)}
                          highlight={tm.highlight}
                          alignClass={alignClass}
                        />
                      </td>
                    ))}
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
  const activeMeals = normalizeMeals(data.visibleMeals);
  const activeTypes = normalizeTypes(data.mealTypes);
  const hasSeparateMeals = Boolean(data.mealSections && data.mealSections.length > 0);
  const showIngredients = Boolean(data.showIngredients);

  const periodW = 14;
  const totalW = 12;
  const avgW = 14;
  const mealW = Number(((100 - periodW - totalW - avgW) / activeMeals.length).toFixed(2));
  const totalCols = 3 + activeMeals.length;

  const getMealHeader = (m: MealSlotKeyPrint) =>
    m === 'breakfast'
      ? isEn
        ? 'Breakfast'
        : 'فطور الصباح'
      : m === 'lunch'
        ? isEn
          ? 'Lunch'
          : 'وجبة الغداء'
        : isEn
          ? 'Dinner'
          : 'وجبة العشاء';

  const getMealCellData = (r: PrintReportRow, m: MealSlotKeyPrint) =>
    m === 'breakfast'
      ? { text: r.breakfastText, sub: r.breakfastSub, costs: r.breakfastCosts, ing: r.breakfastIngredients }
      : m === 'lunch'
        ? { text: r.lunchText, sub: r.lunchSub, costs: r.lunchCosts, ing: r.lunchIngredients }
        : { text: r.dinnerText, sub: r.dinnerSub, costs: r.dinnerCosts, ing: r.dinnerIngredients };

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="bg-white text-slate-900 p-5 sm:p-7 print:p-0 font-sans"
    >
      {/* Header with logo, title, print date & time (no subtitle) */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-teal-700 pb-3.5 mb-4">
        <div className="flex items-center gap-3">
          <BrandLogo size={46} />
          <p className="font-display text-lg font-extrabold text-slate-900 leading-tight">
            {data.appTitle}
          </p>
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

      {/* Table(s) */}
      {hasSeparateMeals ? (
        <SeparateMealTables
          sections={data.mealSections!}
          data={data}
          activeMeals={activeMeals}
          activeTypes={activeTypes}
          isEn={isEn}
          alignClass={alignClass}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full border-collapse table-fixed text-[10px] ${alignClass}`}>
            <colgroup>
              <col style={{ width: `${periodW}%` }} />
              {activeMeals.map((m) => (
                <col key={`col-${m}`} style={{ width: `${mealW}%` }} />
              ))}
              <col style={{ width: `${totalW}%` }} />
              <col style={{ width: `${avgW}%` }} />
            </colgroup>
            <thead>
              <tr className="bg-slate-100 text-slate-800">
                <th className="border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Period' : 'الفترة'}
                </th>
                {activeMeals.map((m) => (
                  <th key={`th-${m}`} className="border border-slate-300 py-1.5 px-2 font-bold">
                    {getMealHeader(m)}
                  </th>
                ))}
                <th className="border border-slate-300 py-1.5 px-2 font-bold">
                  {isEn ? 'Total Amount' : 'إجمالي المبلغ'}
                </th>
                <th className="border border-slate-300 py-1.5 px-2 font-bold">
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
                    {activeMeals.map((m) => {
                      const cell = getMealCellData(r, m);
                      return (
                        <td key={`td-${m}`} className="border border-slate-300 py-1.5 px-2">
                          <MealCell
                            amountText={cell.text}
                            subText={cell.sub}
                            costs={cell.costs}
                            ingredients={cell.ing}
                            ingredientsLabel={ingredientsLabel}
                            showIngredients={showIngredients}
                            alignClass={alignClass}
                          />
                        </td>
                      );
                    })}
                    <td className={`border border-slate-300 py-1.5 px-2 font-num font-bold text-emerald-700 align-middle ${alignClass}`}>
                      {r.totalAmount}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2 align-middle">
                      <AvgCostsCell row={r} activeTypes={activeTypes} isEn={isEn} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={totalCols} className="border border-slate-300 py-6 text-center text-slate-500">
                    {isEn ? 'No data recorded for this period.' : 'لا توجد بيانات مسجلة ضمن هذه الفترة.'}
                  </td>
                </tr>
              )}
              {data.grandRow && (
                <tr className="bg-teal-50 font-extrabold border-t-2 border-teal-700 print-break-inside-avoid">
                  <td className="border border-slate-300 py-2 px-2 text-slate-900 align-middle">
                    {data.grandRow.label}
                  </td>
                  {activeMeals.map((m) => {
                    const cell = getMealCellData(data.grandRow!, m);
                    return (
                      <td key={`gr-${m}`} className="border border-slate-300 py-2 px-2">
                        <MealCell
                          amountText={cell.text}
                          subText={cell.sub}
                          costs={cell.costs}
                          ingredientsLabel={ingredientsLabel}
                          showIngredients={false}
                          alignClass={alignClass}
                        />
                      </td>
                    );
                  })}
                  <td className={`border border-slate-300 py-2 px-2 font-num text-emerald-700 align-middle ${alignClass}`}>
                    {data.grandRow.totalAmount}
                  </td>
                  <td className="border border-slate-300 py-2 px-2 align-middle">
                    <AvgCostsCell row={data.grandRow} activeTypes={activeTypes} isEn={isEn} />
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
