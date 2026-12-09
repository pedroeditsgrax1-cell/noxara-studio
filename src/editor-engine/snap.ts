// Ajuste inteligente: matemática pura. Recibe cajas y devuelve cuánto corregir y qué líneas
// dibujar. Las líneas son de ayuda: nunca se guardan ni salen en las miniaturas.
import { centerX, centerY, type Bounds } from '../core/document/bounds';
import type { Guide } from '../core/document/model';

export interface SnapLine {
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
}

interface Stop {
  position: number;
  start: number;
  end: number;
}

export interface SnapTargets {
  x: Stop[];
  y: Stop[];
  /** Bordes de las demás piezas: sirven para pegarse a ellas sin dejar espacio. */
  stickX: Stop[];
  stickY: Stop[];
  gridSize: number | null;
}

/** Los bordes se "pegan" desde más lejos que el resto de las referencias. */
export const STICK_FACTOR = 4;

export interface TargetInput {
  page: { width: number; height: number };
  others: readonly Bounds[];
  guides?: readonly Guide[];
  gridSize?: number | null;
}

export function buildTargets({ page, others, guides = [], gridSize = null }: TargetInput): SnapTargets {
  const pageSpanX = { start: 0, end: page.width };
  const pageSpanY = { start: 0, end: page.height };
  const x: Stop[] = [0, page.width / 2, page.width].map((position) => ({ position, ...pageSpanY }));
  const y: Stop[] = [0, page.height / 2, page.height].map((position) => ({ position, ...pageSpanX }));
  const stickX: Stop[] = [];
  const stickY: Stop[] = [];
  for (const box of others) {
    for (const position of [box.left, centerX(box), box.right]) x.push({ position, start: box.top, end: box.bottom });
    for (const position of [box.top, centerY(box), box.bottom]) y.push({ position, start: box.left, end: box.right });
    for (const position of [box.left, box.right]) stickX.push({ position, start: box.top, end: box.bottom });
    for (const position of [box.top, box.bottom]) stickY.push({ position, start: box.left, end: box.right });
  }
  for (const guide of guides) {
    if (guide.axis === 'x') x.push({ position: guide.position, ...pageSpanY });
    else y.push({ position: guide.position, ...pageSpanX });
  }
  return { x, y, stickX, stickY, gridSize };
}

/** Menor corrección que lleva alguno de los puntos a una parada, dentro del umbral. */
function bestOffset(points: readonly number[], stops: readonly Stop[], gridSize: number | null, threshold: number): number | null {
  let best: number | null = null;
  const consider = (delta: number) => {
    if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best))) best = delta;
  };
  for (const point of points) {
    for (const stop of stops) consider(stop.position - point);
    if (gridSize) consider(Math.round(point / gridSize) * gridSize - point);
  }
  return best;
}

/** Líneas que quedan alineadas tras aplicar la corrección. */
function matchedLines(axis: 'x' | 'y', points: readonly number[], stops: readonly Stop[], span: { start: number; end: number }): SnapLine[] {
  const lines = new Map<number, SnapLine>();
  for (const stop of stops) {
    if (!points.some((point) => Math.abs(point - stop.position) < 0.01)) continue;
    const existing = lines.get(stop.position);
    lines.set(stop.position, {
      axis,
      position: stop.position,
      start: Math.min(existing?.start ?? Infinity, stop.start, span.start),
      end: Math.max(existing?.end ?? -Infinity, stop.end, span.end),
    });
  }
  return [...lines.values()];
}

export interface SnapResult {
  dx: number;
  dy: number;
  lines: SnapLine[];
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }, slack: number): boolean {
  return a.start <= b.end + slack && b.start <= a.end + slack;
}

/**
 * Pegado entre piezas: un borde de la caja se pega al borde de otra pieza que tenga a un lado,
 * para que no quede un hueco blanco. Cuenta si están a la par o casi tocándose (también en diagonal), nunca con una fila lejos.
 */
function stickOffset(edges: readonly number[], stops: readonly Stop[], span: { start: number; end: number }, threshold: number): number | null {
  const reach = threshold * STICK_FACTOR;
  const reachable = stops.filter((stop) => overlaps(span, stop, reach));
  return bestOffset(edges, reachable, null, reach);
}

/** Ajuste al mover: se comparan los bordes y el centro de la caja. */
export function snapMove(box: Bounds, targets: SnapTargets, threshold: number): SnapResult {
  const xs = [box.left, centerX(box), box.right];
  const ys = [box.top, centerY(box), box.bottom];
  const stickDx = stickOffset([box.left, box.right], targets.stickX, { start: box.top, end: box.bottom }, threshold);
  const dx = stickDx ?? bestOffset(xs, targets.x, targets.gridSize, threshold) ?? 0;
  const shiftedX = { start: box.left + dx, end: box.right + dx };
  const stickDy = stickOffset([box.top, box.bottom], targets.stickY, shiftedX, threshold);
  const dy = stickDy ?? bestOffset(ys, targets.y, targets.gridSize, threshold) ?? 0;
  const moved = { left: box.left + dx, right: box.right + dx, top: box.top + dy, bottom: box.bottom + dy };
  return {
    dx,
    dy,
    lines: [
      ...matchedLines('x', xs.map((value) => value + dx), targets.x, { start: moved.top, end: moved.bottom }),
      ...matchedLines('y', ys.map((value) => value + dy), targets.y, { start: moved.left, end: moved.right }),
    ],
  };
}

export interface ResizeEdges {
  x: 'left' | 'right' | null;
  y: 'top' | 'bottom' | null;
}

/** Ajuste al redimensionar: solo se comparan los bordes que se están arrastrando. */
export function snapResize(box: Bounds, edges: ResizeEdges, targets: SnapTargets, threshold: number): SnapResult {
  const xs = edges.x ? [box[edges.x]] : [];
  const ys = edges.y ? [box[edges.y]] : [];
  const dx = bestOffset(xs, targets.x, targets.gridSize, threshold) ?? 0;
  const dy = bestOffset(ys, targets.y, targets.gridSize, threshold) ?? 0;
  return {
    dx,
    dy,
    lines: [
      ...matchedLines('x', xs.map((value) => value + dx), targets.x, { start: box.top, end: box.bottom }),
      ...matchedLines('y', ys.map((value) => value + dy), targets.y, { start: box.left, end: box.right }),
    ],
  };
}

export interface ScaleSnap {
  factor: number;
  lines: SnapLine[];
}

/**
 * Ajuste al redimensionar un objeto girado. El asa se aleja de un punto fijo en línea recta,
 * así que basta un factor de escala para llevarla a una parada de cualquiera de los dos ejes.
 */
export function snapScale(
  anchor: { x: number; y: number },
  handle: { x: number; y: number },
  targets: SnapTargets,
  threshold: number,
): ScaleSnap {
  const dx = bestOffset([handle.x], targets.x, targets.gridSize, threshold);
  const dy = bestOffset([handle.y], targets.y, targets.gridSize, threshold);
  const spanX = handle.x - anchor.x;
  const spanY = handle.y - anchor.y;
  const useX = dx !== null && Math.abs(spanX) > 1e-6 && (dy === null || Math.abs(spanY) < 1e-6 || Math.abs(dx) <= Math.abs(dy));
  const useY = !useX && dy !== null && Math.abs(spanY) > 1e-6;
  const factor = useX ? (spanX + (dx as number)) / spanX : useY ? (spanY + (dy as number)) / spanY : 1;
  if (factor <= 0) return { factor: 1, lines: [] };
  const moved = { x: anchor.x + spanX * factor, y: anchor.y + spanY * factor };
  const point = { start: Math.min(moved.y, anchor.y), end: Math.max(moved.y, anchor.y) };
  const across = { start: Math.min(moved.x, anchor.x), end: Math.max(moved.x, anchor.x) };
  return {
    factor,
    lines: [
      ...(useX ? matchedLines('x', [moved.x], targets.x, point) : []),
      ...(useY ? matchedLines('y', [moved.y], targets.y, across) : []),
    ],
  };
}
