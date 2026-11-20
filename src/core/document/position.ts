// Posición en la página (mejora, bloque 1; menú del clic derecho). Coloca lo seleccionado, como
// un bloque, en uno de los 11 sitios de la página, con un margen opcional. Usa la caja real que
// ocupa cada objeto en la página: con su giro y, si está dentro de grupos, con los de ellos.
import { objectBounds, rotatePoint, unionBounds, type Bounds } from './bounds';
import type { DocumentObject } from './model';
import { ancestorsOf, findObject } from './tree';

export const PAGE_POSITIONS = [
  'center',
  'center-x',
  'center-y',
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;
export type PagePosition = (typeof PAGE_POSITIONS)[number];

export interface Offset {
  id: string;
  dx: number;
  dy: number;
}

type Point = { x: number; y: number };

/** Esquinas de la caja de un objeto en el espacio en que está expresado (página o su grupo). */
function corners(object: DocumentObject): Point[] {
  const center = { x: object.x + object.width / 2, y: object.y + object.height / 2 };
  return [
    { x: object.x, y: object.y },
    { x: object.x + object.width, y: object.y },
    { x: object.x + object.width, y: object.y + object.height },
    { x: object.x, y: object.y + object.height },
  ].map((point) => rotatePoint(point, center, object.rotation));
}

/** Caja que ocupa un objeto en la página, aunque esté dentro de grupos girados. */
export function pageBoundsOf(objects: readonly DocumentObject[], id: string): Bounds | null {
  const object = findObject(objects, id);
  if (!object) return null;
  const chain = ancestorsOf(objects, id);
  if (chain.length === 0) return objectBounds(object);
  let points = corners(object);
  // Del grupo más interno al más externo: cada uno pasa sus coordenadas locales a las de su padre.
  for (const group of [...chain].reverse()) {
    const center = { x: group.x + group.width / 2, y: group.y + group.height / 2 };
    points = points.map((point) => rotatePoint({ x: group.x + point.x, y: group.y + point.y }, center, group.rotation));
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

/** Desplazamiento en la página para llevar la caja `box` al sitio pedido dentro de `frame`. */
export function pageShift(box: Bounds, frame: Bounds, position: PagePosition): { dx: number; dy: number } {
  const cx = (frame.left + frame.right) / 2 - (box.left + box.right) / 2;
  const cy = (frame.top + frame.bottom) / 2 - (box.top + box.bottom) / 2;
  const left = frame.left - box.left;
  const right = frame.right - box.right;
  const top = frame.top - box.top;
  const bottom = frame.bottom - box.bottom;
  switch (position) {
    case 'center':
      return { dx: cx, dy: cy };
    case 'center-x':
      return { dx: cx, dy: 0 };
    case 'center-y':
      return { dx: 0, dy: cy };
    case 'top-left':
      return { dx: left, dy: top };
    case 'top-center':
      return { dx: cx, dy: top };
    case 'top-right':
      return { dx: right, dy: top };
    case 'middle-left':
      return { dx: left, dy: cy };
    case 'middle-right':
      return { dx: right, dy: cy };
    case 'bottom-left':
      return { dx: left, dy: bottom };
    case 'bottom-center':
      return { dx: cx, dy: bottom };
    case 'bottom-right':
      return { dx: right, dy: bottom };
  }
}

/**
 * Cuánto mover cada objeto (en las coordenadas de su nivel) para que el conjunto quede en la
 * posición pedida de la página, con `margin` píxeles hasta el borde. Los objetos son hermanos (de
 * la página o de un mismo grupo): se mueven juntos, sin cambiar su colocación entre ellos.
 */
export function positionOffsets(
  objects: readonly DocumentObject[],
  ids: readonly string[],
  position: PagePosition,
  page: { width: number; height: number },
  margin = 0,
): Offset[] {
  const boxes = ids.map((id) => pageBoundsOf(objects, id)).filter((box): box is Bounds => box !== null);
  const union = unionBounds(boxes);
  if (!union || ids.length === 0) return [];
  const inset = Math.max(0, Math.min(margin, page.width / 2, page.height / 2));
  const frame = { left: inset, top: inset, right: page.width - inset, bottom: page.height - inset };
  const shift = pageShift(union, frame, position);
  // Dentro de grupos girados, el desplazamiento de la página se gira al revés para cada hijo.
  const rotation = ancestorsOf(objects, ids[0] as string).reduce((sum, group) => sum + group.rotation, 0);
  const local = rotatePoint({ x: shift.dx, y: shift.dy }, { x: 0, y: 0 }, -rotation);
  return ids.map((id) => ({ id, dx: local.x, dy: local.y }));
}
