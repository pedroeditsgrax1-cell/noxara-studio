// Conversión de unidades y límites de tamaño del documento.
export const UNITS = ['px', 'mm', 'cm', 'in'] as const;
export type Unit = (typeof UNITS)[number];

export const DPI_SCREEN = 72;
export const DPI_PRINT = 300;

export const MIN_SIDE_PX = 16;
export const MAX_SIDE_PX = 16000;
/** Por encima de esto el lienzo y la memoria de equipos modestos sufren. */
export const MAX_AREA_PX = 144_000_000;

const UNITS_PER_INCH: Record<Exclude<Unit, 'px'>, number> = { in: 1, cm: 2.54, mm: 25.4 };

/** Píxeles exactos, sin redondear. */
function exactPixels(value: number, unit: Unit, dpi: number): number {
  return unit === 'px' ? value : (value / UNITS_PER_INCH[unit]) * dpi;
}

/** Convierte una medida a píxeles enteros según los ppp. */
export function toPixels(value: number, unit: Unit, dpi: number): number {
  return Math.round(exactPixels(value, unit, dpi));
}

/** Convierte píxeles a la unidad pedida. */
export function fromPixels(pixels: number, unit: Unit, dpi: number): number {
  return unit === 'px' ? pixels : (pixels / dpi) * UNITS_PER_INCH[unit];
}

/** Decimales que se muestran por unidad. */
export function unitPrecision(unit: Unit): number {
  if (unit === 'px') return 0;
  return unit === 'mm' ? 1 : 2;
}

/** Cambia una medida de unidad conservando su tamaño físico. */
export function convertValue(value: number, from: Unit, to: Unit, dpi: number): number {
  const converted = fromPixels(exactPixels(value, from, dpi), to, dpi);
  const factor = 10 ** unitPrecision(to);
  return Math.round(converted * factor) / factor;
}

/** Lee lo que escribe la persona; admite coma o punto decimal. */
export function parseDimension(input: string): number | null {
  const text = input.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export type SizeIssue = 'too-small' | 'too-large' | 'area-too-large';

/** Comprueba los límites en píxeles; devuelve el problema o null si es válido. */
export function checkPixelSize(width: number, height: number): SizeIssue | null {
  if (width < MIN_SIDE_PX || height < MIN_SIDE_PX) return 'too-small';
  if (width > MAX_SIDE_PX || height > MAX_SIDE_PX) return 'too-large';
  if (width * height > MAX_AREA_PX) return 'area-too-large';
  return null;
}
