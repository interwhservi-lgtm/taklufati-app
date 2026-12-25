function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type MealTypeKey = 'cooked' | 'reserved' | 'served';
export type MealSlotKeyPrint = 'breakfast' | 'lunch' | 'dinner';

export interface PrintReportRow {
  label: string;
  subLabel?: string;
  breakfastText: string;
  breakfastSub: string;
  breakfastCosts?: string[];
  breakfastIngredients?: string;
  lunchText: string;
  lunchSub: string;
  lunchCosts?: string[];
  lunchIngredients?: string;
  dinnerText: string;
  dinnerSub: string;
  dinnerCosts?: string[];
  dinnerIngredients?: string;
  totalAmount: string;
  avgCookedCost?: string;
  avgReservedCost?: string;
  avgServedCost?: string;
  notes?: string;
}

export interface PrintMealTableRow {
  label: string;
  subLabel?: string;
  notes?: string;
  ingredients: string;
  amount: string;
  cookedMeals: string;
  servedMeals: string; // reserved count (kept key for data compatibility)
  studentCount: string; // served count (kept key for data compatibility)
  costPerCooked: string;
  costPerServed: string; // cost per reserved (kept key for data compatibility)
  costPerStudent: string; // cost per served (kept key for data compatibility)
}

export interface PrintMealSection {
  key: MealSlotKeyPrint;
  title: string;
  totalAmountLabel: string;
  rows: PrintMealTableRow[];
  grandRow: PrintMealTableRow | null;
}

export interface PrintReportInput {
  lang?: 'ar' | 'en';
  appTitle: string;
  periodTitle: string;
  ownerLabel: string;
  /** Optional filter: which meal slots to print */
  visibleMeals?: MealSlotKeyPrint[];
  /** Optional filter: which meal types (cooked / reserved / served) to print */
  mealTypes?: MealTypeKey[];
  /** Daily & Admin daily reports: each meal prints in its own separate table with ingredients */
  mealSections?: PrintMealSection[];
  /** Combined summary table (Monthly / Annual): controls whether ingredients appear */
  showIngredients?: boolean;
  rows: PrintReportRow[];
  grandRow: PrintReportRow | null;
}

const APP_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="46" height="46" fill="none">
  <rect width="64" height="64" rx="15" fill="#0F766E"/>
  <rect x="5" y="5" width="54" height="54" rx="11" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.2"/>
  <circle cx="32" cy="18.5" r="2.7" fill="#FFFFFF"/>
  <path d="M15.5 36C15.5 26.89 22.89 19.5 32 19.5C41.11 19.5 48.5 26.89 48.5 36H15.5Z" fill="#FFFFFF"/>
  <circle cx="32" cy="28.7" r="2" fill="#0F766E"/>
  <rect x="25.5" y="31.8" width="13" height="2" rx="1" fill="#0F766E"/>
  <rect x="13" y="38.2" width="38" height="3.2" rx="1.6" fill="#FFFFFF"/>
  <rect x="19.5" y="44.2" width="25" height="2.4" rx="1.2" fill="#99F6E4"/>
  <rect x="24.5" y="48.8" width="15" height="2.2" rx="1.1" fill="#FFFFFF" fill-opacity="0.72"/>
</svg>`;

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

function renderMealCell(
  amountText: string,
  subText: string,
  costs: string[] | undefined,
  ingredients: string | undefined,
  ingredientsLabel: string,
  showIngredients: boolean,
): string {
  const costsHtml =
    costs && costs.length > 0
      ? costs.map((line) => `<div class="cost-line">${escapeHtml(line)}</div>`).join('')
      : '';
  const subHtml = subText ? `<div class="sub">${escapeHtml(subText)}</div>` : '';
  const ingHtml =
    showIngredients && ingredients
      ? `<div class="ingredients"><strong>${escapeHtml(ingredientsLabel)}:</strong> ${escapeHtml(ingredients)}</div>`
      : '';
  return `<div class="num bold">${escapeHtml(amountText)}</div>${costsHtml}${subHtml}${ingHtml}`;
}

function renderAvgCostsCell(row: PrintReportRow, activeTypes: MealTypeKey[], isEn: boolean): string {
  const lines: string[] = [];
  if (activeTypes.includes('cooked') && row.avgCookedCost) {
    lines.push(
      `<div class="cost-line"><strong>${isEn ? 'Cooked:' : 'مطهية:'}</strong> <span class="num">${escapeHtml(row.avgCookedCost)}</span></div>`,
    );
  }
  if (activeTypes.includes('reserved') && row.avgReservedCost) {
    lines.push(
      `<div class="cost-line"><strong>${isEn ? 'Reserved:' : 'محجوزة:'}</strong> <span class="num">${escapeHtml(row.avgReservedCost)}</span></div>`,
    );
  }
  if (activeTypes.includes('served') && row.avgServedCost) {
    lines.push(
      `<div class="cost-line teal bold">${isEn ? 'Served:' : 'مقدمة:'} <span class="num">${escapeHtml(row.avgServedCost)}</span></div>`,
    );
  }
  return lines.join('') || '—';
}

function renderCostCell(cost: string, highlight = false): string {
  return `<div class="num ${highlight ? 'bold teal' : 'bold'}">${escapeHtml(cost)}</div>`;
}

function getTypeMeta(type: MealTypeKey, isEn: boolean) {
  if (type === 'cooked') {
    return {
      countLabel: isEn ? 'Cooked' : 'المطهية',
      costLabel: isEn ? 'Cost / Cooked' : 'تكلفة المطهية',
      getCount: (r: PrintMealTableRow) => r.cookedMeals,
      getCost: (r: PrintMealTableRow) => r.costPerCooked,
      highlight: false,
    };
  }
  if (type === 'reserved') {
    return {
      countLabel: isEn ? 'Reserved' : 'المحجوزة',
      costLabel: isEn ? 'Cost / Reserved' : 'تكلفة المحجوزة',
      getCount: (r: PrintMealTableRow) => r.servedMeals,
      getCost: (r: PrintMealTableRow) => r.costPerServed,
      highlight: false,
    };
  }
  return {
    countLabel: isEn ? 'Served' : 'المقدمة',
    costLabel: isEn ? 'Cost / Served' : 'تكلفة المقدمة',
    getCount: (r: PrintMealTableRow) => r.studentCount,
    getCost: (r: PrintMealTableRow) => r.costPerStudent,
    highlight: true,
  };
}

function renderSeparateMealSectionsHtml(
  sections: PrintMealSection[],
  input: PrintReportInput,
  activeMeals: MealSlotKeyPrint[],
  activeTypes: MealTypeKey[],
  isEn: boolean,
): string {
  const notesLabel = isEn ? 'Note' : 'ملاحظة';
  const emptyMsg = isEn ? 'No data recorded for this meal.' : 'لا توجد بيانات مسجلة لهذه الوجبة.';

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

  return filteredSections
    .map((sec, idx) => {
      const bodyRows = sec.rows
        .map(
          (r) => `
          <tr>
            <td style="width:${dateW}%;">
              <div class="bold">${escapeHtml(r.label)}</div>
              ${r.subLabel ? `<div class="sub">${escapeHtml(r.subLabel)}</div>` : ''}
              ${r.notes ? `<div class="note-line"><strong>${escapeHtml(notesLabel)}:</strong> ${escapeHtml(r.notes)}</div>` : ''}
            </td>
            <td class="m-ing" style="width:${ingW}%;">${escapeHtml(r.ingredients || '—')}</td>
            <td class="m-mid num bold emerald" style="width:${amtW}%;">${escapeHtml(r.amount)}</td>
            ${typeMetas
              .map(
                (tm) =>
                  `<td class="m-mid num" style="width:${perTypeCountW}%;">${escapeHtml(tm.getCount(r))}</td>`,
              )
              .join('')}
            ${typeMetas
              .map(
                (tm) =>
                  `<td class="m-mid" style="width:${perTypeCostW}%;">${renderCostCell(tm.getCost(r), tm.highlight)}</td>`,
              )
              .join('')}
          </tr>`,
        )
        .join('');

      const grandHtml = sec.grandRow
        ? `<tr class="grand">
            <td style="width:${dateW}%;">${escapeHtml(sec.grandRow.label)}</td>
            <td class="m-ing" style="width:${ingW}%;">—</td>
            <td class="m-mid num emerald" style="width:${amtW}%;">${escapeHtml(sec.grandRow.amount)}</td>
            ${typeMetas
              .map(
                (tm) =>
                  `<td class="m-mid num" style="width:${perTypeCountW}%;">${escapeHtml(tm.getCount(sec.grandRow!))}</td>`,
              )
              .join('')}
            ${typeMetas
              .map(
                (tm) =>
                  `<td class="m-mid" style="width:${perTypeCostW}%;">${renderCostCell(tm.getCost(sec.grandRow!), tm.highlight)}</td>`,
              )
              .join('')}
          </tr>`
        : '';

      return `
      <section class="meal-section ${idx > 0 ? 'meal-page-break' : ''}">
        <div class="meal-section-header">
          <div>
            <div class="meal-section-title">${escapeHtml(sec.title)}</div>
            <div class="meal-section-meta">${escapeHtml(input.appTitle)} · ${escapeHtml(input.periodTitle)} · ${escapeHtml(input.ownerLabel)}</div>
          </div>
          <div class="meal-section-total">
            <span>${isEn ? 'Meal Total:' : 'إجمالي الوجبة:'}</span>
            <strong class="num">${escapeHtml(sec.totalAmountLabel)}</strong>
          </div>
        </div>
        <table class="meal-table">
          <thead>
            <tr>
              <th style="width:${dateW}%;">${isEn ? 'Date' : 'التاريخ'}</th>
              <th style="width:${ingW}%;">${isEn ? 'Meal Ingredients' : 'مكونات الوجبة'}</th>
              <th style="width:${amtW}%;">${isEn ? 'Amount' : 'المبلغ'}</th>
              ${typeMetas
                .map((tm) => `<th style="width:${perTypeCountW}%;">${escapeHtml(tm.countLabel)}</th>`)
                .join('')}
              ${typeMetas
                .map((tm) => `<th style="width:${perTypeCostW}%;">${escapeHtml(tm.costLabel)}</th>`)
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${bodyRows || `<tr><td colspan="${totalCols}" style="text-align:center;padding:18px;color:#64748B;">${emptyMsg}</td></tr>`}
            ${grandHtml}
          </tbody>
        </table>
      </section>`;
    })
    .join('');
}

function renderCombinedTableHtml(
  input: PrintReportInput,
  activeMeals: MealSlotKeyPrint[],
  activeTypes: MealTypeKey[],
  isEn: boolean,
): string {
  const showIngredients = Boolean(input.showIngredients);
  const ingredientsLabel = isEn ? 'Ingredients' : 'المكونات';
  const notesLabel = isEn ? 'Note' : 'ملاحظة';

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

  const bodyRows = input.rows
    .map(
      (r) => `
      <tr>
        <td style="width:${periodW}%;">
          <div class="bold">${escapeHtml(r.label)}</div>
          ${r.subLabel ? `<div class="sub">${escapeHtml(r.subLabel)}</div>` : ''}
          ${r.notes ? `<div class="ingredients"><strong>${escapeHtml(notesLabel)}:</strong> ${escapeHtml(r.notes)}</div>` : ''}
        </td>
        ${activeMeals
          .map((m) => {
            const cell = getMealCellData(r, m);
            return `<td style="width:${mealW}%;">${renderMealCell(cell.text, cell.sub, cell.costs, cell.ing, ingredientsLabel, showIngredients)}</td>`;
          })
          .join('')}
        <td class="num bold emerald m-mid" style="width:${totalW}%;">${escapeHtml(r.totalAmount)}</td>
        <td class="m-mid" style="width:${avgW}%;">${renderAvgCostsCell(r, activeTypes, isEn)}</td>
      </tr>`,
    )
    .join('');

  const grandHtml = input.grandRow
    ? `<tr class="grand">
        <td style="width:${periodW}%;">${escapeHtml(input.grandRow.label)}</td>
        ${activeMeals
          .map((m) => {
            const cell = getMealCellData(input.grandRow!, m);
            return `<td style="width:${mealW}%;">${renderMealCell(cell.text, cell.sub, cell.costs, undefined, ingredientsLabel, false)}</td>`;
          })
          .join('')}
        <td class="num emerald m-mid" style="width:${totalW}%;">${escapeHtml(input.grandRow.totalAmount)}</td>
        <td class="m-mid" style="width:${avgW}%;">${renderAvgCostsCell(input.grandRow, activeTypes, isEn)}</td>
      </tr>`
    : '';

  return `
  <table>
    <thead>
      <tr>
        <th style="width:${periodW}%;">${isEn ? 'Period' : 'الفترة'}</th>
        ${activeMeals
          .map((m) => `<th style="width:${mealW}%;">${escapeHtml(getMealHeader(m))}</th>`)
          .join('')}
        <th style="width:${totalW}%;">${isEn ? 'Total Amount' : 'إجمالي المبلغ'}</th>
        <th style="width:${avgW}%;">${isEn ? 'Avg. Costs' : 'متوسط التكلفة'}</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || `<tr><td colspan="${totalCols}" style="text-align:center;padding:20px;color:#64748B;">${isEn ? 'No data recorded for this period.' : 'لا توجد بيانات مسجلة ضمن هذه الفترة.'}</td></tr>`}
      ${grandHtml}
    </tbody>
  </table>`;
}

export function buildPrintableReportHtml(input: PrintReportInput): string {
  const isEn = input.lang === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const oppositeAlign = isEn ? 'right' : 'left';
  const activeMeals = normalizeMeals(input.visibleMeals);
  const activeTypes = normalizeTypes(input.mealTypes);
  const hasSeparateMeals = Boolean(input.mealSections && input.mealSections.length > 0);

  const now = new Date();
  const printDate = now.toLocaleDateString(isEn ? 'en-US' : 'ar-DZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const printTime = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const contentHtml = hasSeparateMeals
    ? renderSeparateMealSectionsHtml(input.mealSections!, input, activeMeals, activeTypes, isEn)
    : renderCombinedTableHtml(input, activeMeals, activeTypes, isEn);

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'ar'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(input.periodTitle)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif;
      color: #0F172A;
      background: #FFFFFF;
      direction: ${dir};
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #0F766E;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-title { font-size: 18px; font-weight: 800; color: #0F172A; margin: 0; }
    .meta { text-align: ${oppositeAlign}; font-size: 10.5px; color: #334155; line-height: 1.6; }
    .meta strong { color: #0F172A; }
    .title-block { margin-bottom: 12px; }
    .title-block h1 { font-size: 16px; margin: 0 0 3px; color: #0F766E; }
    .title-block p { font-size: 11px; color: #475569; margin: 0; }
    .meal-section { margin-top: 16px; }
    .meal-section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #F0FDFA;
      border: 1px solid #99F6E4;
      border-bottom: 2px solid #0F766E;
      border-radius: 8px 8px 0 0;
      padding: 8px 12px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .meal-section-title { font-size: 14px; font-weight: 800; color: #0F766E; }
    .meal-section-meta { font-size: 9.5px; color: #475569; margin-top: 2px; }
    .meal-section-total { font-size: 12px; color: #0F172A; display: flex; align-items: center; gap: 6px; }
    .meal-section-total strong { color: #047857; font-size: 13px; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      table-layout: fixed;
    }
    thead { display: table-header-group; }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 6px 7px;
      text-align: ${align};
      vertical-align: top;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    th {
      background: #F1F5F9;
      font-weight: 700;
      color: #1E293B;
      vertical-align: middle;
    }
    tr { page-break-inside: avoid; break-inside: avoid; }
    .m-ing { white-space: normal; line-height: 1.4; }
    .m-mid { vertical-align: middle; }
    .num { direction: ltr; unicode-bidi: isolate; text-align: ${align}; font-variant-numeric: tabular-nums; }
    .sub { font-size: 8.8px; color: #64748B; margin-top: 2px; }
    .note-line { font-size: 8.5px; color: #475569; margin-top: 3px; padding-top: 2px; border-top: 1px dashed #CBD5E1; }
    .cost-line { font-size: 9.2px; color: #334155; margin-top: 1.5px; line-height: 1.35; }
    .ingredients {
      margin-top: 3px;
      padding-top: 2px;
      border-top: 1px dashed #CBD5E1;
      font-size: 8.8px;
      color: #334155;
      line-height: 1.35;
      white-space: normal;
    }
    .bold { font-weight: 700; }
    .emerald { color: #047857; }
    .teal { color: #0F766E; }
    tr.grand td { background: #F0FDFA; font-weight: 800; border-top: 2px solid #0F766E; }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 60px;
      margin-top: 34px;
      text-align: center;
      font-size: 11.5px;
      font-weight: 700;
      color: #1E293B;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sig-line {
      margin: 40px auto 0;
      width: 190px;
      border-top: 1px solid #64748B;
    }
    .print-toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px dashed #CBD5E1;
    }
    .print-btn {
      background: #0F766E;
      color: #FFFFFF;
      border: 0;
      border-radius: 8px;
      padding: 9px 16px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      .print-toolbar { display: none !important; }
      body { padding: 0 !important; }
      .meal-page-break {
        break-before: page;
        page-break-before: always;
        margin-top: 0 !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <button type="button" class="print-btn" onclick="window.print()">${isEn ? 'Print / Save PDF' : 'طباعة / حفظ كـ PDF'}</button>
  </div>
  <div class="header">
    <div class="brand">
      ${APP_LOGO_SVG}
      <div class="brand-title">${escapeHtml(input.appTitle)}</div>
    </div>
    <div class="meta">
      <div><strong>${isEn ? 'Print date:' : 'تاريخ الطباعة:'}</strong> ${escapeHtml(printDate)}</div>
      <div><strong>${isEn ? 'Print time:' : 'وقت الطباعة:'}</strong> <span class="num">${escapeHtml(printTime)}</span></div>
    </div>
  </div>

  <div class="title-block">
    <h1>${escapeHtml(input.periodTitle)}</h1>
    <p>${isEn ? 'Responsible / Unit:' : 'المسؤول / الوحدة:'} ${escapeHtml(input.ownerLabel)}</p>
  </div>

  ${contentHtml}

  <div class="signatures">
    <div>
      <div>${isEn ? 'Officer / Storekeeper Signature' : 'إمضاء المسؤول / أمين المخزني'}</div>
      <div class="sig-line"></div>
    </div>
    <div>
      <div>${isEn ? 'Department Head / Admin Signature' : 'إمضاء رئيس المصلحة / المدير'}</div>
      <div class="sig-line"></div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Triggers native browser printing synchronously inside the user click gesture
 * against the dedicated white A4 #taklufati-print-root portal sheet.
 * Falls back to downloading a ready-to-print HTML file if printing throws.
 */
export function printReportDocument(input: PrintReportInput): 'printed' | 'downloaded' {
  try {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
      return 'printed';
    }
  } catch {
    // Fall through to HTML download
  }
  const html = buildPrintableReportHtml(input);
  downloadPrintableHtml(html, input.periodTitle);
  return 'downloaded';
}

export function downloadPrintableHtml(html: string, title = 'taklufati-report'): void {
  const safeName =
    title
      .replace(/[^\w\u0600-\u06FF-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'taklufati-report';
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
