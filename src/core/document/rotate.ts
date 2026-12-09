// Giro recto (versión 1.2.3, pedido de la persona): al girar con el mouse o el dedo el objeto se
// «pega» en 0°, 90°, 180° y 270° como un nivel, para que no quede chueco. Matemática pura.
import { normalizeAngle } from './bounds';

/** Qué tan cerca (en grados) de un ángulo recto hay que estar para que se pegue. */
export const STRAIGHT_PULL = 6;

/** El ángulo recto (múltiplo de 90°) más cercano, de -90 a 180 (como guarda el modelo). */
export function nearestStraight(angle: number): number {
  return normalizeAngle(Math.round(angle / 90) * 90);
}

/** Si el ángulo está cerca de uno recto, ese; si no, el mismo. */
export function pullStraight(angle: number, pull = STRAIGHT_PULL): number {
  const straight = Math.round(angle / 90) * 90;
  return Math.abs(angle - straight) <= pull ? normalizeAngle(straight) : angle;
}

/**
 * El ángulo girado `delta` grados (90, -90 o 180) sobre su centro, y que caiga derecho: si estaba
 * un poco chueco (12°), girar 90° lo deja en 90°, no en 102°.
 */
export function turnBy(angle: number, delta: number): number {
  return nearestStraight(angle + delta);
}

/** ¿Está derecho (en un múltiplo de 90°)? */
export function isStraight(angle: number): boolean {
  return Math.abs(angle - Math.round(angle / 90) * 90) < 0.01;
}
