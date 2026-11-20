// Recorte libre de «Recortar, mejorar y ampliar»: un rectángulo en píxeles enteros del original
// que se aplica antes de todo lo demás. Puro: lo comparten la pantalla, los Workers y Vitest.
import type { RGBAImage } from '../photo/pipeline';
import type { Size } from './plan';

/** Zona recortada, en píxeles enteros del original. */
export interface PixelCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Proporciones rápidas del recorte. */
export const UPSCALE_CROP_ASPECTS = ['free', 'original', '1:1', '4:5', '3:4', '16:9', '9:16'] as const;
export type UpscaleCropAspect = (typeof UPSCALE_CROP_ASPECTS)[number];

/** Lado mínimo del recorte, en píxeles. */
export const MIN_CROP_PIXELS = 8;

/** Ancho entre alto de una proporción; `null` si es libre. */
export function cropAspectRatio(aspect: UpscaleCropAspect, source: Size): number | null {
  if (aspect === 'free') return null;
  if (aspect === 'original') return source.width / source.height;
  const [w, h] = aspect.split(':').map(Number) as [number, number];
  return w / h;
}

/** El recorte cubre la imagen entera: no hay recorte. */
export function isFullCrop(crop: PixelCrop | null, source: Size): boolean {
  return crop === null || (crop.x === 0 && crop.y === 0 && crop.width === source.width && crop.height === source.height);
}

/** Recorte válido: enteros, dentro de la imagen y con un lado mínimo. */
export function clampPixelCrop(crop: PixelCrop, source: Size): PixelCrop {
  const minW = Math.min(MIN_CROP_PIXELS, source.width);
  const minH = Math.min(MIN_CROP_PIXELS, source.height);
  const width = Math.min(source.width, Math.max(minW, Math.round(Number.isFinite(crop.width) ? crop.width : source.width)));
  const height = Math.min(source.height, Math.max(minH, Math.round(Number.isFinite(crop.height) ? crop.height : source.height)));
  const x = Math.min(source.width - width, Math.max(0, Math.round(Number.isFinite(crop.x) ? crop.x : 0)));
  const y = Math.min(source.height - height, Math.max(0, Math.round(Number.isFinite(crop.y) ? crop.y : 0)));
  return { x, y, width, height };
}

/** Lo que de verdad se usa: `null` si no hay recorte o si cubre la imagen entera. */
export function normalizeCrop(crop: PixelCrop | null, source: Size): PixelCrop | null {
  if (!crop) return null;
  const clamped = clampPixelCrop(crop, source);
  return isFullCrop(clamped, source) ? null : clamped;
}

/** Tamaño de lo que se amplía: la zona recortada o la imagen entera. */
export function croppedSize(source: Size, crop: PixelCrop | null): Size {
  const used = normalizeCrop(crop, source);
  return used ? { width: used.width, height: used.height } : { width: source.width, height: source.height };
}

/**
 * Recorte con esa proporción, lo más grande posible dentro de la imagen y centrado en el
 * recorte actual (o en la imagen si no hay).
 */
export function cropForAspect(source: Size, ratio: number, current: PixelCrop | null): PixelCrop {
  let width = source.width;
  let height = Math.round(width / ratio);
  if (height > source.height) {
    height = source.height;
    width = Math.round(height * ratio);
  }
  const base = current ?? { x: 0, y: 0, width: source.width, height: source.height };
  const cx = base.x + base.width / 2;
  const cy = base.y + base.height / 2;
  return clampPixelCrop({ x: cx - width / 2, y: cy - height / 2, width, height }, source);
}

/**
 * Cambia un campo y, con proporción fija, el otro lado; se queda dentro de la imagen. Mover el
 * borde izquierdo o el de arriba encoge el recorte si ya no cabe (sin proporción fija): así
 * escribir primero «desde la izquierda» con la foto entera funciona.
 */
export function resizeCropField(crop: PixelCrop, source: Size, field: 'x' | 'y' | 'width' | 'height', value: number, ratio: number | null): PixelCrop {
  const next = { ...crop, [field]: value };
  if (ratio === null && field === 'x') next.width = Math.min(next.width, source.width - Math.max(0, Math.min(source.width - MIN_CROP_PIXELS, value)));
  if (ratio === null && field === 'y') next.height = Math.min(next.height, source.height - Math.max(0, Math.min(source.height - MIN_CROP_PIXELS, value)));
  if (ratio !== null && field === 'width') next.height = Math.round(next.width / ratio);
  if (ratio !== null && field === 'height') next.width = Math.round(next.height * ratio);
  if (ratio !== null && (next.width > source.width || next.height > source.height)) {
    const shrink = Math.min(source.width / next.width, source.height / next.height);
    next.width = Math.floor(next.width * shrink);
    next.height = Math.floor(next.height * shrink);
  }
  // Al crecer, si se sale, se desliza hacia dentro antes de recortar.
  return clampPixelCrop(next, source);
}

/** De fracciones (las del recuadro sobre la foto) a píxeles enteros, y al revés. */
export function cropFromFractions(rect: { x: number; y: number; width: number; height: number }, source: Size): PixelCrop {
  const x0 = Math.round(rect.x * source.width);
  const y0 = Math.round(rect.y * source.height);
  const x1 = Math.round((rect.x + rect.width) * source.width);
  const y1 = Math.round((rect.y + rect.height) * source.height);
  return clampPixelCrop({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, source);
}

export function cropToFractions(crop: PixelCrop | null, source: Size): { x: number; y: number; width: number; height: number } {
  if (!crop) return { x: 0, y: 0, width: 1, height: 1 };
  return { x: crop.x / source.width, y: crop.y / source.height, width: crop.width / source.width, height: crop.height / source.height };
}

/** Copia exacta de la zona (sin remuestrear). */
export function cropPixels(image: RGBAImage, crop: PixelCrop): RGBAImage {
  const { x, y, width, height } = clampPixelCrop(crop, image);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const from = ((y + row) * image.width + x) * 4;
    data.set(image.data.subarray(from, from + width * 4), row * width * 4);
  }
  return { width, height, data };
}
