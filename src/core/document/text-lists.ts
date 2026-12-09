// Listas y ajuste de texto (versión 1.2.2). Las viñetas se escriben dentro del texto («• », «1. »):
// así se ven igual en el lienzo, en PNG, PDF y SVG, y se pueden editar a mano. Puro.

export type ListKind = 'bullet' | 'number';

const BULLET = '• ';
const BULLET_LINE = /^\s*[•◦▪‣·-]\s+/;
const NUMBER_LINE = /^\s*\d{1,3}[.)]\s+/;

/** Qué lista tiene el texto: todas sus líneas con contenido deben empezar igual. */
export function listKind(text: string): ListKind | null {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0) return null;
  if (lines.every((line) => BULLET_LINE.test(line))) return 'bullet';
  if (lines.every((line) => NUMBER_LINE.test(line))) return 'number';
  return null;
}

function strip(line: string): string {
  return line.replace(BULLET_LINE, '').replace(NUMBER_LINE, '');
}

/** Pone o quita la lista. Las líneas vacías se respetan y no cuentan para la numeración. */
export function toggleList(text: string, kind: ListKind): string {
  const current = listKind(text);
  const lines = text.split('\n');
  if (current === kind) return lines.map((line) => (line.trim() === '' ? line : strip(line))).join('\n');
  let count = 0;
  return lines
    .map((line) => {
      if (line.trim() === '') return line;
      count += 1;
      return `${kind === 'bullet' ? BULLET : `${count}. `}${strip(line)}`;
    })
    .join('\n');
}

/** Vuelve a numerar una lista numerada (por ejemplo, después de borrar o agregar líneas). */
export function renumber(text: string): string {
  return listKind(text) === 'number' ? toggleList(toggleList(text, 'number'), 'number') : text;
}

// ---- Ajuste de la letra a la caja ----

export const MIN_FIT_SIZE = 4;

/**
 * El tamaño de letra más grande con el que el texto cabe en `maxHeight` (búsqueda binaria).
 * `measure` dice el alto del texto con un tamaño dado; `max` limita cuánto puede crecer.
 */
export function fitFontSize(measure: (size: number) => number, maxHeight: number, max: number): number {
  let low = MIN_FIT_SIZE;
  let high = Math.max(MIN_FIT_SIZE, Math.round(max));
  if (measure(high) <= maxHeight) return high;
  if (measure(low) > maxHeight) return low;
  while (high - low > 0.5) {
    const middle = (low + high) / 2;
    if (measure(middle) <= maxHeight) low = middle;
    else high = middle;
  }
  return Math.floor(low * 2) / 2;
}
