// Cajas alineadas a los ejes: la matemática común de alinear, distribuir y ajustar.
import type { BaseObject } from './model';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type Box = Pick<BaseObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>;

/** Caja que envuelve al objeto girado, en las coordenadas en que esté expresado. */
export function objectBounds(object: Box): Bounds {
  const radians = (object.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const halfWidth = (object.width * cos + object.height * sin) / 2;
  const halfHeight = (object.width * sin + object.height * cos) / 2;
  const centerX = object.x + object.width / 2;
  const centerY = object.y + object.height / 2;
  return {
    left: centerX - halfWidth,
    top: centerY - halfHeight,
    right: centerX + halfWidth,
    bottom: centerY + halfHeight,
  };
}

export function unionBounds(items: readonly Bounds[]): Bounds | null {
  const [first, ...rest] = items;
  if (!first) return null;
  const union = { ...first };
  for (const item of rest) {
    union.left = Math.min(union.left, item.left);
    union.top = Math.min(union.top, item.top);
    union.right = Math.max(union.right, item.right);
    union.bottom = Math.max(union.bottom, item.bottom);
  }
  return union;
}

export function centerX(bounds: Bounds): number {
  return (bounds.left + bounds.right) / 2;
}

export function centerY(bounds: Bounds): number {
  return (bounds.top + bounds.bottom) / 2;
}

/** Rota un punto alrededor de un centro, en grados en sentido horario (eje y hacia abajo). */
export function rotatePoint(
  point: { x: number; y: number },
  center: { x: number; y: number },
  degrees: number,
): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/** Deja el ángulo en (-180, 180] y sin ruido de coma flotante. */
export function normalizeAngle(degrees: number): number {
  const wrapped = ((degrees % 360) + 360) % 360;
  const angle = wrapped > 180 ? wrapped - 360 : wrapped;
  return Math.round(angle * 1000) / 1000;
}

/** Redondea coordenadas a milésimas de píxel para no acumular ruido al guardar. */
export function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}
