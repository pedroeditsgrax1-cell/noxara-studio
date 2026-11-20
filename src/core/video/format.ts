// Formato del video y encuadre de los clips (mejora, bloque 2). Puro.
import { fitPageToSize } from '../document/pages';
import { FULL_CROP, MIN_CROP, type CropRect } from '../photo/types';
import type { ClipFraming, DocumentObject, FramingMode, NoxaraDocument, Page } from '../document/model';

export const VIDEO_FORMATS = [
  { id: '9:16', width: 9, height: 16 },
  { id: '16:9', width: 16, height: 9 },
  { id: '1:1', width: 1, height: 1 },
  { id: '4:5', width: 4, height: 5 },
  { id: '3:4', width: 3, height: 4 },
] as const;
export type VideoFormatId = (typeof VIDEO_FORMATS)[number]['id'];

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/** Medidas del formato conservando el lado corto actual (pares, como pide el video H.264). */
export function formatSize(current: { width: number; height: number }, id: VideoFormatId): { width: number; height: number } {
  const format = VIDEO_FORMATS.find((item) => item.id === id) ?? VIDEO_FORMATS[0];
  const short = Math.min(current.width, current.height);
  if (format.width === format.height) return { width: even(short), height: even(short) };
  const ratio = Math.max(format.width, format.height) / Math.min(format.width, format.height);
  return format.width > format.height ? { width: even(short * ratio), height: even(short) } : { width: even(short), height: even(short * ratio) };
}

/** El formato de unas medidas, si es uno de los de video (con un 1 % de margen). */
export function matchFormat(width: number, height: number): VideoFormatId | null {
  const ratio = width / height;
  const found = VIDEO_FORMATS.find((format) => Math.abs(format.width / format.height - ratio) / ratio < 0.01);
  return found?.id ?? null;
}

export function defaultFraming(mode: FramingMode): ClipFraming {
  return { mode, crop: { ...FULL_CROP } };
}

/** Recorte válido: dentro del archivo y con un lado mínimo. */
export function cleanCrop(crop: CropRect): CropRect {
  const width = Math.min(1, Math.max(MIN_CROP, crop.width));
  const height = Math.min(1, Math.max(MIN_CROP, crop.height));
  return {
    x: Math.min(1 - width, Math.max(0, crop.x)),
    y: Math.min(1 - height, Math.max(0, crop.y)),
    width,
    height,
  };
}

/** Recorte con zoom (100 % = el archivo entero) centrado en un punto (fracciones). */
export function zoomCrop(zoom: number, centerX: number, centerY: number, aspect: number): CropRect {
  const scale = 1 / Math.min(8, Math.max(1, zoom));
  // `aspect` es la proporción de la página respecto a la del archivo: el recorte la respeta.
  const width = aspect >= 1 ? scale : scale * aspect;
  const height = aspect >= 1 ? scale / aspect : scale;
  return cleanCrop({ x: centerX - width / 2, y: centerY - height / 2, width, height });
}

/** Cómo se ajusta el archivo dentro de la caja con cada encuadre. */
export function framingFit(mode: FramingMode): 'cover' | 'contain' {
  return mode === 'fill' || mode === 'crop' ? 'cover' : 'contain';
}

/** Un objeto con encuadre ocupa la página entera, derecho. */
export function applyFraming<T extends DocumentObject>(object: T, page: { width: number; height: number }): T {
  if ((object.type !== 'image' && object.type !== 'video') || !object.framing) return object;
  const fit = framingFit(object.framing.mode);
  const same = object.x === 0 && object.y === 0 && object.width === page.width && object.height === page.height && object.rotation === 0 && object.fit === fit;
  return same ? object : { ...object, x: 0, y: 0, width: page.width, height: page.height, rotation: 0, fit };
}

export function reframePage(page: Page, size: { width: number; height: number }): Page {
  let changed = false;
  const objects = page.objects.map((object) => {
    const next = applyFraming(object, size);
    if (next !== object) changed = true;
    return next;
  });
  return changed ? { ...page, objects } : page;
}

/** Cambia el formato: cada página se adapta (como «ver completa») y los clips con encuadre llenan la nueva. */
export function changeFormat(doc: NoxaraDocument, id: VideoFormatId): NoxaraDocument {
  const size = formatSize(doc, id);
  if (size.width === doc.width && size.height === doc.height) return doc;
  const pages = doc.pages.map((page) => reframePage(fitPageToSize(page, doc, size), size));
  return { ...doc, width: size.width, height: size.height, pages };
}
