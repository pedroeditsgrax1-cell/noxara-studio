// Alinear y distribuir. Trabaja con cajas girables y devuelve desplazamientos.
import { centerX, centerY, objectBounds, unionBounds, type Bounds } from './bounds';
import type { BaseObject } from './model';

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';
export type Axis = 'x' | 'y';

type Box = Pick<BaseObject, 'id' | 'x' | 'y' | 'width' | 'height' | 'rotation'>;

export interface Offset {
  id: string;
  dx: number;
  dy: number;
}

function offsetFor(mode: AlignMode, box: Bounds, frame: Bounds): { dx: number; dy: number } {
  switch (mode) {
    case 'left':
      return { dx: frame.left - box.left, dy: 0 };
    case 'center-x':
      return { dx: centerX(frame) - centerX(box), dy: 0 };
    case 'right':
      return { dx: frame.right - box.right, dy: 0 };
    case 'top':
      return { dx: 0, dy: frame.top - box.top };
    case 'center-y':
      return { dx: 0, dy: centerY(frame) - centerY(box) };
    case 'bottom':
      return { dx: 0, dy: frame.bottom - box.bottom };
  }
}

/**
 * Con un objeto alinea respecto al lienzo; con varios, entre ellos
 * (respecto a la caja que los envuelve a todos).
 */
export function alignObjects(objects: readonly Box[], mode: AlignMode, page: { width: number; height: number }): Offset[] {
  const boxes = objects.map(objectBounds);
  const frame =
    objects.length === 1
      ? { left: 0, top: 0, right: page.width, bottom: page.height }
      : unionBounds(boxes);
  if (!frame) return [];
  return objects.map((object, index) => ({
    id: object.id,
    ...offsetFor(mode, boxes[index] as Bounds, frame),
  }));
}

/**
 * Junta las piezas sin dejar huecos: las acomoda en filas (como están, de arriba abajo y de
 * izquierda a derecha), cada una pegada a la anterior. Empieza en la esquina de arriba a la
 * izquierda del grupo, así que no se salen de donde estaban.
 */
export function packObjects(objects: readonly Box[], gap = 0): Offset[] {
  if (objects.length < 2) return [];
  const items = objects
    .map((object) => ({ object, box: objectBounds(object) }))
    .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
  const rows: (typeof items)[] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    const first = row?.[0];
    // Va en la misma fila si su centro cae a la altura de la primera pieza de esa fila.
    if (row && first && centerY(item.box) < first.box.bottom) row.push(item);
    else rows.push([item]);
  }
  const frame = unionBounds(items.map((item) => item.box));
  if (!frame) return [];
  const offsets: Offset[] = [];
  let top = frame.top;
  for (const row of rows) {
    row.sort((a, b) => a.box.left - b.box.left);
    let left = frame.left;
    let tallest = 0;
    for (const { object, box } of row) {
      offsets.push({ id: object.id, dx: left - box.left, dy: top - box.top });
      left += box.right - box.left + gap;
      tallest = Math.max(tallest, box.bottom - box.top);
    }
    top += tallest + gap;
  }
  return offsets;
}

/** Deja el mismo hueco entre objetos consecutivos. Los dos extremos no se mueven. */
export function distributeObjects(objects: readonly Box[], axis: Axis): Offset[] {
  if (objects.length < 3) return [];
  const start = axis === 'x' ? 'left' : 'top';
  const end = axis === 'x' ? 'right' : 'bottom';
  const center = axis === 'x' ? centerX : centerY;
  const sorted = objects
    .map((object) => ({ object, box: objectBounds(object) }))
    .sort((a, b) => center(a.box) - center(b.box));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return [];
  const used = sorted.reduce((sum, { box }) => sum + (box[end] - box[start]), 0);
  const gap = (last.box[end] - first.box[start] - used) / (sorted.length - 1);
  let cursor = first.box[start];
  return sorted.map(({ object, box }) => {
    const delta = cursor - box[start];
    cursor += box[end] - box[start] + gap;
    return { id: object.id, dx: axis === 'x' ? delta : 0, dy: axis === 'y' ? delta : 0 };
  });
}
