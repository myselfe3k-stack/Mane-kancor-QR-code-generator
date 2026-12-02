import * as XLSX from 'xlsx';
import type { ActivityEntry, UploadRow } from '../types';
import { combineInitialCode, isEntityCode, yearCodeFor } from './codes';
import { formatDateTime } from './format';

export const TEMPLATE_HEADERS = [
  'Product Category',
  'Category Code',
  'Product Name',
  'Product Name Code',
  'Description',
  'Description Code',
  'Final Code (optional)',
  'Year (optional)',
] as const;

const COL_WIDTHS = [{ wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 26 }, { wch: 14 }];

function writeBook(sheets: { name: string; rows: (string | number)[][]; cols?: { wch: number }[] }[], fileName: string) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    if (s.cols) ws['!cols'] = s.cols;
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }
  XLSX.writeFile(wb, fileName);
}

const INSTRUCTIONS: string[][] = [
  ['How to fill in the item template'],
  [''],
  ['Product Category', 'Required. e.g. Spice Extracts.'],
  ['Category Code', 'Required. The category’s initial code, 2–5 letters, e.g. SPE.'],
  ['Product Name', 'Required. e.g. Rosemary.'],
  ['Product Name Code', 'Required. The product name’s initial code, 2–5 letters, e.g. REY.'],
  ['Description', 'Required. One word describing the finish, e.g. Liquid, Powder, Paste, Oil.'],
  ['Description Code', 'Required. The description’s initial code, 2–5 letters, e.g. LIQ.'],
  ['Final Code (optional)', 'Leave blank to let the system generate it from the codes above using that year’s code key.'],
  ['Year (optional)', 'e.g. 2026. Leave blank to use the active code year. Other years are not changed.'],
  [''],
  ['The item’s initial code is the three codes combined, e.g. SPE-REY-LIQ.'],
  ['The final code converts each letter to its number from the year’s code key (e.g. R=11, E=12, Y=21 makes REY 111221), plus the year code.'],
  ['A name that already exists must use the same code it already has.'],
];

export function downloadTemplate() {
  writeBook(
    [
      { name: 'Items', rows: [[...TEMPLATE_HEADERS]], cols: COL_WIDTHS },
      { name: 'Instructions', rows: INSTRUCTIONS, cols: [{ wch: 24 }, { wch: 110 }] },
    ],
    'item-upload-template.xlsx',
  );
}

export interface SampleItem {
  category: string;
  categoryCode: string;
  productName: string;
  productNameCode: string;
  description: string;
  descriptionCode: string;
}

/** A ready-filled example for a year, with final codes left blank plus one new product. */
export function downloadSampleFile(items: SampleItem[], year: number) {
  const rows: (string | number)[][] = [[...TEMPLATE_HEADERS]];
  items.forEach((it) => rows.push([it.category, it.categoryCode, it.productName, it.productNameCode, it.description, it.descriptionCode, '', year]));
  rows.push(['Spice Extracts', 'SPE', 'Cinnamon', 'CIN', 'Powder', 'POW', '', year]);
  writeBook(
    [
      { name: 'Items', rows, cols: COL_WIDTHS },
      { name: 'Instructions', rows: INSTRUCTIONS, cols: [{ wch: 24 }, { wch: 110 }] },
    ],
    `sample-items-${year}.xlsx`,
  );
}

export function exportActivity(entries: ActivityEntry[], fileName: string) {
  const rows: (string | number)[][] = [['Date / time', 'User', 'Email', 'Action', 'Details', 'Final code', 'Year', 'Device', 'Result']];
  for (const a of entries) {
    rows.push([
      formatDateTime(a.ts),
      a.userName,
      a.userEmail,
      a.action,
      a.summary,
      a.finalCode ?? '',
      a.year ?? '',
      a.device ?? '',
      a.success === undefined ? '' : a.success ? 'OK' : 'Failed',
    ]);
  }
  writeBook([{ name: 'Activity', rows, cols: [{ wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 10 }, { wch: 70 }, { wch: 26 }, { wch: 6 }, { wch: 26 }, { wch: 8 }] }], fileName);
}

/* ------------------------------------------------------------------ */
/* Upload parsing */

type ColKey = 'category' | 'categoryCode' | 'productName' | 'productNameCode' | 'description' | 'descriptionCode' | 'finalCode' | 'yearCode' | 'year';

const HEADER_KEYS: Record<string, ColKey> = {
  productcategory: 'category',
  category: 'category',
  categorycode: 'categoryCode',
  productcategorycode: 'categoryCode',
  productname: 'productName',
  product: 'productName',
  productnamecode: 'productNameCode',
  productcode: 'productNameCode',
  description: 'description',
  descriptioncode: 'descriptionCode',
  finalcode: 'finalCode',
  finalcodeoptional: 'finalCode',
  yearcode: 'yearCode',
  yearcodeoptional: 'yearCode',
  year: 'year',
  yearoptional: 'year',
};

const headerKey = (h: unknown) => String(h ?? '').toLowerCase().replace(/[^a-z]/g, '');

export class TemplateError extends Error {}

/** defaultYear is used for rows with no Year (and when the file has no Year column). */
export async function parseUploadFile(file: File, defaultYear: number): Promise<UploadRow[]> {
  const buf = await file.arrayBuffer();
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: 'array' });
  } catch {
    throw new TemplateError('This file could not be read. Upload an .xlsx, .xls or .csv file based on the template.');
  }
  const sheetName = wb.SheetNames.find((n) => ['items', 'codes'].includes(n.toLowerCase())) ?? wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new TemplateError('The file has no sheets.');
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: '' });
  if (!matrix.length) throw new TemplateError('The file is empty.');

  const colIndex: Partial<Record<ColKey, number>> = {};
  matrix[0].map(headerKey).forEach((h, i) => {
    const key = HEADER_KEYS[h];
    if (key && colIndex[key] === undefined) colIndex[key] = i;
  });
  const required: ColKey[] = ['category', 'categoryCode', 'productName', 'productNameCode', 'description', 'descriptionCode'];
  if (required.some((k) => colIndex[k] === undefined)) {
    throw new TemplateError(`The file is missing required columns. Expected: ${TEMPLATE_HEADERS.join(' | ')}. Download the template and try again.`);
  }

  const cell = (r: unknown[], key: ColKey) => {
    const i = colIndex[key];
    return i === undefined ? '' : String(r[i] ?? '').trim();
  };

  const rows: UploadRow[] = [];
  const seenItemYear = new Map<string, number>();
  const seenFinal = new Map<string, number>();
  matrix.slice(1).forEach((r, idx) => {
    if (r.every((v) => String(v ?? '').trim() === '')) return;
    const rowNo = idx + 2;
    const errors: string[] = [];
    const category = cell(r, 'category');
    const categoryCode = cell(r, 'categoryCode').toUpperCase();
    const productName = cell(r, 'productName');
    const productNameCode = cell(r, 'productNameCode').toUpperCase();
    const description = cell(r, 'description');
    const descriptionCode = cell(r, 'descriptionCode').toUpperCase();
    const finalCode = cell(r, 'finalCode').toUpperCase();
    let yearCode = cell(r, 'yearCode').toUpperCase();
    const yearRaw = cell(r, 'year');
    const yearNum = yearRaw ? Number(yearRaw) : defaultYear;
    const year = Number.isInteger(yearNum) && yearNum >= 2000 && yearNum <= 2099 ? yearNum : null;

    if (!category) errors.push('Product category is required');
    if (!productName) errors.push('Product name is required');
    if (!description) errors.push('Description is required');
    else if (/\s/.test(description)) errors.push('Description must be a single word');
    for (const [label, code] of [
      ['Category code', categoryCode],
      ['Product name code', productNameCode],
      ['Description code', descriptionCode],
    ] as const) {
      if (!code) errors.push(`${label} is required`);
      else if (!isEntityCode(code)) errors.push(`${label} "${code}" must be 2–5 letters`);
    }
    if (year === null) errors.push(`Year "${yearRaw}" is not valid`);
    if (year !== null) {
      if (!yearCode) yearCode = yearCodeFor(year);
      else if (yearCode !== yearCodeFor(year)) errors.push(`Year code ${yearCode} does not match year ${year} (expected ${yearCodeFor(year)})`);
    }
    if (finalCode && !/^[A-Z0-9][A-Z0-9-]{2,60}$/.test(finalCode)) errors.push('Final code may only contain letters, digits and dashes');

    if (year !== null && category && productName && description) {
      const k = [category, productName, description, year].map((x) => String(x).toLowerCase()).join('|');
      if (seenItemYear.has(k)) errors.push(`Duplicate of row ${seenItemYear.get(k)}`);
      else seenItemYear.set(k, rowNo);
    }
    if (year !== null && finalCode) {
      const k = `${year}|${finalCode}`;
      if (seenFinal.has(k)) errors.push(`Final code also used on row ${seenFinal.get(k)}`);
      else seenFinal.set(k, rowNo);
    }

    rows.push({
      rowNo,
      category,
      categoryCode,
      productName,
      productNameCode,
      description,
      descriptionCode,
      initialCode: combineInitialCode([categoryCode, productNameCode, descriptionCode]),
      finalCode,
      yearCode,
      year,
      errors,
    });
  });
  if (!rows.length) throw new TemplateError('The file has headers but no data rows.');
  return rows;
}
