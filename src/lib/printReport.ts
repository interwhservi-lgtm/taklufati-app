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
  cookedServed: string;
  students: string;
  totalAmount: string;
  avgCookedCost?: string;
  avgServedCost?: string;
  avgCost: string;
  notes?: string;
}

export interface PrintReportInput {
  lang?: 'ar' | 'en';
  appTitle: string;
  periodTitle: string;
  ownerLabel: string;
  summaryCards: Array<{ label: string; value: string; sub: string; extraLines?: string[] }>;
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
): string {
  const costsHtml =
    costs && costs.length > 0
      ? costs.map((line) => `<div class="cost-line">${escapeHtml(line)}</div>`).join('')
      : '';
  const subHtml = subText ? `<div class="sub">${escapeHtml(subText)}</div>` : '';
  const ingHtml = ingredients
    ? `<div class="ingredients"><strong>${escapeHtml(ingredientsLabel)}:</strong> ${escapeHtml(ingredients)}</div>`
    : '';
  return `<div class="num bold">${escapeHtml(amountText)}</div>${costsHtml}${subHtml}${ingHtml}`;
}

function renderAvgCostsCell(
  row: PrintReportRow,
  isEn: boolean,
): string {
  const lines: string[] = [];
  if (row.avgCookedCost) {
    lines.push(`<div class="cost-line"><strong>${isEn ? 'Cooked:' : 'مطهية:'}</strong> <span class="num">${escapeHtml(row.avgCookedCost)}</span></div>`);
  }
  if (row.avgServedCost) {
    lines.push(`<div class="cost-line"><strong>${isEn ? 'Served:' : 'مقدمة:'}</strong> <span class="num">${escapeHtml(row.avgServedCost)}</span></div>`);
  }
  lines.push(`<div class="cost-line teal bold">${isEn ? 'Student:' : 'طالب:'} <span class="num">${escapeHtml(row.avgCost)}</span></div>`);
  return lines.join('');
}

export function buildPrintableReportHtml(input: PrintReportInput): string {
  const isEn = input.lang === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const oppositeAlign = isEn ? 'right' : 'left';
  const ingredientsLabel = isEn ? 'Ingredients' : 'المكونات';
  const notesLabel = isEn ? 'Note' : 'ملاحظة';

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

  const bodyRows = input.rows
    .map(
      (r) => `
      <tr>
        <td class="period-col">
          <div class="bold">${escapeHtml(r.label)}</div>
          ${r.subLabel ? `<div class="sub">${escapeHtml(r.subLabel)}</div>` : ''}
          ${r.notes ? `<div class="ingredients"><strong>${escapeHtml(notesLabel)}:</strong> ${escapeHtml(r.notes)}</div>` : ''}
        </td>
        <td class="meal-col">${renderMealCell(r.breakfastText, r.breakfastSub, r.breakfastCosts, r.breakfastIngredients, ingredientsLabel)}</td>
        <td class="meal-col">${renderMealCell(r.lunchText, r.lunchSub, r.lunchCosts, r.lunchIngredients, ingredientsLabel)}</td>
        <td class="meal-col">${renderMealCell(r.dinnerText, r.dinnerSub, r.dinnerCosts, r.dinnerIngredients, ingredientsLabel)}</td>
        <td class="num center-col">${escapeHtml(r.cookedServed)}</td>
        <td class="num center-col">${escapeHtml(r.students)}</td>
        <td class="num bold emerald center-col">${escapeHtml(r.totalAmount)}</td>
        <td class="avg-col">${renderAvgCostsCell(r, isEn)}</td>
      </tr>`,
    )
    .join('');

  const grandHtml = input.grandRow
    ? `<tr class="grand">
        <td>${escapeHtml(input.grandRow.label)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.breakfastText, input.grandRow.breakfastSub, input.grandRow.breakfastCosts, undefined, ingredientsLabel)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.lunchText, input.grandRow.lunchSub, input.grandRow.lunchCosts, undefined, ingredientsLabel)}</td>
        <td class="meal-col">${renderMealCell(input.grandRow.dinnerText, input.grandRow.dinnerSub, input.grandRow.dinnerCosts, undefined, ingredientsLabel)}</td>
        <td class="num center-col">${escapeHtml(input.grandRow.cookedServed)}</td>
        <td class="num center-col">${escapeHtml(input.grandRow.students)}</td>
        <td class="num emerald center-col">${escapeHtml(input.grandRow.totalAmount)}</td>
        <td class="avg-col">${renderAvgCostsCell(input.grandRow, isEn)}</td>
      </tr>`
    : '';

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
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
      table-layout: fixed;
    }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 5px 6px;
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
    tr { page-break-inside: avoid; }
    .period-col { width: 12%; }
    .meal-col { width: 18%; }
    .center-col { width: 7.5%; vertical-align: middle; }
    .avg-col { width: 11.5%; vertical-align: middle; }
    .num { direction: ltr; unicode-bidi: isolate; text-align: ${align}; font-variant-numeric: tabular-nums; }
    .sub { font-size: 8.5px; color: #64748B; margin-top: 2px; }
    .cost-line { font-size: 8.8px; color: #334155; margin-top: 1.5px; line-height: 1.35; }
    .ingredients {
      margin-top: 3px;
      padding-top: 2px;
      border-top: 1px dashed #CBD5E1;
      font-size: 8.5px;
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
        <div class="brand-sub">${isEn ? 'Official report of cooked, served & per-student meal costs and ingredients' : 'تقرير رسمي لتكلفة الوجبات المطهية والمقدمة وحصة الطالب والمكونات'}</div>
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

  <table>
    <thead>
      <tr>
        <th class="period-col">${isEn ? 'Period' : 'الفترة'}</th>
        <th class="meal-col">${isEn ? 'Breakfast' : 'فطور الصباح'}</th>
        <th class="meal-col">${isEn ? 'Lunch' : 'وجبة الغداء'}</th>
        <th class="meal-col">${isEn ? 'Dinner' : 'وجبة العشاء'}</th>
        <th class="center-col">${isEn ? 'Cooked / Served' : 'المطهية / المقدمة'}</th>
        <th class="center-col">${isEn ? 'Students' : 'عدد الطلبة'}</th>
        <th class="center-col">${isEn ? 'Total Amount' : 'إجمالي المبلغ'}</th>
        <th class="avg-col">${isEn ? 'Avg. Costs' : 'متوسط التكلفة'}</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || `<tr><td colspan="8" style="text-align:center;padding:20px;color:#64748B;">${isEn ? 'No data recorded for this period.' : 'لا توجد بيانات مسجلة ضمن هذه الفترة.'}</td></tr>`}
      ${grandHtml}
    </tbody>
  </table>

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
