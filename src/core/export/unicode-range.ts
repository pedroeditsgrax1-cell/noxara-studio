// Rangos `unicode-range` de una regla @font-face (Etapa 10): la exportación a SVG incluye solo los
// trozos de una tipografía que cubren las letras usadas. Puro.

/** «U+0000-00FF, U+0131, U+04??» → rangos [desde, hasta]. Sin descriptor, toda la tabla. */
export function parseUnicodeRange(value: string): [number, number][] {
  if (!value.trim()) return [[0, 0x10ffff]];
  return value.split(',').flatMap((piece) => {
    const text = piece.trim().replace(/^u\+/i, '');
    if (text.includes('?')) {
      const from = Number.parseInt(text.replace(/\?/g, '0'), 16);
      const to = Number.parseInt(text.replace(/\?/g, 'F'), 16);
      return Number.isFinite(from) && Number.isFinite(to) ? [[from, to] as [number, number]] : [];
    }
    const [first, last] = text.split('-');
    const start = Number.parseInt(first ?? '', 16);
    const end = last ? Number.parseInt(last, 16) : start;
    return Number.isFinite(start) && Number.isFinite(end) ? [[start, end] as [number, number]] : [];
  });
}

/** ¿Alguna de las letras cae en alguno de los rangos? */
export function rangesCover(ranges: readonly [number, number][], chars: ReadonlySet<number>): boolean {
  for (const char of chars) if (ranges.some(([from, to]) => char >= from && char <= to)) return true;
  return false;
}
