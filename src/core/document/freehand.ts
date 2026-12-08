// Dibujo a mano libre (versión 1.2.2): los puntos del trazo pasan a un dibujo vectorial suave,
// editable como cualquier figura (color, grosor, mover, girar). Puro.

export interface Point {
  x: number;
  y: number;
}

/** Quita puntos demasiado juntos: el trazo pesa menos y se ve igual. */
export function thinPoints(points: readonly Point[], minDistance: number): Point[] {
  if (points.length <= 2) return [...points];
  const result: Point[] = [points[0] as Point];
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index] as Point;
    const last = result[result.length - 1] as Point;
    if (Math.hypot(point.x - last.x, point.y - last.y) >= minDistance) result.push(point);
  }
  result.push(points[points.length - 1] as Point);
  return result;
}

const r = (value: number) => Math.round(value * 100) / 100;

/** Trazo suave: curvas que pasan por el punto medio entre cada par de puntos. */
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  const first = points[0] as Point;
  if (points.length === 1) return `M${r(first.x)} ${r(first.y)}l0.01 0`;
  if (points.length === 2) {
    const second = points[1] as Point;
    return `M${r(first.x)} ${r(first.y)}L${r(second.x)} ${r(second.y)}`;
  }
  let d = `M${r(first.x)} ${r(first.y)}`;
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index] as Point;
    const next = points[index + 1] as Point;
    d += `Q${r(point.x)} ${r(point.y)} ${r((point.x + next.x) / 2)} ${r((point.y + next.y) / 2)}`;
  }
  const last = points[points.length - 1] as Point;
  return `${d}L${r(last.x)} ${r(last.y)}`;
}

export interface Stroke {
  /** Caja en el documento (incluye el grosor del trazo). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** El dibujo, en coordenadas de su propia caja. */
  d: string;
}

/** Convierte un trazo (en coordenadas del documento) a un dibujo con su caja. `null` si no hay trazo. */
export function strokeToVector(points: readonly Point[], strokeWidth: number): Stroke | null {
  if (points.length === 0) return null;
  const pad = strokeWidth / 2 + 1;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  const width = Math.max(...xs) - Math.min(...xs) + 2 * pad;
  const height = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  const local = thinPoints(points, Math.max(1, strokeWidth / 4)).map((point) => ({ x: point.x - left, y: point.y - top }));
  return { x: r(left), y: r(top), width: r(width), height: r(height), d: smoothPath(local) };
}
