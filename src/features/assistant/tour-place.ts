// Dónde va la tarjeta de un recorrido guiado (mejora, bloque 8). Puro: recibe medidas y devuelve la
// posición. Nunca tapa el botón señalado si cabe en otro sitio y nunca sale de la pantalla.

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type CardSide = 'below' | 'above' | 'right' | 'left' | 'center' | 'sheet-bottom' | 'sheet-top' | 'overlap';

export interface CardPlace {
  left: number;
  top: number;
  side: CardSide;
}

/** Ancho por debajo del cual la tarjeta va como hoja, abajo o arriba (celular). */
export const NARROW = 640;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }, gap = 12): CardPlace {
  const maxLeft = view.width - card.width - gap;
  const maxTop = view.height - card.height - gap;
  if (view.width < NARROW) {
    // En el celular, abajo de lado a lado; si el botón está abajo, arriba.
    const left = clamp((view.width - card.width) / 2, gap, maxLeft);
    if (target && target.top + target.height > view.height - card.height - gap * 2 && target.top > card.height + gap * 2) return { left, top: gap, side: 'sheet-top' };
    return { left, top: Math.max(gap, maxTop), side: 'sheet-bottom' };
  }
  if (!target) return { left: clamp((view.width - card.width) / 2, gap, maxLeft), top: clamp((view.height - card.height) / 2, gap, maxTop), side: 'center' };
  const centerX = target.left + target.width / 2;
  const centerY = target.top + target.height / 2;
  const below = target.top + target.height + gap;
  if (below + card.height <= view.height - gap) return { left: clamp(centerX - card.width / 2, gap, maxLeft), top: below, side: 'below' };
  const above = target.top - gap - card.height;
  if (above >= gap) return { left: clamp(centerX - card.width / 2, gap, maxLeft), top: above, side: 'above' };
  const right = target.left + target.width + gap;
  if (right + card.width <= view.width - gap) return { left: right, top: clamp(centerY - card.height / 2, gap, maxTop), side: 'right' };
  const left = target.left - gap - card.width;
  if (left >= gap) return { left, top: clamp(centerY - card.height / 2, gap, maxTop), side: 'left' };
  // El botón ocupa casi toda la pantalla (por ejemplo, la línea de tiempo entera): en una esquina.
  return { left: maxLeft, top: Math.max(gap, maxTop), side: 'overlap' };
}

/** Selectores de un paso en orden de preferencia («a, b» → ["a", "b"]). */
export function splitTargets(target: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (const char of target) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (char === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
