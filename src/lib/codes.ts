/**
 * Code rules. Kept in one place so the client's exact rules can replace these
 * without touching any screen.
 *
 *  - Category, product name and description each have an initial code (letters),
 *    e.g. Spice Extracts = SPE, Rosemary = REY, Liquid = LIQ.
 *  - The item's initial code combines them: SPE-REY-LIQ.
 *  - Each year has a code key mapping every letter to a two-digit number,
 *    e.g. R = 11, E = 12, Y = 21, so REY -> 111221.
 *  - Final code = each part converted with that year's key, plus the year code:
 *    <SPE digits>-111221-<LIQ digits>-Y26
 */
import type { CodeKey } from '../types';

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** 2025 -> "Y25", 2026 -> "Y26" */
export function yearCodeFor(year: number): string {
  return 'Y' + String(year % 100).padStart(2, '0');
}

/** A category / product name / description code: 2–5 letters. */
export function isEntityCode(code: string): boolean {
  return /^[A-Z]{2,5}$/.test(code);
}

/** SPE + REY + LIQ -> "SPE-REY-LIQ" */
export function combineInitialCode(parts: string[]): string {
  return parts.map((p) => p.trim().toUpperCase()).join('-');
}

/** REY -> "111221" using the year's code key. */
export function encodeSegment(segment: string, key: CodeKey): string {
  return segment
    .toUpperCase()
    .split('')
    .map((ch) => {
      const n = key[ch];
      if (!n) throw new Error(`The code key has no number for the letter "${ch}".`);
      return n;
    })
    .join('');
}

/**
 * Final code from the item's initial code parts, the year's code key and the year code.
 * (["SPE","REY","LIQ"], key, "Y26") -> "xxxxxx-111221-xxxxxx-Y26"
 */
export function generateFinalCode(initialParts: string[], key: CodeKey, yearCode: string): string {
  return [...initialParts.map((p) => encodeSegment(p, key)), yearCode.trim().toUpperCase()].join('-');
}

/** Checks a code key: every letter A–Z has a unique two-digit number (10–99). Returns an error message or null. */
export function validateCodeKey(key: CodeKey): string | null {
  const seen = new Map<string, string>();
  for (const l of LETTERS) {
    const v = (key[l] ?? '').trim();
    if (!/^[1-9]\d$/.test(v)) return `Letter ${l} needs a two-digit number from 10 to 99.`;
    if (seen.has(v)) return `Letters ${seen.get(v)} and ${l} both use ${v}. Each letter needs its own number.`;
    seen.set(v, l);
  }
  return null;
}

/** Deterministic pseudo-random generator, so seeded keys are stable. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random key with unique numbers 10–99. `fixed` letters keep the given numbers. */
export function randomCodeKey(seed = Date.now(), fixed: CodeKey = {}): CodeKey {
  const rand = mulberry32(seed);
  const used = new Set(Object.values(fixed));
  const pool = Array.from({ length: 90 }, (_, i) => String(i + 10)).filter((n) => !used.has(n));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const key: CodeKey = {};
  for (const l of LETTERS) key[l] = fixed[l] ?? pool.pop()!;
  return key;
}

/**
 * Masks a code for display, keeping dashes and only the last few characters:
 * "SPE-REY-LIQ" -> "XXX-XXY-LIQ".
 */
export function maskCode(code: string): string {
  const total = code.replace(/[^A-Za-z0-9]/g, '').length;
  let visible = Math.min(4, Math.floor(total / 2));
  const out = code.split('');
  for (let i = out.length - 1; i >= 0; i--) {
    if (!/[A-Za-z0-9]/.test(out[i])) continue;
    if (visible > 0) visible--;
    else out[i] = 'X';
  }
  return out.join('');
}
