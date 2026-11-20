// Medidas seguras (mejora, bloque 4). Puro. Ancho, alto, X e Y del inspector tienen límites
// razonables según la página; si la persona escribe algo fuera, se ajusta y se avisa. El candado de
// proporción cambia ancho y alto a la vez. «Traer a la página» devuelve a la vista un objeto que
// quedó fuera (y lo achica si es más grande que la página).
import type { Bounds } from './bounds';
import type { BaseObject } from './model';

/** Un objeto puede medir hasta este múltiplo del lado mayor de la página. */
export const MAX_SIZE_FACTOR = 5;
/** Y alejarse de la página hasta este múltiplo de su lado mayor. */
export const MAX_OFFSET_FACTOR = 5;
export const MIN_OBJECT_SIZE = 1;
/** Al traer a la página un objeto más grande que ella, queda a esta fracción de la página. */
export const BRING_FIT = 0.9;

export type MeasureField = 'x' | 'y' | 'width' | 'height';

export interface MeasureLimits {
  minSize: number;
  maxSize: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function measureLimits(page: { width: number; height: number }): MeasureLimits {
  const side = Math.max(page.width, page.height);
  const reach = side * MAX_OFFSET_FACTOR;
  return {
    minSize: MIN_OBJECT_SIZE,
    maxSize: Math.round(side * MAX_SIZE_FACTOR),
    minX: Math.round(-reach),
    maxX: Math.round(page.width + reach),
    minY: Math.round(-reach),
    maxY: Math.round(page.height + reach),
  };
}

export interface CheckedMeasure {
  value: number;
  /** El número no tenía sentido y se ajustó a este límite. */
  clamped: 'min' | 'max' | null;
  limit: number | null;
}

/** Ajusta un valor escrito a los límites de su campo. */
export function checkMeasure(field: MeasureField, value: number, page: { width: number; height: number }): CheckedMeasure {
  const limits = measureLimits(page);
  const [min, max] =
    field === 'width' || field === 'height' ? [limits.minSize, limits.maxSize] : field === 'x' ? [limits.minX, limits.maxX] : [limits.minY, limits.maxY];
  if (!Number.isFinite(value)) return { value: min, clamped: 'min', limit: min };
  if (value < min) return { value: min, clamped: 'min', limit: min };
  if (value > max) return { value: max, clamped: 'max', limit: max };
  return { value, clamped: null, limit: null };
}

type Box = Pick<BaseObject, 'x' | 'y' | 'width' | 'height'>;

/**
 * Nuevo tamaño al escribir ancho o alto. Con el candado, el otro lado sigue la proporción y, si
 * así pasara de los límites, se reduce el que se escribió. La esquina de arriba a la izquierda (X e
 * Y) se queda donde estaba, como siempre en el inspector.
 */
export function resizeBox(
  box: Box,
  field: 'width' | 'height',
  wanted: number,
  locked: boolean,
  page: { width: number; height: number },
): Box & { clamped: boolean } {
  const { minSize, maxSize } = measureLimits(page);
  const ratio = box.width / Math.max(1e-6, box.height);
  let width = field === 'width' ? wanted : box.width;
  let height = field === 'height' ? wanted : box.height;
  let clamped = false;
  if (locked) {
    if (field === 'width') height = width / ratio;
    else width = height * ratio;
  }
  const fit = (value: number) => Math.min(maxSize, Math.max(minSize, value));
  if (locked) {
    // Escala única para que los dos lados queden dentro de los límites.
    let scale = 1;
    if (width > maxSize) scale = Math.min(scale, maxSize / width);
    if (height > maxSize) scale = Math.min(scale, maxSize / height);
    if (width * scale < minSize) scale = Math.max(scale, minSize / width);
    if (height * scale < minSize) scale = Math.max(scale, minSize / height);
    if (scale !== 1) clamped = true;
    width *= scale;
    height *= scale;
  } else {
    if (fit(width) !== width || fit(height) !== height) clamped = true;
    width = fit(width);
    height = fit(height);
  }
  width = Math.max(minSize, Math.round(width * 1000) / 1000);
  height = Math.max(minSize, Math.round(height * 1000) / 1000);
  return { x: box.x, y: box.y, width, height, clamped };
}

/** ¿La caja que ocupa en la página queda entera fuera de ella? */
export function isOffPage(bounds: Bounds, page: { width: number; height: number }): boolean {
  return bounds.right <= 0 || bounds.bottom <= 0 || bounds.left >= page.width || bounds.top >= page.height;
}

/** ¿Se sale (aunque sea en parte) de la página? */
export function leavesPage(bounds: Bounds, page: { width: number; height: number }): boolean {
  return bounds.left < -0.5 || bounds.top < -0.5 || bounds.right > page.width + 0.5 || bounds.bottom > page.height + 0.5;
}

/**
 * Cambio para traer a la página una caja (la que ocupa el objeto, con su giro): si cabe, se mueve
 * lo justo para que quede dentro; si es más grande que la página, se achica (proporcional, desde su
 * centro) al 90 % de la página y se centra. Devuelve `scale` (1 si no cambia el tamaño), `dx`, `dy`
 * y el centro sobre el que se escala.
 */
export function bringIntoPage(bounds: Bounds, page: { width: number; height: number }): { dx: number; dy: number; scale: number } {
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const scale = width > page.width || height > page.height ? Math.min((page.width * BRING_FIT) / width, (page.height * BRING_FIT) / height) : 1;
  const cx = (bounds.left + bounds.right) / 2;
  const cy = (bounds.top + bounds.bottom) / 2;
  const halfW = (width * scale) / 2;
  const halfH = (height * scale) / 2;
  if (scale !== 1) return { dx: page.width / 2 - cx, dy: page.height / 2 - cy, scale };
  const clampCenter = (center: number, half: number, size: number) => Math.min(size - half, Math.max(half, center));
  return { dx: clampCenter(cx, halfW, page.width) - cx, dy: clampCenter(cy, halfH, page.height) - cy, scale };
}
