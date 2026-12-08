// Acomodar la foto dentro de un marco (versión 1.2.2), como en otros editores: la foto siempre
// llena el marco y se puede agrandar (zoom) y mover. Se guarda como el recorte de la edición de
// la foto, así que el lienzo, PNG, PDF y SVG la dibujan igual sin nada nuevo. Puro.
import { MIN_CROP, type CropRect } from './types';

export interface Framing {
  /** 1 = la foto justo llena el marco; 2 = el doble de grande… */
  zoom: number;
  /** Centro de lo que se ve, en fracción de la foto (0 a 1). */
  cx: number;
  cy: number;
}

export const MAX_FRAME_ZOOM = 8;

/** La parte de la foto (en fracciones) que llena una caja de esa forma sin zoom. */
function baseSize(image: { width: number; height: number }, box: { width: number; height: number }): { width: number; height: number } {
  const imageAspect = image.width / image.height;
  const boxAspect = box.width / box.height;
  return imageAspect > boxAspect ? { width: boxAspect / imageAspect, height: 1 } : { width: 1, height: imageAspect / boxAspect };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** Recorte que corresponde al zoom y al centro, siempre dentro de la foto. */
export function cropForFraming(image: { width: number; height: number }, box: { width: number; height: number }, framing: Framing): CropRect {
  const base = baseSize(image, box);
  const zoom = clamp(framing.zoom, 1, MAX_FRAME_ZOOM);
  const width = Math.max(MIN_CROP, base.width / zoom);
  const height = Math.max(MIN_CROP, base.height / zoom);
  const x = clamp(framing.cx - width / 2, 0, 1 - width);
  const y = clamp(framing.cy - height / 2, 0, 1 - height);
  return { x: round(x), y: round(y), width: round(width), height: round(height) };
}

/** Lo contrario: de un recorte guardado al zoom y centro (para seguir acomodando). */
export function framingForCrop(image: { width: number; height: number }, box: { width: number; height: number }, crop: CropRect): Framing {
  const base = baseSize(image, box);
  const zoom = clamp(Math.min(base.width / crop.width, base.height / crop.height), 1, MAX_FRAME_ZOOM);
  return { zoom, cx: crop.x + crop.width / 2, cy: crop.y + crop.height / 2 };
}

/** Mueve lo que se ve: `dx`, `dy` son píxeles de la caja (arrastrar a la derecha mueve la foto a la derecha). */
export function panFraming(image: { width: number; height: number }, box: { width: number; height: number }, framing: Framing, dx: number, dy: number): Framing {
  const crop = cropForFraming(image, box, framing);
  const next = { ...framing, cx: framing.cx - (dx / box.width) * crop.width, cy: framing.cy - (dy / box.height) * crop.height };
  const settled = cropForFraming(image, box, next);
  return { ...next, cx: settled.x + settled.width / 2, cy: settled.y + settled.height / 2 };
}
