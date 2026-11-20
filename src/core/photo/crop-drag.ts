// Mover y redimensionar el recorte con el ratón o el teclado. Todo en fracciones de la imagen.
import { clampCrop } from './geometry';
import { MIN_CROP, type CropRect } from './types';

export type CropHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'se' | 'sw';

export const CROP_HANDLES: readonly Exclude<CropHandle, 'move'>[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Recorte tras arrastrar un asa `dx`, `dy` (en fracciones). `ratio` es ancho entre alto en
 * fracciones si la proporción está fija; entonces el lado contrario se ajusta solo.
 */
export function dragCrop(start: CropRect, handle: CropHandle, dx: number, dy: number, ratio: number | null): CropRect {
  if (handle === 'move') {
    return clampCrop({ ...start, x: clamp(start.x + dx, 0, 1 - start.width), y: clamp(start.y + dy, 0, 1 - start.height) });
  }
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_CROP);
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_CROP, 1);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_CROP);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_CROP, 1);
  if (ratio === null) return clampCrop({ x: left, y: top, width: right - left, height: bottom - top });

  const horizontal = handle.includes('e') || handle.includes('w');
  const vertical = handle.includes('n') || handle.includes('s');
  let width = right - left;
  let height = bottom - top;
  if (horizontal && !vertical) height = width / ratio;
  else if (vertical && !horizontal) width = height * ratio;
  else if (width / height > ratio) height = width / ratio;
  else width = height * ratio;

  // Ancla: la esquina o el borde contrario al asa; en un borde, el centro del otro eje.
  const anchorX = handle.includes('w') ? start.x + start.width : handle.includes('e') ? start.x : start.x + start.width / 2;
  const anchorY = handle.includes('n') ? start.y + start.height : handle.includes('s') ? start.y : start.y + start.height / 2;
  const fx = handle.includes('w') ? 1 : handle.includes('e') ? 0 : 0.5;
  const fy = handle.includes('n') ? 1 : handle.includes('s') ? 0 : 0.5;
  // Lo más grande que cabe desde el ancla en cada dirección.
  const maxWidth = Math.min(fx === 1 ? anchorX : fx === 0 ? 1 - anchorX : 2 * Math.min(anchorX, 1 - anchorX), 1);
  const maxHeight = Math.min(fy === 1 ? anchorY : fy === 0 ? 1 - anchorY : 2 * Math.min(anchorY, 1 - anchorY), 1);
  const shrink = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.max(MIN_CROP, width * shrink);
  height = Math.max(MIN_CROP, height * shrink);
  return clampCrop({ x: anchorX - width * fx, y: anchorY - height * fy, width, height });
}

/** Lo que mueve cada flecha del teclado sobre un asa. */
export function keyDelta(handle: CropHandle, key: string, step: number): { dx: number; dy: number } | null {
  const horizontal = handle === 'move' || handle.includes('e') || handle.includes('w');
  const vertical = handle === 'move' || handle.includes('n') || handle.includes('s');
  if (key === 'ArrowLeft' && horizontal) return { dx: -step, dy: 0 };
  if (key === 'ArrowRight' && horizontal) return { dx: step, dy: 0 };
  if (key === 'ArrowUp' && vertical) return { dx: 0, dy: -step };
  if (key === 'ArrowDown' && vertical) return { dx: 0, dy: step };
  return null;
}
