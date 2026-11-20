// Dónde se dibuja la foto dentro de la zona de trabajo, en píxeles CSS.

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PADDING = 24;
const PADDING_NARROW = 12;

/** La foto entera y centrada, con un margen para las asas. */
export function fitRect(aspect: number, area: { width: number; height: number }): Rect {
  const padding = Math.min(area.width, area.height) < 480 ? PADDING_NARROW : PADDING;
  const width = Math.max(1, area.width - padding * 2);
  const height = Math.max(1, area.height - padding * 2);
  const fitted = width / height > aspect ? { width: height * aspect, height } : { width, height: width / aspect };
  return { x: (area.width - fitted.width) / 2, y: (area.height - fitted.height) / 2, ...fitted };
}

/** Punto de la zona de trabajo a fracciones de la foto. */
export function toUnit(rect: Rect, x: number, y: number): [number, number] {
  return [(x - rect.x) / rect.width, (y - rect.y) / rect.height];
}

export function parseColor(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
