function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
  avgServedCost?: string;
  avgCost: string;
  notes?: string;
}

export interface PrintMealTableRow {
  label: string;
  subLabel?: string;
  notes?: string;
  ingredients: string;
  amount: string;
  cookedMeals: string;
  servedMeals: string;
  studentCount: string;
  costPerCooked: string;
  cookedFormula?: string;
  costPerServed: string;
  servedFormula?: string;
  costPerStudent: string;
  studentFormula?: string;
}

export interface PrintMealSection {
  key: 'breakfast' | 'lunch' | 'dinner';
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
  summaryCards: Array<{ label: string; value: string; sub: string; extraLines?: string[] }>;
  /** Daily & Admin reports: each meal prints in its own separate table with ingredients & division formulas */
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

function renderAvgCostsCell(row: PrintReportRow, isEn: boolean): string {
  const lines: string[] = [];
  if (row.avgCookedCost) {
    lines.push(
      `<div class="cost-line"><strong>${isEn ? 'Cooked:' : 'مطهية:'}</strong> <span class="num">${escapeHtml(row.avgCookedCost)}</span></div>`,
    );
  }
  if (row.avgServedCost) {
    lines.push(
      `<div class="cost-line"><strong>${isEn ? 'Served:' : 'مقدمة:'}</strong> <span class="num">${escapeHtml(row.avgServedCost)}</span></div>`,
    );
  }
  lines.push(
    `<div class="cost-line teal bold">${isEn ? 'Student:' : 'طالب:'} <span class="num">${escapeHtml(row.avgCost)}</span></div>`,
  );
  return lines.join('');
}

function renderCostWithFormula(cost: string, formula: string | undefined, highlight = false): string {
  return `<div class="num ${highlight ? 'bold teal' : 'bold'}">${escapeHtml(cost)}</div>${
    formula ? `<div class="formula num">${escapeHtml(formula)}</div>` : ''
  }`;
}

function renderSeparateMealSectionsHtml(
  sections: PrintMealSection[],
  input: PrintReportInput,
  isEn: boolean,
): string {
  const notesLabel = isEn ? 'Note' : 'ملاحظة';
  const emptyMsg = isEn ? 'No data recorded for this meal.' : 'لا توجد بيانات مسجلة لهذه الوجبة.';

  return sections
    .map((sec, idx) => {
      const bodyRows = sec.rows
        .map(
          (r) => `
          <tr>
            <td class="m-date">
              <div class="bold">${escapeHtml(r.label)}</div>
              ${r.subLabel ? `<div class="sub">${escapeHtml(r.subLabel)}</div>` : ''}
              ${r.notes ? `<div class="note-line"><strong>${escapeHtml(notesLabel)}:</strong> ${escapeHtml(r.notes)}</div>` : ''}
            </td>
            <td class="m-ing">${escapeHtml(r.ingredients || '—')}</td>
            <td class="m-amt num bold emerald">${escapeHtml(r.amount)}</td>
            <td class="m-cnt num">${escapeHtml(r.cookedMeals)}</td>
            <td class="m-cnt num">${escapeHtml(r.servedMeals)}</td>
            <td class="m-cnt num">${escapeHtml(r.studentCount)}</td>
            <td class="m-cost">${renderCostWithFormula(r.costPerCooked, r.cookedFormula)}</td>
            <td class="m-cost">${renderCostWithFormula(r.costPerServed, r.servedFormula)}</td>
            <td class="m-cost">${renderCostWithFormula(r.costPerStudent, r.studentFormula, true)}</td>
          </tr>`,
        )
        .join('');

      const grandHtml = sec.grandRow
        ? `<tr class="grand">
            <td class="m-date">${escapeHtml(sec.grandRow.label)}</td>
            <td class="m-ing">—</td>
            <td class="m-amt num emerald">${escapeHtml(sec.grandRow.amount)}</td>
            <td class="m-cnt num">${escapeHtml(sec.grandRow.cookedMeals)}</td>
            <td class="m-cnt num">${escapeHtml(sec.grandRow.servedMeals)}</td>
            <td class="m-cnt num">${escapeHtml(sec.grandRow.studentCount)}</td>
            <td class="m-cost">${renderCostWithFormula(sec.grandRow.costPerCooked, sec.grandRow.cookedFormula)}</td>
            <td class="m-cost">${renderCostWithFormula(sec.grandRow.costPerServed, sec.grandRow.servedFormula)}</td>
            <td class="m-cost">${renderCostWithFormula(sec.grandRow.costPerStudent, sec.grandRow.studentFormula, true)}</td>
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
              <th class="m-date">${isEn ? 'Date' : 'التاريخ'}</th>
              <th class="m-ing">${isEn ? 'Meal Ingredients' : 'مكونات الوجبة'}</th>
              <th class="m-amt">${isEn ? 'Amount' : 'المبلغ'}</th>
              <th class="m-cnt">${isEn ? 'Cooked' : 'المطهية'}</th>
              <th class="m-cnt">${isEn ? 'Served' : 'المقدمة'}</th>
              <th class="m-cnt">${isEn ? 'Students' : 'الطلبة'}</th>
              <th class="m-cost">${isEn ? 'Cost / Cooked' : 'تكلفة المطهية'}</th>
              <th class="m-cost">${isEn ? 'Cost / Served' : 'تكلفة المقدمة'}</th>
              <th class="m-cost">${isEn ? 'Cost / Student' : 'تكلفة الطالب'}</th>
            </tr>
          </thead>
          <tbody>
            ${bodyRows || `<tr><td colspan="9" style="text-align:center;padding:18px;color:#64748B;">${emptyMsg}</td></tr>`}
            ${grandHtml}
          </tbody>
        </table>
      </section>`;
    })
    .join('');
}

function renderCombinedTableHtml(input: PrintReportInput, isEn: boolean): string {
  const showIngredients = Boolean(input.showIngredients);
  const ingredientsLabel = isEn ? 'Ingredients' : 'المكونات';
  const notesLabel = isEn ? 'Note' : 'ملاحظة';

  const bodyRows = input.rows
    .map(
      (r) => `
      <tr>
        <td class="period-col">
          <div class="bold">${escapeHtml(r.label)}</div>
          ${r.subLabel ? `<div class="sub">${escapeHtml(r.subLabel)}</div>` : ''}
          ${r.notes ? `<div class="ingredients"><strong>${escapeHtml(notesLabel)}:</strong> ${escapeHtml(r.notes)}</div>` : ''}
        </td>
        <td class="meal-col">${renderMealCell(r.breakfastText, r.breakfastSub, r.breakfastCosts, r.breakfastIngredients, ingredientsLabel, showIngredients)}</td>
        <td class="meal-col">${renderMealCell(r.lunchText, r.lunchSub, r.lunchCosts, r.lunchIngredients, ingredientsLabel, showIngredients)}</td>
        <td class="meal-col">${renderMealCell(r.dinnerText, r.dinnerSub, r.dinnerCosts, r.dinnerIngredients, ingredientsLabel, showIngredients)}</td>
        <td class="num bold emerald total-col">${escapeHtml(r.totalAmount)}</td>
        <td class="avg-col">${renderAvgCostsCell(r, isEn)}</td>
      </tr>`,
    )
    .join('');

  const grandHtml = input.grandRow
    ? `<tr class="grand">
        <td>${escapeHtml(input.grandRow.label)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.breakfastText, input.grandRow.breakfastSub, input.grandRow.breakfastCosts, undefined, ingredientsLabel, false)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.lunchText, input.grandRow.lunchSub, input.grandRow.lunchCosts, undefined, ingredientsLabel, false)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.dinnerText, input.grandRow.dinnerSub, input.grandRow.dinnerCosts, undefined, ingredientsLabel, false)}</td>
        <td class="num emerald total-col">${escapeHtml(input.grandRow.totalAmount)}</td>
        <td class="avg-col">${renderAvgCostsCell(input.grandRow, isEn)}</td>
      </tr>`
    : '';

  return `
  <table>
    <thead>
      <tr>
        <th class="period-col">${isEn ? 'Period' : 'الفترة'}</th>
        <th class="meal-col">${isEn ? 'Breakfast' : 'فطور الصباح'}</th>
        <th class="meal-col">${isEn ? 'Lunch' : 'وجبة الغداء'}</th>
        <th class="meal-col">${isEn ? 'Dinner' : 'وجبة العشاء'}</th>
        <th class="total-col">${isEn ? 'Total Amount' : 'إجمالي المبلغ'}</th>
        <th class="avg-col">${isEn ? 'Avg. Costs' : 'متوسط التكلفة'}</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || `<tr><td colspan="6" style="text-align:center;padding:20px;color:#64748B;">${isEn ? 'No data recorded for this period.' : 'لا توجد بيانات مسجلة ضمن هذه الفترة.'}</td></tr>`}
      ${grandHtml}
    </tbody>
  </table>`;
}

export function buildPrintableReportHtml(input: PrintReportInput): string {
  const isEn = input.lang === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const oppositeAlign = isEn ? 'right' : 'left';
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

  const summaryHtml = input.summaryCards
    .map((c) => {
      const extras =
        c.extraLines && c.extraLines.length > 0
          ? c.extraLines.map((line) => `<div class="card-sub">${escapeHtml(line)}</div>`).join('')
          : '';
      return `
      <div class="card">
        <div class="card-label">${escapeHtml(c.label)}</div>
        <div class="card-val">${escapeHtml(c.value)}</div>
        <div class="card-sub">${escapeHtml(c.sub)}</div>
        ${extras}
      </div>`;
    })
    .join('');

  const contentHtml = hasSeparateMeals
    ? renderSeparateMealSectionsHtml(input.mealSections!, input, isEn)
    : renderCombinedTableHtml(input, isEn);

  const subtitleText = hasSeparateMeals
    ? isEn
      ? 'Daily official report — separate table per meal with ingredients and cost breakdown'
      : 'تقرير يومي رسمي — جدول مستقل لكل وجبة مع المكونات وتقسيم المبلغ'
    : isEn
      ? 'Official report of cooked, served & per-student meal costs'
      : 'تقرير رسمي لتكلفة الوجبات المطهية والمقدمة وحصة الطالب الواحد';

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
    .brand-title { font-size: 17px; font-weight: 800; color: #0F172A; margin: 0; }
    .brand-sub { font-size: 11px; color: #475569; margin: 2px 0 0; }
    .meta { text-align: ${oppositeAlign}; font-size: 10.5px; color: #334155; line-height: 1.6; }
    .meta strong { color: #0F172A; }
    .title-block { margin-bottom: 12px; }
    .title-block h1 { font-size: 16px; margin: 0 0 3px; color: #0F766E; }
    .title-block p { font-size: 11px; color: #475569; margin: 0; }
    .cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .card {
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 9px 11px;
      background: #F8FAFC;
    }
    .card-label { font-size: 10.5px; color: #475569; font-weight: 700; }
    .card-val { font-size: 14px; font-weight: 800; color: #0F172A; margin-top: 3px; direction: ltr; text-align: ${align}; }
    .card-sub { font-size: 9.5px; color: #475569; margin-top: 2px; line-height: 1.35; }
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
    /* Combined summary table (Monthly / Annual) */
    .period-col { width: 14%; }
    .meal-col { width: 20%; }
    .total-col { width: 12%; vertical-align: middle; }
    .avg-col { width: 14%; vertical-align: middle; }
    /* Separate daily meal tables */
    .m-date { width: 13%; }
    .m-ing { width: 23%; white-space: normal; line-height: 1.4; }
    .m-amt { width: 10%; vertical-align: middle; }
    .m-cnt { width: 6.5%; vertical-align: middle; }
    .m-cost { width: 11.5%; vertical-align: middle; }
    .num { direction: ltr; unicode-bidi: isolate; text-align: ${align}; font-variant-numeric: tabular-nums; }
    .sub { font-size: 8.8px; color: #64748B; margin-top: 2px; }
    .note-line { font-size: 8.5px; color: #475569; margin-top: 3px; padding-top: 2px; border-top: 1px dashed #CBD5E1; }
    .cost-line { font-size: 9.2px; color: #334155; margin-top: 1.5px; line-height: 1.35; }
    .formula { font-size: 8.5px; color: #64748B; margin-top: 2px; font-weight: 400; }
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
      <div>
        <div class="brand-title">${escapeHtml(input.appTitle)}</div>
        <div class="brand-sub">${subtitleText}</div>
      </div>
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

  <div class="cards">${summaryHtml}</div>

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
