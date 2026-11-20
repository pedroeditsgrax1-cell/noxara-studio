// Matemática de luz y color sobre valores de 0 a 1. Procesamiento clásico de imagen:
// curvas por canal, mezclas con la luminancia y una matriz para el tono.
import { LEVELS_GAP, type Adjustments } from './types';

const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function luminance(r: number, g: number, b: number): number {
  return LUMA_R * r + LUMA_G * g + LUMA_B * b;
}

function toLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function toSrgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
}

/** Curva de un canal: niveles, exposición, brillo, contraste y desvanecido, en ese orden. */
export function toneCurve(value: number, adjust: Adjustments): number {
  let v = value;
  const black = Math.min(adjust.levelsBlack, adjust.levelsWhite - LEVELS_GAP) / 255;
  const white = adjust.levelsWhite / 255;
  if (black !== 0 || white !== 1) v = clamp01((v - black) / (white - black));
  if (adjust.levelsMid !== 0) v = v ** 2 ** (-adjust.levelsMid / 100);
  if (adjust.exposure !== 0) v = clamp01(toSrgb(Math.min(1, toLinear(v) * 2 ** (adjust.exposure / 50))));
  // Brillo: mueve sobre todo los tonos medios; el negro y el blanco no se mueven.
  if (adjust.brightness !== 0) v = clamp01(v + (adjust.brightness / 100) * v * (1 - v));
  if (adjust.contrast !== 0) {
    const c = adjust.contrast / 100;
    const slope = c >= 0 ? 1 + 2 * c : 1 + c;
    v = clamp01((v - 0.5) * slope + 0.5);
  }
  if (adjust.fade !== 0) {
    const lift = (adjust.fade / 100) * 0.3;
    v = lift + v * (1 - lift);
  }
  return v;
}

/** La curva no depende del píxel: se calcula una vez para los 256 valores. */
export function toneTable(adjust: Adjustments): Float32Array {
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) table[i] = toneCurve(i / 255, adjust);
  return table;
}

export function curveIsIdentity(adjust: Adjustments): boolean {
  return (
    adjust.levelsBlack === 0 &&
    adjust.levelsWhite === 255 &&
    adjust.levelsMid === 0 &&
    adjust.exposure === 0 &&
    adjust.brightness === 0 &&
    adjust.contrast === 0 &&
    adjust.fade === 0
  );
}

/** Matriz de giro de tono que conserva la luminancia. */
export function hueMatrix(degrees: number): number[] {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    LUMA_R + c * (1 - LUMA_R) - s * LUMA_R,
    LUMA_G - c * LUMA_G - s * LUMA_G,
    LUMA_B - c * LUMA_B + s * (1 - LUMA_B),
    LUMA_R - c * LUMA_R + s * 0.143,
    LUMA_G + c * (1 - LUMA_G) + s * 0.14,
    LUMA_B - c * LUMA_B - s * 0.283,
    LUMA_R - c * LUMA_R - s * (1 - LUMA_R),
    LUMA_G - c * LUMA_G + s * LUMA_G,
    LUMA_B + c * (1 - LUMA_B) + s * LUMA_B,
  ];
}

export function parseHex(color: string): [number, number, number] {
  const hex = color.length === 4 ? [...color.slice(1)].map((digit) => digit + digit).join('') : color.slice(1, 7);
  const value = Number.parseInt(hex, 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** Luces, sombras, temperatura, tinte, tono, saturación, intensidad y virado de un píxel. */
export interface ColorStage {
  (rgb: [number, number, number]): void;
}

export function colorStage(adjust: Adjustments, tone: { color: string; amount: number } | null): ColorStage | null {
  const { highlights, shadows, temperature, tint, hue, saturation, vibrance } = adjust;
  const toneOn = tone !== null && tone.amount > 0;
  if (!highlights && !shadows && !temperature && !tint && !hue && !saturation && !vibrance && !toneOn) return null;
  const matrix = hue ? hueMatrix(hue) : null;
  const warm = temperature / 100;
  const magenta = tint / 100;
  const sat = saturation / 100;
  const vib = vibrance / 100;
  const toneRgb = toneOn ? parseHex(tone.color) : null;
  const toneAmount = toneOn ? Math.min(1, tone.amount) : 0;
  return (rgb) => {
    let [r, g, b] = rgb;
    if (shadows || highlights) {
      const l = luminance(r, g, b);
      // Pesos con máximo 1 en los tercios oscuro y claro; el negro y el blanco no se mueven.
      const ws = 6.75 * l * (1 - l) * (1 - l);
      const wh = 6.75 * l * l * (1 - l);
      const delta = 0.25 * ((shadows / 100) * ws + (highlights / 100) * wh);
      r += delta;
      g += delta;
      b += delta;
    }
    if (warm) {
      r *= 1 + 0.2 * warm;
      b *= 1 - 0.2 * warm;
    }
    if (magenta) {
      g *= 1 - 0.15 * magenta;
      r *= 1 + 0.05 * magenta;
      b *= 1 + 0.05 * magenta;
    }
    if (matrix) {
      const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = matrix as [number, number, number, number, number, number, number, number, number];
      const nr = m0 * r + m1 * g + m2 * b;
      const ng = m3 * r + m4 * g + m5 * b;
      const nb = m6 * r + m7 * g + m8 * b;
      r = nr;
      g = ng;
      b = nb;
    }
    if (sat || vib) {
      const l = luminance(r, g, b);
      let factor = 1 + sat;
      if (vib) {
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        factor *= 1 + (vib > 0 ? vib * (1 - Math.min(1, spread)) : vib);
      }
      r = l + (r - l) * factor;
      g = l + (g - l) * factor;
      b = l + (b - l) * factor;
    }
    if (toneRgb) {
      const l = clamp01(luminance(r, g, b));
      const overlay = (c: number) => (l < 0.5 ? 2 * l * c : 1 - 2 * (1 - l) * (1 - c));
      r += (overlay(toneRgb[0]) - r) * toneAmount;
      g += (overlay(toneRgb[1]) - g) * toneAmount;
      b += (overlay(toneRgb[2]) - b) * toneAmount;
    }
    rgb[0] = clamp01(r);
    rgb[1] = clamp01(g);
    rgb[2] = clamp01(b);
  };
}

/** Viñeta: 0 en el centro y 1 en las esquinas. Negativa oscurece; positiva aclara. */
export function vignetteWeight(u: number, v: number): number {
  const dx = (u - 0.5) * 2;
  const dy = (v - 0.5) * 2;
  const d = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2;
  const t = Math.min(1, Math.max(0, (d - 0.35) / 0.65));
  return t * t * (3 - 2 * t);
}

export function applyVignette(value: number, amount: number, weight: number): number {
  return amount < 0 ? value * (1 + amount * weight) : value + (1 - value) * amount * weight;
}
