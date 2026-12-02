import type { DB } from '../types';
import { createSeed, DB_VERSION } from './seed';

const STORAGE_KEY = 'qrsys.db.v1';

let cache: DB | null = null;

function load(): DB {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed && parsed.version === DB_VERSION) return parsed;
    }
  } catch {
    // corrupted or blocked storage: fall through to a fresh seed
  }
  const seed = createSeed();
  persist(seed);
  return seed;
}

function persist(db: DB) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // storage full or unavailable (private mode): keep working in memory
  }
}

/** The in-memory database. Only the mock API should touch this. */
export function db(): DB {
  if (!cache) cache = load();
  return cache;
}

/** Persist the current in-memory state to localStorage. */
export function commit() {
  if (cache) persist(cache);
}

export function resetDb() {
  cache = createSeed();
  persist(cache);
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
