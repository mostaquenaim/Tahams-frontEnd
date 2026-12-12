// Excel export for the reports. Exports what the server returned - never
// numbers worked out here - one worksheet per table. Long lists are read
// page by page (the backend allows 500 rows a page to staff who may export),
// so the file holds the whole list, not just the page on screen.

/** Most rows one sheet will fetch; the sheet notes it when cut short. */
export const EXPORT_ROW_LIMIT = 10000;
const EXPORT_PAGE_SIZE = 500;

/**
 * Reads every page of a paged list. `fetchPage(page, pageSize)` returns the
 * API's { items, total, totalPages }. Returns { rows, total, truncated }.
 */
export async function fetchAllPages(fetchPage) {
  const rows = [];
  let total = 0;
  for (let page = 1; ; page += 1) {
    const res = await fetchPage(page, EXPORT_PAGE_SIZE);
    total = res.total;
    rows.push(...(res.items || []));
    if (page >= (res.totalPages || 1) || rows.length >= EXPORT_ROW_LIMIT) break;
  }
  return { rows: rows.slice(0, EXPORT_ROW_LIMIT), total, truncated: total > EXPORT_ROW_LIMIT };
}

const NUMBER_FORMATS = {
  money: '#,##0',
  number: '#,##0',
  decimal: '#,##0.0',
  percent: '0.0%',
};

const SHEET_NAME_BAD = /[\\/?*[\]:]/g;
const sheetName = (name, used) => {
  let base = String(name).replace(SHEET_NAME_BAD, ' ').trim().slice(0, 31) || 'Sheet';
  let n = 2;
  let candidate = base;
  while (used.has(candidate)) candidate = `${base.slice(0, 28)} ${n++}`;
  used.add(candidate);
  return candidate;
};

/**
 * sheets: [{ name, columns: [{ label, value(row), type }], rows, notes }]
 *   type: 'money' (taka) | 'number' | 'decimal' | 'percent' (0.25 = 25%) | 'text'
 *   notes: lines written above the table (range, what's left out, ...)
 */
export async function downloadWorkbook(filename, sheets) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const used = new Set();

  for (const sheet of sheets) {
    const notes = (sheet.notes || []).filter(Boolean);
    const header = sheet.columns.map((c) => (c.type === 'money' ? `${c.label} (৳)` : c.label));
    const body = (sheet.rows || []).map((row) =>
      sheet.columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined || v === '') return null;
        return c.type && c.type !== 'text' ? Number(v) : String(v);
      }),
    );
    const aoa = [...notes.map((n) => [n]), ...(notes.length ? [[]] : []), header, ...body];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // number formats on the data cells
    const firstRow = notes.length ? notes.length + 2 : 1; // header row index (0-based) + 1
    sheet.columns.forEach((c, ci) => {
      const fmt = NUMBER_FORMATS[c.type];
      if (!fmt) return;
      for (let ri = 0; ri < body.length; ri += 1) {
        const cell = ws[XLSX.utils.encode_cell({ r: firstRow + ri, c: ci })];
        if (cell && cell.t === 'n') cell.z = fmt;
      }
    });
    ws['!cols'] = sheet.columns.map((c, ci) => ({
      wch: Math.min(
        48,
        Math.max(
          String(header[ci]).length,
          ...body.slice(0, 200).map((r) => (r[ci] === null ? 0 : String(r[ci]).length)),
        ) + 2,
      ),
    }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName(sheet.name, used));
  }

  XLSX.writeFile(wb, filename);
}

/** "tahams-sales-2026-11-01-to-2026-12-10.xlsx" */
export const exportFileName = (report, range) =>
  `tahams-${report}-${range.from}-to-${range.to}.xlsx`;
