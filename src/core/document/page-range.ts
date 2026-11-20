// Rangos de páginas como los escribe una persona: «1-3, 5, 8-». Puro y sin interfaz.

export type RangeIssue = 'empty' | 'invalid' | 'out-of-range';

export type RangeResult = { ok: true; pages: number[] } | { ok: false; issue: RangeIssue };

const PART = /^(\d+)?\s*(?:(-|–|a)\s*(\d+)?)?$/i;

/**
 * Lee un rango y devuelve los índices (desde 0), en orden y sin repetir. Admite números sueltos,
 * tramos con guion («2-4»), tramos abiertos («-3», «5-») y comas o punto y coma entre partes.
 */
export function parsePageRange(text: string, total: number): RangeResult {
  const parts = text
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
  if (parts.length === 0) return { ok: false, issue: 'empty' };
  const chosen = new Set<number>();
  for (const part of parts) {
    const match = PART.exec(part);
    if (!match || (!match[1] && !match[3])) return { ok: false, issue: 'invalid' };
    const ranged = match[2] !== undefined;
    const start = match[1] ? Number(match[1]) : 1;
    const end = ranged ? (match[3] ? Number(match[3]) : total) : start;
    if (start < 1 || end < 1 || start > total || end > total) return { ok: false, issue: 'out-of-range' };
    const [low, high] = start <= end ? [start, end] : [end, start];
    for (let page = low; page <= high; page += 1) chosen.add(page - 1);
  }
  return { ok: true, pages: [...chosen].sort((a, b) => a - b) };
}

/** Escribe índices (desde 0) como un rango corto: [0,1,2,4] → «1-3, 5». */
export function formatPageRange(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let index = 0;
  while (index < sorted.length) {
    const start = sorted[index] as number;
    let end = start;
    while (sorted[index + 1] === end + 1) {
      index += 1;
      end += 1;
    }
    parts.push(start === end ? String(start + 1) : `${start + 1}-${end + 1}`);
    index += 1;
  }
  return parts.join(', ');
}
