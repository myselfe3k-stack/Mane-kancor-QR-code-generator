import type { DB, CodeEntry, CodeKey, Item, ActivityEntry, LabelData } from '../types';
import { combineInitialCode, generateFinalCode, randomCodeKey, yearCodeFor } from '../lib/codes';
import { buildPayload } from '../lib/payload';

export const DB_VERSION = 3;

// [id, name, initial code]
const categorySpecs: [string, string, string][] = [
  ['cat-spice', 'Spice Extracts', 'SPE'],
  ['cat-oleo', 'Oleoresins', 'OLE'],
  ['cat-colour', 'Natural Colours', 'NAC'],
  ['cat-oil', 'Essential Oils', 'ESO'],
  ['cat-herbal', 'Herbal Extracts', 'HER'],
];

// product name -> initial code
const productNameCodes: Record<string, string> = {
  Rosemary: 'REY',
  'Black Pepper': 'BLP',
  Cardamom: 'CAR',
  Ginger: 'GIN',
  Paprika: 'PAP',
  Turmeric: 'TUR',
  Capsicum: 'CAP',
  Celery: 'CEL',
  Marigold: 'MAR',
  Beetroot: 'BEE',
  Annatto: 'ANN',
  Clove: 'CLO',
  Nutmeg: 'NUT',
  Ashwagandha: 'ASH',
  Tulsi: 'TUL',
  'Green Tea': 'GRT',
  Fenugreek: 'FEN',
};

// description -> initial code
const descriptionCodes: Record<string, string> = {
  Liquid: 'LIQ',
  Powder: 'POW',
  Paste: 'PAS',
  Oil: 'OIL',
  Oleoresin: 'OLR',
  Granules: 'GRA',
};

// [category id, product name, description]
const itemSpecs: [string, string, string][] = [
  ['cat-spice', 'Rosemary', 'Liquid'],
  ['cat-spice', 'Rosemary', 'Powder'],
  ['cat-spice', 'Black Pepper', 'Powder'],
  ['cat-spice', 'Cardamom', 'Powder'],
  ['cat-spice', 'Ginger', 'Paste'],
  ['cat-oleo', 'Paprika', 'Oleoresin'],
  ['cat-oleo', 'Black Pepper', 'Oleoresin'],
  ['cat-oleo', 'Turmeric', 'Oleoresin'],
  ['cat-oleo', 'Capsicum', 'Paste'],
  ['cat-oleo', 'Ginger', 'Oleoresin'],
  ['cat-oleo', 'Celery', 'Oleoresin'],
  ['cat-colour', 'Turmeric', 'Powder'],
  ['cat-colour', 'Marigold', 'Liquid'],
  ['cat-colour', 'Paprika', 'Liquid'],
  ['cat-colour', 'Beetroot', 'Powder'],
  ['cat-colour', 'Annatto', 'Liquid'],
  ['cat-oil', 'Black Pepper', 'Oil'],
  ['cat-oil', 'Ginger', 'Oil'],
  ['cat-oil', 'Cardamom', 'Oil'],
  ['cat-oil', 'Clove', 'Oil'],
  ['cat-oil', 'Nutmeg', 'Oil'],
  ['cat-herbal', 'Ashwagandha', 'Powder'],
  ['cat-herbal', 'Tulsi', 'Liquid'],
  ['cat-herbal', 'Green Tea', 'Powder'],
  ['cat-herbal', 'Fenugreek', 'Granules'],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Demo code keys. 2026 uses the example R = 11, E = 12, Y = 21 (so Rosemary REY -> 111221). */
export function seedCodeKeys(): Record<string, CodeKey> {
  return {
    '2025': randomCodeKey(2025),
    '2026': randomCodeKey(2026, { R: '11', E: '12', Y: '21' }),
    '2027': randomCodeKey(2027),
  };
}

export function createSeed(): DB {
  const categories = categorySpecs.map(([id, name, code]) => ({ id, name, code, active: true }));
  const productNames = Object.entries(productNameCodes).map(([name, code]) => ({ id: 'pn-' + slug(name), name, code, active: true }));
  const descriptions = Object.entries(descriptionCodes).map(([name, code]) => ({ id: 'ds-' + slug(name), name, code, active: true }));
  const codeKeys = seedCodeKeys();

  const partsFor = (item: Item) => [
    categories.find((c) => c.id === item.categoryId)!.code,
    productNames.find((p) => p.id === item.productNameId)!.code,
    descriptions.find((d) => d.id === item.descriptionId)!.code,
  ];

  const items: Item[] = itemSpecs.map(([categoryId, pn, ds], i) => {
    const code = [categorySpecs.find((c) => c[0] === categoryId)![2], productNameCodes[pn], descriptionCodes[ds]];
    return {
      id: 'ITM-' + String(i + 1).padStart(3, '0'),
      itemNo: i + 1,
      categoryId,
      productNameId: 'pn-' + slug(pn),
      descriptionId: 'ds-' + slug(ds),
      initialCode: combineInitialCode(code),
      active: true,
    };
  });

  // 2025 and 2026 code sets. Each year has its own code key, so final codes differ per year.
  const codes: CodeEntry[] = [];
  for (const year of [2025, 2026]) {
    const yc = yearCodeFor(year);
    for (const item of items) {
      codes.push({
        id: `code-${year}-${item.id}`,
        itemId: item.id,
        year,
        yearCode: yc,
        initialCode: item.initialCode,
        finalCode: generateFinalCode(partsFor(item), codeKeys[String(year)], yc),
        systemGenerated: false,
        updatedAt: year === 2025 ? '2025-01-06T09:00:00.000Z' : '2026-01-05T09:00:00.000Z',
      });
    }
  }

  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3600_000).toISOString();
  const admin = { userId: 'u-admin', userName: 'Admin User', userEmail: 'admin@demo.com' };
  const gen = { userId: 'u-gen', userName: 'Gen Operator', userEmail: 'gen@demo.com' };
  const qc = { userId: 'u-qc', userName: 'QC Analyst', userEmail: 'qc@demo.com' };
  const scan = { userId: 'u-scan', userName: 'Warehouse Scanner', userEmail: 'scan@demo.com' };

  const codeFor = (itemId: string, year: number) => codes.find((c) => c.itemId === itemId && c.year === year)!;
  const label = (code: CodeEntry, generatedAt: string): LabelData => {
    const it = items.find((i) => i.id === code.itemId)!;
    return {
      payload: buildPayload({ finalCode: code.finalCode, year: code.year, itemId: it.id, generatedAt }),
      itemId: it.id,
      productName: productNames.find((p) => p.id === it.productNameId)!.name,
      category: categories.find((c) => c.id === it.categoryId)!.name,
      description: descriptions.find((d) => d.id === it.descriptionId)!.name,
      initialCode: code.initialCode,
      finalCode: code.finalCode,
      year: code.year,
      yearCode: code.yearCode,
      generatedAt,
    };
  };
  const rsp26 = codeFor('ITM-002', 2026);
  const tmp26 = codeFor('ITM-012', 2026);
  const ppo25 = codeFor('ITM-006', 2025);

  const activity: ActivityEntry[] = [
    { id: 'act-1', ts: ago(24 * 330), ...admin, action: 'upload', summary: 'Uploaded 2025 code set (25 rows) from codes-2025.xlsx', year: 2025 },
    { id: 'act-2', ts: ago(24 * 6), ...admin, action: 'upload', summary: 'Uploaded 2026 code set (25 rows) from codes-2026.xlsx', year: 2026 },
    { id: 'act-3', ts: ago(30), ...gen, action: 'generate', summary: 'Generated QR for Rosemary / Powder', finalCode: rsp26.finalCode, year: 2026, label: label(rsp26, ago(30)) },
    { id: 'act-4', ts: ago(29.9), ...gen, action: 'print', summary: 'Printed 4 labels for Rosemary / Powder', finalCode: rsp26.finalCode, year: 2026, device: 'Zebra ZD421 – Warehouse' },
    { id: 'act-5', ts: ago(8), ...qc, action: 'generate', summary: 'Generated QR for Turmeric / Powder', finalCode: tmp26.finalCode, year: 2026, label: label(tmp26, ago(8)) },
    { id: 'act-6', ts: ago(7.9), ...qc, action: 'print', summary: 'Printed 2 labels for Turmeric / Powder', finalCode: tmp26.finalCode, year: 2026, device: 'TSC TE244 – QC Lab' },
    { id: 'act-7', ts: ago(3), ...scan, action: 'scan', summary: 'Scanned Rosemary / Powder (current code)', finalCode: rsp26.finalCode, year: 2026, device: 'Honeywell 1950g – Dispatch', success: true },
    { id: 'act-8', ts: ago(2), ...scan, action: 'scan', summary: 'Scanned Paprika / Oleoresin (2025 code)', finalCode: ppo25.finalCode, year: 2025, device: 'Honeywell 1950g – Dispatch', success: true },
    { id: 'act-9', ts: ago(1), ...scan, action: 'scan', summary: 'Scan failed: code not recognised', device: 'Phone camera', success: false },
  ];
  activity.reverse(); // newest first

  return {
    version: DB_VERSION,
    codeKeys,
    categories,
    productNames,
    descriptions,
    items,
    codes,
    roles: [
      { id: 'r-admin', name: 'Admin', features: ['generate', 'scan'], isAdmin: true, system: true },
      { id: 'r-operator', name: 'Operator', features: ['generate'], isAdmin: false },
      { id: 'r-warehouse', name: 'Warehouse', features: ['scan'], isAdmin: false },
      { id: 'r-qc', name: 'QC', features: ['generate', 'scan'], isAdmin: false },
    ],
    users: [
      { id: 'u-admin', name: 'Admin User', email: 'admin@demo.com', password: 'demo123', roleId: 'r-admin', active: true, mustChangePassword: false },
      { id: 'u-gen', name: 'Gen Operator', email: 'gen@demo.com', password: 'demo123', roleId: 'r-operator', active: true, mustChangePassword: false },
      { id: 'u-scan', name: 'Warehouse Scanner', email: 'scan@demo.com', password: 'demo123', roleId: 'r-warehouse', active: true, mustChangePassword: false },
      { id: 'u-qc', name: 'QC Analyst', email: 'qc@demo.com', password: 'demo123', roleId: 'r-qc', active: true, mustChangePassword: false },
    ],
    printers: [
      { id: 'p-zebra', name: 'Zebra ZD421 – Warehouse', location: 'Warehouse', media: 'roll', labelSize: '75x50' },
      { id: 'p-tsc', name: 'TSC TE244 – QC Lab', location: 'QC Lab', media: 'roll', labelSize: '100x50' },
      { id: 'p-office', name: 'Office Printer – A4 sheets', location: 'Office', media: 'a4', labelSize: '50x25' },
    ],
    scanners: [
      { id: 's-honeywell', name: 'Honeywell 1950g – Dispatch', location: 'Dispatch', kind: 'handheld' },
      { id: 's-phone', name: 'Phone camera', location: 'Any', kind: 'camera' },
    ],
    settings: { activeYear: 2026, defaultPrinterId: 'p-zebra', defaultScannerId: 's-honeywell' },
    activity,
  };
}
