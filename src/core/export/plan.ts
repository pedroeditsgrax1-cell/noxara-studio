// Medidas de lo que se exporta (Etapa 8): página en puntos para el PDF y píxeles de cada página
// según la escala o los ppp pedidos, con los límites que aguanta un navegador. Puro.

/** Lado máximo de un lienzo en los navegadores. */
export const EXPORT_MAX_SIDE = 16384;
/** Megapíxeles por página: más que esto agota la memoria de equipos modestos. */
export const EXPORT_MAX_AREA = 50_000_000;
const POINTS_PER_INCH = 72;

export const PDF_RESOLUTIONS = [72, 150, 300] as const;
export type PdfResolution = (typeof PDF_RESOLUTIONS)[number];

/** Escalas de las imágenes (Etapa 10: de la mitad a cuatro veces el tamaño del diseño). */
export const IMAGE_SCALES = [0.5, 1, 2, 3, 4] as const;
export type ImageScale = (typeof IMAGE_SCALES)[number];
/** Compatibilidad con la Etapa 8. */
export const PNG_SCALES = IMAGE_SCALES;

interface Sized {
  width: number;
  height: number;
  dpi: number;
}

/** Tamaño real de la página en puntos (1/72 de pulgada), según sus ppp. */
export function pagePoints(doc: Sized): { width: number; height: number } {
  return { width: (doc.width / doc.dpi) * POINTS_PER_INCH, height: (doc.height / doc.dpi) * POINTS_PER_INCH };
}

export interface RasterPlan {
  /** Escala que se aplica al tamaño en píxeles del documento. */
  scale: number;
  width: number;
  height: number;
  /** La escala pedida no cabía y se redujo. */
  capped: boolean;
}

/** Píxeles de una página a la escala pedida, reducidos si pasan de los límites. */
export function rasterPlan(doc: { width: number; height: number }, requested: number): RasterPlan {
  let scale = requested;
  const side = Math.max(doc.width, doc.height) * scale;
  if (side > EXPORT_MAX_SIDE) scale = EXPORT_MAX_SIDE / Math.max(doc.width, doc.height);
  const area = doc.width * doc.height * scale * scale;
  if (area > EXPORT_MAX_AREA) scale = Math.sqrt(EXPORT_MAX_AREA / (doc.width * doc.height));
  const width = Math.max(1, Math.floor(doc.width * scale));
  const height = Math.max(1, Math.floor(doc.height * scale));
  return { scale: width / doc.width, width, height, capped: scale < requested - 1e-9 };
}

/** Medidas pedidas a mano (Etapa 10), en píxeles. Puede deformar si no conserva la proporción. */
export interface SizePlan {
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  capped: boolean;
  /** Ancho y alto no siguen la proporción del diseño: se estira. */
  stretched: boolean;
}

/** Lado mínimo de una exportación con medidas a mano. */
export const MIN_EXPORT_SIDE = 16;

/**
 * Medidas exactas: si pasan de los límites se reducen las dos por igual (sin cambiar la
 * proporción pedida). Una diferencia de menos de un píxel con la del diseño no cuenta como estirar.
 */
export function sizePlan(doc: { width: number; height: number }, width: number, height: number): SizePlan {
  let w = Math.max(MIN_EXPORT_SIDE, Math.round(width));
  let h = Math.max(MIN_EXPORT_SIDE, Math.round(height));
  let capped = false;
  const side = Math.max(w, h);
  if (side > EXPORT_MAX_SIDE) {
    const factor = EXPORT_MAX_SIDE / side;
    w = Math.max(1, Math.floor(w * factor));
    h = Math.max(1, Math.floor(h * factor));
    capped = true;
  }
  if (w * h > EXPORT_MAX_AREA) {
    const factor = Math.sqrt(EXPORT_MAX_AREA / (w * h));
    w = Math.max(1, Math.floor(w * factor));
    h = Math.max(1, Math.floor(h * factor));
    capped = true;
  }
  const keptHeight = (w * doc.height) / doc.width;
  return { width: w, height: h, scaleX: w / doc.width, scaleY: h / doc.height, capped, stretched: Math.abs(keptHeight - h) >= 1 };
}

/** Alto que conserva la proporción del diseño para un ancho, y al revés. */
export function heightForWidth(doc: { width: number; height: number }, width: number): number {
  return Math.max(1, Math.round((width * doc.height) / doc.width));
}

export function widthForHeight(doc: { width: number; height: number }, height: number): number {
  return Math.max(1, Math.round((height * doc.width) / doc.height));
}

/** Escala para dibujar la página a unos ppp concretos. */
export function scaleForResolution(doc: Sized, ppp: number): number {
  return ppp / doc.dpi;
}

/** Nombre de la imagen de una página: «nombre-pagina-3.png», con ceros si hay muchas. */
export function pageFileName(base: string, index: number, total: number, extension: string): string {
  const digits = String(total).length;
  return `${base}-pagina-${String(index + 1).padStart(digits, '0')}.${extension}`;
}
