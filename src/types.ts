export type Feature = 'generate' | 'scan';

export const FEATURE_LABELS: Record<Feature, string> = {
  generate: 'QR Code Generation',
  scan: 'QR Code Scanning',
};

export interface MasterEntity {
  id: string;
  name: string;
  /** Initial code for this category / product name / description, e.g. Rosemary -> "REY" */
  code: string;
  active: boolean;
}

export type Category = MasterEntity;
export type ProductName = MasterEntity;
export type Description = MasterEntity;

export type MasterKind = 'categories' | 'productNames' | 'descriptions';

export interface Item {
  id: string;
  itemNo: number;
  categoryId: string;
  productNameId: string;
  descriptionId: string;
  /** Combined initial code: category-productName-description codes, e.g. "SPE-REY-LIQ" */
  initialCode: string;
  active: boolean;
}

/** An item joined with its master-data names, for display. */
export interface ItemView extends Item {
  category: string;
  categoryCode: string;
  productName: string;
  productNameCode: string;
  description: string;
  descriptionCode: string;
}

export interface CodeEntry {
  id: string;
  itemId: string;
  year: number;
  yearCode: string;
  initialCode: string;
  finalCode: string;
  /** true when the final code was produced by generateFinalCode rather than supplied by the client */
  systemGenerated: boolean;
  updatedAt: string;
}

export interface CodeView extends CodeEntry {
  item: ItemView;
}

export interface Role {
  id: string;
  name: string;
  features: Feature[];
  isAdmin: boolean;
  system?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  roleId: string;
  active: boolean;
  /** true after an admin creates the user or resets their password: they must set their own at next sign-in */
  mustChangePassword: boolean;
}

export type PublicUser = Omit<User, 'password'>;

export type LabelSize = '50x25' | '75x50' | '100x50';

export const LABEL_SIZES: Record<LabelSize, { w: number; h: number; label: string }> = {
  '50x25': { w: 50, h: 25, label: '50 × 25 mm' },
  '75x50': { w: 75, h: 50, label: '75 × 50 mm' },
  '100x50': { w: 100, h: 50, label: '100 × 50 mm' },
};

export type PrinterMedia = 'roll' | 'a4';

export interface Printer {
  id: string;
  name: string;
  location: string;
  media: PrinterMedia;
  labelSize: LabelSize;
}

export interface Scanner {
  id: string;
  name: string;
  location: string;
  kind: 'handheld' | 'camera';
}

export interface Settings {
  activeYear: number;
  defaultPrinterId: string;
  defaultScannerId: string;
}

export type ActivityAction = 'login' | 'upload' | 'generate' | 'print' | 'scan' | 'admin';

export interface ActivityEntry {
  id: string;
  ts: string;
  userId: string;
  userName: string;
  userEmail: string;
  action: ActivityAction;
  summary: string;
  finalCode?: string;
  year?: number;
  device?: string;
  success?: boolean;
  label?: LabelData;
}

/** Everything needed to render (or re-render) a printed label. */
export interface LabelData {
  payload: string;
  itemId: string;
  productName: string;
  category: string;
  description: string;
  initialCode: string;
  finalCode: string;
  year: number;
  yearCode: string;
  generatedAt: string;
}

/** Letter -> two-digit number used to turn initial codes into final codes, e.g. { R: "11", E: "12", Y: "21" } */
export type CodeKey = Record<string, string>;

export interface DB {
  version: number;
  /** One code key per year (keyed by year as a string) */
  codeKeys: Record<string, CodeKey>;
  categories: Category[];
  productNames: ProductName[];
  descriptions: Description[];
  items: Item[];
  codes: CodeEntry[];
  roles: Role[];
  users: User[];
  printers: Printer[];
  scanners: Scanner[];
  settings: Settings;
  activity: ActivityEntry[];
}

/** One row from an uploaded code template, after parsing and validation. */
export interface UploadRow {
  rowNo: number;
  category: string;
  categoryCode: string;
  productName: string;
  productNameCode: string;
  description: string;
  descriptionCode: string;
  /** Combined from the three codes */
  initialCode: string;
  finalCode: string;
  yearCode: string;
  year: number | null;
  errors: string[];
  /** set by previewUpload */
  status?: 'new-item' | 'new-code' | 'update' | 'unchanged';
  existingFinalCode?: string;
  /** true after the system generated this row's final code */
  generated?: boolean;
}

export type ScanMethod = 'camera' | 'handheld' | 'manual';

export type ScanResult =
  | {
      ok: true;
      raw: string;
      item: ItemView;
      code: CodeEntry;
      generatedAt: string | null;
      activeYear: number;
      isActiveYear: boolean;
      currentCode: CodeEntry | null;
    }
  | { ok: false; raw: string; error: string; hint?: string };
