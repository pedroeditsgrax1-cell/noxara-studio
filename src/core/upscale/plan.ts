// Qué se pide (multiplicador o medidas propias, y qué hacer si la proporción no coincide) y
// cómo se traduce a píxeles: la zona del original que se usa y dónde va en el resultado.
// Puro: lo comparten la pantalla, el Worker de imagen, el de IA y Vitest.
import { croppedSize, normalizeCrop, type PixelCrop } from './crop';
import type { ResampleMethod } from './kernels';
import type { SourceRect } from './resample';

/** 1x es «solo recortar»: la zona recortada a su tamaño, sin ampliar. */
export const MULTIPLIERS = [1, 1.5, 2, 3, 4] as const;
export type Multiplier = (typeof MULTIPLIERS)[number];

export type SizeChoice = { kind: 'multiplier'; factor: Multiplier } | { kind: 'custom'; width: number; height: number; keepRatio: boolean };

/** Si las medidas no tienen la proporción del original. */
export type FitMode = 'crop' | 'fit' | 'stretch';
/** Con qué se rellena lo que sobra al ajustar. */
export type FillKind = 'transparent' | 'color' | 'edge';

export type UpscaleMethod = ResampleMethod | 'ai';
export type AiQuality = 'standard' | 'high';

/** Color del relleno inicial: es contenido de la imagen, no de la interfaz. */
export const DEFAULT_FILL_COLOR = '#FFFFFF';

export interface UpscaleSettings {
  size: SizeChoice;
  /** `null` hasta que la persona elige: si la proporción no coincide, no se adivina. */
  fit: FitMode | null;
  fill: FillKind;
  /** `#RRGGBB`. */
  fillColor: string;
  method: UpscaleMethod;
  aiQuality: AiQuality;
  /**
   * Recorte libre antes de todo, en píxeles del original; `null` = la imagen entera. Las
   * medidas, los multiplicadores y la proporción se calculan sobre la zona recortada.
   */
  crop: PixelCrop | null;
}

export function defaultSettings(): UpscaleSettings {
  return { size: { kind: 'multiplier', factor: 2 }, fit: null, fill: 'transparent', fillColor: DEFAULT_FILL_COLOR, method: 'lanczos', aiQuality: 'standard', crop: null };
}

/** Lo que se amplía: la zona recortada o la imagen entera. */
export function baseSize(source: Size, settings: Pick<UpscaleSettings, 'crop'>): Size {
  return croppedSize(source, settings.crop ?? null);
}

export interface Size {
  width: number;
  height: number;
}

/** Rectángulo entero del resultado. */
export interface PlaceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UpscalePlan {
  width: number;
  height: number;
  /**
   * Recorte que se saca del original antes de todo (copia exacta, sin remuestrear). `src` y lo
   * demás se miden sobre esa zona, que pasa a ser «la imagen». `null` = la imagen entera.
   */
  crop: PixelCrop | null;
  /** Zona de la imagen (ya recortada) que se usa; puede salirse: al extender bordes se repite el borde. */
  src: SourceRect;
  /** Dónde va la imagen dentro del resultado; `null` = lo ocupa entero. */
  place: PlaceRect | null;
  /** Relleno de lo que queda fuera de `place`: RGBA de 0 a 255. */
  fill: [number, number, number, number];
  /** La proporción de lo que se ve cambió respecto al original. */
  reshaped: boolean;
  /** Recorte o ajuste: el contenido se movió dentro del cuadro. */
  moved: boolean;
}

export function targetSize(source: Size, size: SizeChoice): Size {
  if (size.kind === 'custom') return { width: Math.round(size.width), height: Math.round(size.height) };
  return { width: Math.round(source.width * size.factor), height: Math.round(source.height * size.factor) };
}

/** Alto que conserva la proporción para un ancho dado (y al revés). */
export function heightForWidth(source: Size, width: number): number {
  return Math.max(1, Math.round((width * source.height) / source.width));
}

export function widthForHeight(source: Size, height: number): number {
  return Math.max(1, Math.round((height * source.width) / source.height));
}

/** Coincide si, redondeando, uno de los lados sale del otro con la proporción del original. */
export function sameRatio(source: Size, target: Size): boolean {
  return heightForWidth(source, target.width) === target.height || widthForHeight(source, target.height) === target.width;
}

/** Hay que elegir qué hacer con la proporción (de la zona recortada, si hay recorte). */
export function needsFit(source: Size, settings: UpscaleSettings): boolean {
  const base = baseSize(source, settings);
  return !sameRatio(base, targetSize(base, settings.size));
}

export function parseHexColor(hex: string): [number, number, number, number] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return [255, 255, 255, 255];
  const value = Number.parseInt(match[1] as string, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 255];
}

/** Escala efectiva respecto al original (la mayor de las dos si se deforma). */
export function effectiveScale(plan: UpscalePlan): number {
  const inner = plan.place ?? { width: plan.width, height: plan.height };
  return Math.max(inner.width / plan.src.width, inner.height / plan.src.height);
}

/**
 * Traduce lo pedido a píxeles. Sin modo elegido y con la proporción distinta devuelve `null`:
 * la pantalla pide que se elija.
 */
export function planFor(original: Size, settings: UpscaleSettings): UpscalePlan | null {
  const crop = normalizeCrop(settings.crop ?? null, original);
  // Con recorte, «la imagen» es la zona recortada; el contenido se movió dentro del cuadro.
  const source = crop ? { width: crop.width, height: crop.height } : original;
  const cropped = crop !== null;
  const { width, height } = targetSize(source, settings.size);
  if (width < 1 || height < 1) return null;
  const full: SourceRect = { x: 0, y: 0, width: source.width, height: source.height };
  const base = { width, height, crop, fill: [0, 0, 0, 0] as [number, number, number, number] };
  if (sameRatio(source, { width, height })) return { ...base, src: full, place: null, reshaped: cropped && !sameRatio(original, source), moved: cropped };
  if (settings.fit === null) return null;
  if (settings.fit === 'stretch') return { ...base, src: full, place: null, reshaped: true, moved: cropped };
  if (settings.fit === 'crop') {
    // Cubre todo el resultado y recorta lo que sobra, centrado.
    const scale = Math.max(width / source.width, height / source.height);
    const w = width / scale;
    const h = height / scale;
    return { ...base, src: { x: (source.width - w) / 2, y: (source.height - h) / 2, width: w, height: h }, place: null, reshaped: true, moved: true };
  }
  // Ajustar: cabe entera, centrada; lo que sobra se rellena.
  const scale = Math.min(width / source.width, height / source.height);
  const innerW = Math.max(1, Math.min(width, Math.round(source.width * scale)));
  const innerH = Math.max(1, Math.min(height, Math.round(source.height * scale)));
  const place = { x: Math.floor((width - innerW) / 2), y: Math.floor((height - innerH) / 2), width: innerW, height: innerH };
  if (settings.fill === 'edge') {
    // Una zona mayor que la imagen: el remuestreo repite el borde en lo que sobra.
    const sx = innerW / source.width;
    const sy = innerH / source.height;
    return { ...base, src: { x: -place.x / sx, y: -place.y / sy, width: width / sx, height: height / sy }, place: null, reshaped: true, moved: true };
  }
  const fill = settings.fill === 'color' ? parseHexColor(settings.fillColor) : ([0, 0, 0, 0] as [number, number, number, number]);
  return { ...base, src: full, place, fill, reshaped: true, moved: true };
}

/** Clave de lo que produce un resultado: si cambia, el resultado mostrado ya no corresponde. */
export function settingsKey(source: Size, settings: UpscaleSettings): string {
  const plan = planFor(source, settings);
  return JSON.stringify([plan, settings.method, settings.method === 'ai' ? settings.aiQuality : null]);
}
