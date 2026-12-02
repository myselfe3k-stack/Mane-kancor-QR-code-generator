/**
 * QR payload format (plain text, pipe-separated):
 *   MK|<FINAL CODE>|<YEAR>|<ITEM ID>|<GENERATED DATE ISO>
 */
export const PAYLOAD_PREFIX = 'MK';

export interface ParsedPayload {
  finalCode: string;
  year: number;
  itemId: string;
  generatedAt: string;
}

export function buildPayload(p: ParsedPayload): string {
  return [PAYLOAD_PREFIX, p.finalCode, p.year, p.itemId, p.generatedAt].join('|');
}

export function parsePayload(text: string): ParsedPayload | null {
  const parts = text.trim().split('|').map((s) => s.trim());
  if (parts.length !== 5 || parts[0].toUpperCase() !== PAYLOAD_PREFIX) return null;
  const [, finalCode, yearStr, itemId, generatedAt] = parts;
  const year = Number(yearStr);
  if (!finalCode || !itemId || !Number.isInteger(year) || year < 2000 || year > 2099) return null;
  if (Number.isNaN(Date.parse(generatedAt))) return null;
  return { finalCode, year, itemId, generatedAt };
}
