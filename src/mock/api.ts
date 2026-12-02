/**
 * Mock API — the ONLY module screens use to read or change data.
 *
 * Every function is async and resolves after a short delay, like a network
 * call. To connect a real backend, re-implement these functions with fetch()
 * calls and keep the same signatures; no screen needs to change.
 */
import type {
  ActivityEntry,
  CodeEntry,
  CodeKey,
  CodeView,
  Feature,
  Item,
  ItemView,
  LabelData,
  MasterEntity,
  Printer,
  PublicUser,
  Role,
  ScanMethod,
  ScanResult,
  Scanner,
  Settings,
  UploadRow,
  User,
} from '../types';
import { db, commit, resetDb, uid } from './db';
import { combineInitialCode, generateFinalCode, randomCodeKey, validateCodeKey, yearCodeFor } from '../lib/codes';
import { parsePayload } from '../lib/payload';
import { norm } from '../lib/format';

export class ApiError extends Error {}

const delay = (ms = 180) => new Promise((r) => setTimeout(r, ms + Math.random() * 120));
const clone = <T,>(v: T): T => structuredClone(v);
const eqi = (a: string, b: string) => norm(a) === norm(b);

/* ------------------------------------------------------------------ */
/* Actor (the logged-in user) — a real backend would read this from the auth token */

let actor: PublicUser | null = null;
export function setActor(user: PublicUser | null) {
  actor = user;
}

function log(entry: Omit<ActivityEntry, 'id' | 'ts' | 'userId' | 'userName' | 'userEmail'>, who: PublicUser | null = actor) {
  const d = db();
  d.activity.unshift({
    id: uid('act'),
    ts: new Date().toISOString(),
    userId: who?.id ?? 'unknown',
    userName: who?.name ?? 'Unknown',
    userEmail: who?.email ?? '',
    ...entry,
  });
  if (d.activity.length > 3000) d.activity.length = 3000;
}

function requireAdmin() {
  const role = actor && db().roles.find((r) => r.id === db().users.find((u) => u.id === actor!.id)?.roleId);
  if (!role?.isAdmin) throw new ApiError('Only administrators can do this.');
}

function toPublic(u: User): PublicUser {
  const { password: _pw, ...rest } = u;
  return rest;
}

function itemView(item: Item): ItemView {
  const d = db();
  const c = d.categories.find((x) => x.id === item.categoryId);
  const p = d.productNames.find((x) => x.id === item.productNameId);
  const ds = d.descriptions.find((x) => x.id === item.descriptionId);
  return {
    ...item,
    category: c?.name ?? '?',
    categoryCode: c?.code ?? '',
    productName: p?.name ?? '?',
    productNameCode: p?.code ?? '',
    description: ds?.name ?? '?',
    descriptionCode: ds?.code ?? '',
  };
}

const itemLabel = (v: ItemView) => `${v.productName} / ${v.description}`;

/* ------------------------------------------------------------------ */
/* Auth */

export async function login(email: string, password: string): Promise<{ user: PublicUser; role: Role }> {
  await delay(350);
  const d = db();
  const user = d.users.find((u) => eqi(u.email, email));
  if (!user || user.password !== password) throw new ApiError('Incorrect email or password.');
  if (!user.active) throw new ApiError('This account has been deactivated. Contact your administrator.');
  const role = d.roles.find((r) => r.id === user.roleId);
  if (!role) throw new ApiError('Your account has no role assigned. Contact your administrator.');
  log({ action: 'login', summary: 'Signed in' }, toPublic(user));
  commit();
  return clone({ user: toPublic(user), role });
}

export async function getSession(userId: string): Promise<{ user: PublicUser; role: Role } | null> {
  await delay(60);
  const d = db();
  const user = d.users.find((u) => u.id === userId && u.active);
  const role = user && d.roles.find((r) => r.id === user.roleId);
  return user && role ? clone({ user: toPublic(user), role }) : null;
}

/* ------------------------------------------------------------------ */
/* Settings */

export async function getSettings(): Promise<Settings> {
  await delay(60);
  return clone(db().settings);
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  await delay();
  requireAdmin();
  const d = db();
  if (patch.activeYear !== undefined && !d.codes.some((c) => c.year === patch.activeYear)) {
    throw new ApiError(`There is no code set for ${patch.activeYear}. Upload codes for that year first.`);
  }
  const before = d.settings.activeYear;
  d.settings = { ...d.settings, ...patch };
  if (patch.activeYear !== undefined && patch.activeYear !== before) {
    log({ action: 'admin', summary: `Changed active code year from ${before} to ${patch.activeYear}` });
  }
  commit();
  return clone(d.settings);
}

export async function resetDemoData(): Promise<void> {
  await delay(400);
  requireAdmin();
  resetDb();
}

/* ------------------------------------------------------------------ */
/* Master data */

export interface MasterData {
  categories: MasterEntity[];
  productNames: MasterEntity[];
  descriptions: MasterEntity[];
  items: ItemView[];
}

export async function getMasterData(): Promise<MasterData> {
  await delay(120);
  const d = db();
  return clone({
    categories: d.categories,
    productNames: d.productNames,
    descriptions: d.descriptions,
    items: d.items.map(itemView),
  });
}

function createItem(categoryId: string, productNameId: string, descriptionId: string, initialCode: string): Item {
  const d = db();
  const itemNo = d.items.reduce((m, i) => Math.max(m, i.itemNo), 0) + 1;
  const item: Item = { id: 'ITM-' + String(itemNo).padStart(3, '0'), itemNo, categoryId, productNameId, descriptionId, initialCode, active: true };
  d.items.push(item);
  return item;
}

export async function setItemActive(id: string, active: boolean): Promise<void> {
  await delay();
  requireAdmin();
  const item = db().items.find((i) => i.id === id);
  if (!item) throw new ApiError('Item not found.');
  item.active = active;
  log({ action: 'admin', summary: `${active ? 'Reactivated' : 'Deactivated'} item ${item.id} (${itemLabel(itemView(item))})` });
  commit();
}

/* ------------------------------------------------------------------ */
/* Code keys (one per year: letter -> two-digit number) */

export async function listCodeKeys(): Promise<{ year: number; key: CodeKey }[]> {
  await delay(80);
  return clone(
    Object.entries(db().codeKeys)
      .map(([y, key]) => ({ year: Number(y), key }))
      .sort((a, b) => b.year - a.year),
  );
}

export async function saveCodeKey(year: number, key: CodeKey): Promise<void> {
  await delay();
  requireAdmin();
  const clean: CodeKey = {};
  Object.entries(key).forEach(([l, v]) => (clean[l.toUpperCase()] = String(v).trim()));
  const err = validateCodeKey(clean);
  if (err) throw new ApiError(err);
  const d = db();
  const isNew = !d.codeKeys[String(year)];
  d.codeKeys[String(year)] = clean;
  log({ action: 'admin', summary: `${isNew ? 'Created' : 'Updated'} the ${year} code key` });
  commit();
}

/** Creates a key for a new year: random numbers, or a copy of another year's key. */
export async function createCodeKey(year: number, from: 'random' | number): Promise<CodeKey> {
  await delay();
  requireAdmin();
  const d = db();
  if (!Number.isInteger(year) || year < 2000 || year > 2099) throw new ApiError('Enter a year between 2000 and 2099.');
  if (d.codeKeys[String(year)]) throw new ApiError(`A code key for ${year} already exists.`);
  const key = from === 'random' ? randomCodeKey() : clone(d.codeKeys[String(from)]);
  if (!key) throw new ApiError('The year to copy from has no code key.');
  d.codeKeys[String(year)] = key;
  log({ action: 'admin', summary: `Created the ${year} code key (${from === 'random' ? 'random' : `copied from ${from}`})` });
  commit();
  return clone(key);
}

/* ------------------------------------------------------------------ */
/* Code sets */

export async function getYears(): Promise<number[]> {
  await delay(60);
  return Array.from(new Set(db().codes.map((c) => c.year))).sort((a, b) => b - a);
}

export async function listCodes(year?: number): Promise<CodeView[]> {
  await delay(120);
  const d = db();
  const items = new Map(d.items.map((i) => [i.id, itemView(i)]));
  return clone(
    d.codes
      .filter((c) => year === undefined || c.year === year)
      .map((c) => ({ ...c, item: items.get(c.itemId)! }))
      .filter((c) => c.item)
      .sort((a, b) => b.year - a.year || a.item.itemNo - b.item.itemNo),
  );
}

function findByName(list: MasterEntity[], name: string) {
  return list.find((e) => eqi(e.name, name));
}

function findItemByNames(category: string, productName: string, description: string): Item | undefined {
  const d = db();
  const c = findByName(d.categories, category);
  const p = findByName(d.productNames, productName);
  const ds = findByName(d.descriptions, description);
  if (!c || !p || !ds) return undefined;
  return d.items.find((i) => i.categoryId === c.id && i.productNameId === p.id && i.descriptionId === ds.id);
}

/** Checks a row's code for one master-data kind against what is already stored and against other rows. */
function checkEntityCode(
  list: MasterEntity[],
  kindLabel: string,
  name: string,
  code: string,
  fileCodes: Map<string, string>, // code -> name, from earlier rows in the file
): string | null {
  const existing = findByName(list, name);
  if (existing && existing.code && existing.code !== code) return `${kindLabel} "${existing.name}" already has code ${existing.code} (file says ${code})`;
  const owner = list.find((e) => e.code === code && !eqi(e.name, name));
  if (owner) return `${kindLabel} code ${code} is already used by "${owner.name}"`;
  const fileOwner = fileCodes.get(code);
  if (fileOwner && !eqi(fileOwner, name)) return `${kindLabel} code ${code} is used for both "${fileOwner}" and "${name}" in this file`;
  fileCodes.set(code, name);
  return null;
}

const SERVER_CHECK = /^(Final code already used|.* already has code|.* code [A-Z]+ is (already used|used for both))/;

function previewRows(rows: UploadRow[]): UploadRow[] {
  const d = db();
  const fileCodes = { cat: new Map<string, string>(), pn: new Map<string, string>(), ds: new Map<string, string>() };
  return rows.map((input) => {
    const row: UploadRow = { ...input, errors: input.errors.filter((e) => !SERVER_CHECK.test(e)) };
    delete row.status;
    delete row.existingFinalCode;
    if (row.categoryCode && row.category) {
      const e = checkEntityCode(d.categories, 'Category', row.category, row.categoryCode, fileCodes.cat);
      if (e) row.errors.push(e);
    }
    if (row.productNameCode && row.productName) {
      const e = checkEntityCode(d.productNames, 'Product name', row.productName, row.productNameCode, fileCodes.pn);
      if (e) row.errors.push(e);
    }
    if (row.descriptionCode && row.description) {
      const e = checkEntityCode(d.descriptions, 'Description', row.description, row.descriptionCode, fileCodes.ds);
      if (e) row.errors.push(e);
    }
    if (row.year === null) return row;
    const item = findItemByNames(row.category, row.productName, row.description);
    if (row.finalCode) {
      const clash = d.codes.find((c) => c.year === row.year && eqi(c.finalCode, row.finalCode) && c.itemId !== item?.id);
      if (clash) {
        const other = d.items.find((i) => i.id === clash.itemId);
        row.errors.push(`Final code already used by ${other ? itemLabel(itemView(other)) : clash.itemId} in ${row.year}`);
      }
    }
    if (!item) {
      row.status = 'new-item';
      return row;
    }
    const existing = d.codes.find((c) => c.itemId === item.id && c.year === row.year);
    if (!existing) row.status = 'new-code';
    else {
      row.existingFinalCode = existing.finalCode;
      row.status = eqi(existing.finalCode, row.finalCode) && eqi(existing.initialCode, row.initialCode) ? 'unchanged' : 'update';
    }
    return row;
  });
}

/** Adds status (new item / new code / update) and cross-checks against stored codes. */
export async function previewUpload(rows: UploadRow[]): Promise<UploadRow[]> {
  await delay(250);
  requireAdmin();
  return clone(previewRows(rows));
}

/** Fills in missing final codes by converting each row's initial codes with that year's code key. */
export async function generateMissingFinalCodes(rows: UploadRow[]): Promise<UploadRow[]> {
  await delay(400);
  requireAdmin();
  const d = db();
  const out = rows.map((input) => {
    // Retrying: drop a previous "no key" error, the key may exist now.
    const r = { ...input, errors: input.errors.filter((e) => !e.startsWith('No code key')) };
    if (r.finalCode || r.year === null || r.errors.length) return r;
    const key = d.codeKeys[String(r.year)];
    if (!key) return { ...r, errors: [...r.errors, `No code key for ${r.year}. Add one in Admin → Code Key.`] };
    try {
      const finalCode = generateFinalCode([r.categoryCode, r.productNameCode, r.descriptionCode], key, r.yearCode);
      return { ...r, finalCode, generated: true };
    } catch (e) {
      return { ...r, errors: [...r.errors, e instanceof Error ? e.message : 'Could not generate the final code'] };
    }
  });
  return clone(previewRows(out));
}

export interface UploadSummary {
  saved: number;
  skipped: number;
  itemsCreated: number;
  codesCreated: number;
  codesUpdated: number;
  years: number[];
}

/** Creates or updates items and the code set for each year in the rows; other years are untouched. */
export async function saveCodeUpload(rows: UploadRow[], fileName: string): Promise<UploadSummary> {
  await delay(500);
  requireAdmin();
  const d = db();
  const checked = previewRows(rows);
  const valid = checked.filter((r) => r.errors.length === 0 && r.finalCode && r.year !== null);
  if (!valid.length) throw new ApiError('There are no valid rows to save.');

  const ensure = (list: MasterEntity[], name: string, code: string, prefix: string) => {
    let e = findByName(list, name);
    if (!e) {
      e = { id: uid(prefix), name: name.trim(), code, active: true };
      list.push(e);
    } else if (!e.code) e.code = code;
    return e;
  };

  const summary: UploadSummary = { saved: 0, skipped: rows.length - valid.length, itemsCreated: 0, codesCreated: 0, codesUpdated: 0, years: [] };
  const now = new Date().toISOString();
  for (const r of valid) {
    const year = r.year!;
    const c = ensure(d.categories, r.category, r.categoryCode, 'cat');
    const p = ensure(d.productNames, r.productName, r.productNameCode, 'pro');
    const ds = ensure(d.descriptions, r.description, r.descriptionCode, 'des');
    const initialCode = combineInitialCode([c.code, p.code, ds.code]);
    let item = d.items.find((i) => i.categoryId === c.id && i.productNameId === p.id && i.descriptionId === ds.id);
    if (!item) {
      item = createItem(c.id, p.id, ds.id, initialCode);
      summary.itemsCreated++;
    }
    item.initialCode = initialCode;
    const existing = d.codes.find((x) => x.itemId === item!.id && x.year === year);
    const values = {
      yearCode: r.yearCode.toUpperCase() || yearCodeFor(year),
      initialCode,
      finalCode: r.finalCode.toUpperCase(),
      systemGenerated: !!r.generated,
      updatedAt: now,
    };
    if (existing) {
      if (r.status !== 'unchanged') {
        Object.assign(existing, values);
        summary.codesUpdated++;
      }
    } else {
      d.codes.push({ id: uid('code'), itemId: item.id, year, ...values });
      summary.codesCreated++;
    }
    summary.saved++;
    if (!summary.years.includes(year)) summary.years.push(year);
  }
  summary.years.sort();
  log({
    action: 'upload',
    summary: `Uploaded ${summary.years.join(', ')} codes from ${fileName}: ${summary.codesCreated} new, ${summary.codesUpdated} updated, ${summary.itemsCreated} new items, ${summary.skipped} skipped`,
    year: summary.years.length === 1 ? summary.years[0] : undefined,
  });
  commit();
  return summary;
}

/* ------------------------------------------------------------------ */
/* Generation, printing, scanning */

export async function recordGeneration(label: LabelData): Promise<void> {
  await delay(120);
  log({ action: 'generate', summary: `Generated QR for ${label.productName} / ${label.description}`, finalCode: label.finalCode, year: label.year, label });
  commit();
}

export async function recordPrint(label: LabelData, copies: number, device: string, reprint = false): Promise<void> {
  await delay(60);
  log({
    action: 'print',
    summary: `${reprint ? 'Reprinted' : 'Printed'} ${copies} label${copies === 1 ? '' : 's'} for ${label.productName} / ${label.description}`,
    finalCode: label.finalCode,
    year: label.year,
    device,
  });
  commit();
}

export async function recordDownload(label: LabelData): Promise<void> {
  await delay(60);
  log({ action: 'print', summary: `Downloaded label PNG for ${label.productName} / ${label.description}`, finalCode: label.finalCode, year: label.year, device: 'PNG download' });
  commit();
}

export async function listRecentGenerations(limit = 8): Promise<ActivityEntry[]> {
  await delay(80);
  return clone(db().activity.filter((a) => a.action === 'generate' && a.label).slice(0, limit));
}

const METHOD_LABEL: Record<ScanMethod, string> = { camera: 'camera', handheld: 'handheld scanner', manual: 'manual entry' };

export async function resolveScan(text: string, method: ScanMethod, device: string): Promise<ScanResult> {
  await delay(200);
  const d = db();
  const raw = text.trim();
  const fail = (error: string, hint?: string): ScanResult => {
    log({ action: 'scan', summary: `Scan failed (${METHOD_LABEL[method]}): ${error}`, device, success: false });
    commit();
    return { ok: false, raw, error, hint };
  };
  if (!raw) return { ok: false, raw, error: 'Nothing was scanned.' };

  const parsed = parsePayload(raw);
  let code: CodeEntry | undefined;
  let generatedAt: string | null = null;
  if (parsed) {
    code = d.codes.find((c) => c.year === parsed.year && eqi(c.finalCode, parsed.finalCode));
    if (!code) return fail('This QR code is not recognised.', `No ${parsed.year} code "${parsed.finalCode}" exists in the system.`);
    if (code.itemId !== parsed.itemId) {
      return fail('The QR data does not match our records.', 'The item in the QR code is different from the item registered for this code. The label may be damaged or altered.');
    }
    generatedAt = parsed.generatedAt;
  } else if (/^[A-Z0-9]+(-[A-Z0-9]+)+$/i.test(raw)) {
    code = d.codes.find((c) => eqi(c.finalCode, raw));
    if (!code) return fail('Code not found.', `"${raw}" does not match any final code in any year.`);
  } else {
    return fail(
      'This is not a valid product QR code.',
      'Expected a product label QR (MK|final code|year|item|date) or a final code such as RSP-0142-Y26.',
    );
  }

  const itemRaw = d.items.find((i) => i.id === code!.itemId);
  if (!itemRaw) return fail('The item for this code no longer exists.');
  const item = itemView(itemRaw);
  const activeYear = d.settings.activeYear;
  const isActiveYear = code.year === activeYear;
  const currentCode = isActiveYear ? code : d.codes.find((c) => c.itemId === item.id && c.year === activeYear) ?? null;
  log({
    action: 'scan',
    summary: `Scanned ${itemLabel(item)} via ${METHOD_LABEL[method]}${isActiveYear ? ' (current code)' : ` (${code.year} code)`}`,
    finalCode: code.finalCode,
    year: code.year,
    device,
    success: true,
  });
  commit();
  return clone({ ok: true, raw, item, code, generatedAt, activeYear, isActiveYear, currentCode });
}

/* ------------------------------------------------------------------ */
/* Users and roles */

export async function listUsers(): Promise<PublicUser[]> {
  await delay(100);
  return clone(db().users.map(toPublic));
}

export async function listRoles(): Promise<Role[]> {
  await delay(80);
  return clone(db().roles);
}

function activeAdminCount(excludeUserId?: string) {
  const d = db();
  return d.users.filter((u) => u.active && u.id !== excludeUserId && d.roles.find((r) => r.id === u.roleId)?.isAdmin).length;
}

/** A readable temporary password, e.g. "Kp7m-Tx4q-Wn2z" (no look-alike characters). */
function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  const s = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

const sameFeatures = (a: Feature[], b: Feature[]) => [...a].sort().join() === [...b].sort().join();

/** Picks the role matching the ticked access, creating one if no role has exactly those features. */
function resolveRole(features: Feature[], isAdmin: boolean): Role {
  const d = db();
  if (isAdmin) {
    const admin = d.roles.find((r) => r.isAdmin);
    if (!admin) throw new ApiError('No administrator role exists.');
    return admin;
  }
  if (!features.length) throw new ApiError('Tick at least one: QR Code Generation or QR Code Scanning.');
  const existing = d.roles.find((r) => !r.isAdmin && sameFeatures(r.features, features));
  if (existing) return existing;
  const name = features.length === 2 ? 'Generate & Scan' : features[0] === 'generate' ? 'Generate only' : 'Scan only';
  const role: Role = { id: uid('r'), name, features: [...features], isAdmin: false };
  d.roles.push(role);
  return role;
}

/** Name of the role the given access would map to (for showing in the form). */
export function describeAccess(roles: Role[], features: Feature[], isAdmin: boolean): string {
  if (isAdmin) return roles.find((r) => r.isAdmin)?.name ?? 'Admin';
  if (!features.length) return '—';
  return roles.find((r) => !r.isAdmin && sameFeatures(r.features, features))?.name ?? (features.length === 2 ? 'Generate & Scan' : features[0] === 'generate' ? 'Generate only' : 'Scan only');
}

/**
 * Creates or updates a user. Access is given as ticked features (or full admin access).
 * New users get a generated temporary password, returned once, and must change it at first sign-in.
 */
export async function saveUser(input: {
  id?: string;
  name: string;
  email: string;
  features: Feature[];
  isAdmin: boolean;
}): Promise<{ user: PublicUser; tempPassword?: string }> {
  await delay();
  requireAdmin();
  const d = db();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new ApiError('Name is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('Enter a valid email address.');
  if (d.users.some((u) => eqi(u.email, email) && u.id !== input.id)) throw new ApiError('Another user already has this email.');
  let user: User;
  let tempPassword: string | undefined;
  if (input.id) {
    user = d.users.find((u) => u.id === input.id)!;
    if (!user) throw new ApiError('User not found.');
    const wasAdmin = d.roles.find((r) => r.id === user.roleId)?.isAdmin;
    if (wasAdmin && !input.isAdmin && user.active && activeAdminCount(user.id) === 0) {
      throw new ApiError('At least one active administrator is required.');
    }
    const role = resolveRole(input.features, input.isAdmin);
    Object.assign(user, { name, email, roleId: role.id });
  } else {
    const role = resolveRole(input.features, input.isAdmin);
    tempPassword = generatePassword();
    user = { id: uid('u'), name, email, password: tempPassword, roleId: role.id, active: true, mustChangePassword: true };
    d.users.push(user);
  }
  const roleName = d.roles.find((r) => r.id === user.roleId)?.name;
  log({ action: 'admin', summary: `${input.id ? 'Updated' : 'Created'} user ${email} (${roleName})` });
  commit();
  return clone({ user: toPublic(user), tempPassword });
}

/** Generates a new temporary password; the user must change it at next sign-in. */
export async function resetPassword(id: string): Promise<string> {
  await delay();
  requireAdmin();
  const user = db().users.find((u) => u.id === id);
  if (!user) throw new ApiError('User not found.');
  const tempPassword = generatePassword();
  user.password = tempPassword;
  user.mustChangePassword = true;
  log({ action: 'admin', summary: `Reset password for ${user.email}` });
  commit();
  return tempPassword;
}

/** The signed-in user sets their own password (required after a temporary one). */
export async function changePassword(currentPassword: string, newPassword: string): Promise<PublicUser> {
  await delay(300);
  const user = actor && db().users.find((u) => u.id === actor!.id);
  if (!user) throw new ApiError('Please sign in again.');
  if (user.password !== currentPassword) throw new ApiError('Your current password is incorrect.');
  if (newPassword.length < 8) throw new ApiError('The new password must be at least 8 characters.');
  if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) throw new ApiError('The new password must contain letters and numbers.');
  if (newPassword === currentPassword) throw new ApiError('Choose a password different from the current one.');
  user.password = newPassword;
  user.mustChangePassword = false;
  log({ action: 'admin', summary: 'Changed own password' }, toPublic(user));
  commit();
  return clone(toPublic(user));
}

export async function setUserActive(id: string, active: boolean): Promise<void> {
  await delay();
  requireAdmin();
  const d = db();
  const user = d.users.find((u) => u.id === id);
  if (!user) throw new ApiError('User not found.');
  if (!active && id === actor?.id) throw new ApiError('You cannot deactivate your own account.');
  if (!active && d.roles.find((r) => r.id === user.roleId)?.isAdmin && activeAdminCount(id) === 0) {
    throw new ApiError('At least one active administrator is required.');
  }
  user.active = active;
  log({ action: 'admin', summary: `${active ? 'Reactivated' : 'Deactivated'} user ${user.email}` });
  commit();
}

export async function saveRole(input: { id?: string; name: string; features: Feature[] }): Promise<Role> {
  await delay();
  requireAdmin();
  const d = db();
  const name = input.name.trim();
  if (!name) throw new ApiError('Role name is required.');
  if (d.roles.some((r) => eqi(r.name, name) && r.id !== input.id)) throw new ApiError(`A role named "${name}" already exists.`);
  if (!input.features.length) throw new ApiError('Select at least one feature.');
  let role: Role;
  if (input.id) {
    role = d.roles.find((r) => r.id === input.id)!;
    if (!role) throw new ApiError('Role not found.');
    if (role.system) throw new ApiError('The Admin role cannot be changed.');
    Object.assign(role, { name, features: input.features });
  } else {
    role = { id: uid('r'), name, features: input.features, isAdmin: false };
    d.roles.push(role);
  }
  log({ action: 'admin', summary: `${input.id ? 'Updated' : 'Created'} role "${name}" (${input.features.join(', ')})` });
  commit();
  return clone(role);
}

export async function deleteRole(id: string): Promise<void> {
  await delay();
  requireAdmin();
  const d = db();
  const role = d.roles.find((r) => r.id === id);
  if (!role) throw new ApiError('Role not found.');
  if (role.system) throw new ApiError('The Admin role cannot be deleted.');
  const n = d.users.filter((u) => u.roleId === id).length;
  if (n) throw new ApiError(`${n} user${n === 1 ? ' has' : 's have'} this role. Reassign them first.`);
  d.roles = d.roles.filter((r) => r.id !== id);
  log({ action: 'admin', summary: `Deleted role "${role.name}"` });
  commit();
}

/* ------------------------------------------------------------------ */
/* Devices (simulated) */

export async function listDevices(): Promise<{ printers: Printer[]; scanners: Scanner[]; settings: Settings }> {
  await delay(80);
  const d = db();
  return clone({ printers: d.printers, scanners: d.scanners, settings: d.settings });
}

export async function savePrinter(input: Omit<Printer, 'id'> & { id?: string }): Promise<Printer> {
  await delay();
  requireAdmin();
  const d = db();
  if (!input.name.trim()) throw new ApiError('Printer name is required.');
  let p: Printer;
  if (input.id) {
    p = d.printers.find((x) => x.id === input.id)!;
    if (!p) throw new ApiError('Printer not found.');
    Object.assign(p, { ...input, name: input.name.trim() });
  } else {
    p = { ...input, name: input.name.trim(), id: uid('p') };
    d.printers.push(p);
  }
  commit();
  return clone(p);
}

export async function deletePrinter(id: string): Promise<void> {
  await delay();
  requireAdmin();
  const d = db();
  if (d.settings.defaultPrinterId === id) throw new ApiError('Choose another default printer before removing this one.');
  d.printers = d.printers.filter((p) => p.id !== id);
  commit();
}

export async function saveScanner(input: Omit<Scanner, 'id'> & { id?: string }): Promise<Scanner> {
  await delay();
  requireAdmin();
  const d = db();
  if (!input.name.trim()) throw new ApiError('Scanner name is required.');
  let s: Scanner;
  if (input.id) {
    s = d.scanners.find((x) => x.id === input.id)!;
    if (!s) throw new ApiError('Scanner not found.');
    Object.assign(s, { ...input, name: input.name.trim() });
  } else {
    s = { ...input, name: input.name.trim(), id: uid('s') };
    d.scanners.push(s);
  }
  commit();
  return clone(s);
}

export async function deleteScanner(id: string): Promise<void> {
  await delay();
  requireAdmin();
  const d = db();
  if (d.settings.defaultScannerId === id) throw new ApiError('Choose another default scanner before removing this one.');
  d.scanners = d.scanners.filter((s) => s.id !== id);
  commit();
}

export async function setDefaultDevice(kind: 'printer' | 'scanner', id: string): Promise<void> {
  await delay(100);
  requireAdmin();
  const d = db();
  if (kind === 'printer') d.settings.defaultPrinterId = id;
  else d.settings.defaultScannerId = id;
  commit();
}

/* ------------------------------------------------------------------ */
/* Activity log */

export async function listActivity(): Promise<ActivityEntry[]> {
  await delay(150);
  requireAdmin();
  return clone(db().activity.map(({ label: _l, ...rest }) => rest));
}
