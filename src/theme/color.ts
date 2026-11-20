// Cálculo de color sin DOM: contraste WCAG, mezclas y composición de colores con alfa.

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseHex(hex: string): Rgba {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!match?.[1]) throw new Error(`Color no válido: ${hex}`);
  const value = parseInt(match[1], 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
    a: match[2] ? parseInt(match[2], 16) / 255 : 1,
  };
}

function toHex({ r, g, b }: Rgba): string {
  const part = (value: number) => Math.round(value).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

/** Mezcla en sRGB, como un degradado de CSS. `amount` 0 da `from`; 1 da `to`. */
export function mix(from: string, to: string, amount: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const at = (x: number, y: number) => x + (y - x) * amount;
  return toHex({ r: at(a.r, b.r), g: at(a.g, b.g), b: at(a.b, b.b), a: 1 });
}

/** Color resultante de pintar `top` (con su alfa) sobre `bottom` (opaco). */
export function composite(top: string, bottom: string): string {
  return mix(bottom, top.slice(0, 7), parseHex(top).a);
}

/** Lo mismo que `#RRGGBB` con otro alfa, para el lienzo. */
export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Relación de contraste WCAG, de 1 a 21. */
export function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
