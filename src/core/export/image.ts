// Formatos de imagen de la exportación (Etapa 10): PNG, JPG y WebP, su calidad, transparencia y
// el peso estimado antes de exportar. Puro: el navegador solo codifica.

export const IMAGE_FORMATS = ['png', 'jpeg', 'webp'] as const;
export type ImageFormat = (typeof IMAGE_FORMATS)[number];

export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

export const IMAGE_MIME: Record<ImageFormat, ImageMime> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
export const IMAGE_EXTENSION: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };

/** Calidad inicial de JPG y WebP: sin artefactos visibles en texto y con un archivo ligero. */
export const DEFAULT_IMAGE_QUALITY = 0.9;
export const MIN_IMAGE_QUALITY = 0.1;
export const MAX_IMAGE_QUALITY = 1;

/** Papel del JPG si la persona no elige otro: el mismo blanco que hay bajo la página. */
export const DEFAULT_JPEG_PAPER = '#FFFFFF';

/** ¿El formato guarda transparencia? JPG no: lo transparente se rellena con un color. */
export function keepsTransparency(format: ImageFormat): boolean {
  return format !== 'jpeg';
}

/** ¿El formato tiene calidad ajustable? PNG siempre es sin pérdida. */
export function hasQuality(format: ImageFormat, lossless: boolean): boolean {
  return format === 'jpeg' || (format === 'webp' && !lossless);
}

/**
 * Calidad que se pasa al navegador. En Chromium, WebP con calidad 1 es sin pérdida; por eso la
 * calidad con pérdida se queda en 0.99 como mucho y «sin pérdida» pide exactamente 1.
 */
export function encoderQuality(format: ImageFormat, quality: number, lossless: boolean): number | undefined {
  if (format === 'png') return undefined;
  if (format === 'webp' && lossless) return 1;
  const clamped = Math.min(MAX_IMAGE_QUALITY, Math.max(MIN_IMAGE_QUALITY, quality));
  return format === 'webp' ? Math.min(0.99, clamped) : clamped;
}

export interface SampleSize {
  bytes: number;
  pixels: number;
}

/** Límites del exponente: el peso nunca crece más deprisa que los píxeles ni mucho más despacio. */
const MIN_GROWTH = 0.45;
const MAX_GROWTH = 1.05;

/**
 * Peso aproximado de cada página, más el índice del ZIP si son varias. Con una muestra, bytes por
 * píxel. Con dos muestras del mismo dibujo a tamaños distintos se ajusta `bytes = a · píxeles^k`:
 * al ampliar, una imagen comprimida pesa menos por píxel (hay más zonas lisas), y una recta
 * exageraba el peso al doble en un JPG a 2x (medido en la Etapa 10).
 */
export function estimateImageBytes(sample: SampleSize | readonly SampleSize[], targetPixels: number, pages: number): number {
  const samples = (Array.isArray(sample) ? sample : [sample]).filter((item) => item.pixels > 0 && item.bytes > 0);
  const largest = samples.reduce<SampleSize | null>((best, item) => (!best || item.pixels > best.pixels ? item : best), null);
  if (!largest || pages <= 0 || targetPixels <= 0) return 0;
  const smallest = samples.reduce((best, item) => (item.pixels < best.pixels ? item : best), largest);
  let growth = 1;
  if (smallest.pixels < largest.pixels) {
    growth = Math.log(largest.bytes / smallest.bytes) / Math.log(largest.pixels / smallest.pixels);
    growth = Math.min(MAX_GROWTH, Math.max(MIN_GROWTH, Number.isFinite(growth) ? growth : 1));
  }
  const perPage = largest.bytes * (targetPixels / largest.pixels) ** growth;
  return Math.round(perPage * pages + (pages > 1 ? pages * 120 + 22 : 0));
}

/** Lado mayor de la muestra que se codifica para estimar el peso. */
export const ESTIMATE_SIDE = 640;

/** Tipo real de unos bytes de imagen por su cabecera. */
export function sniffImage(bytes: Uint8Array): ImageFormat | 'gif' | 'svg' | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (bytes.length >= 6 && ascii(0, 3) === 'GIF') return 'gif';
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  return null;
}

/** Fragmentos de un WebP (RIFF): sin pérdida es `VP8L`; con pérdida, `VP8 ` (y `ALPH` si hay transparencia). */
export function webpChunks(bytes: Uint8Array): string[] {
  const chunks: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  while (at + 8 <= bytes.length) {
    chunks.push(String.fromCharCode(...bytes.subarray(at, at + 4)));
    const size = view.getUint32(at + 4, true);
    at += 8 + size + (size % 2);
  }
  return chunks;
}
