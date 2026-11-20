// Imán de la línea de tiempo (mejora, bloque 2): al arrastrar, los bordes de un clip se pegan a
// los bordes de los demás clips, al cabezal, al inicio y al final. Puro.

/** El punto más cercano a `value` dentro de `threshold`, o `value` si no hay ninguno. */
export function snapTime(value: number, points: readonly number[], threshold: number): number {
  let best = value;
  let distance = threshold;
  for (const point of points) {
    const gap = Math.abs(point - value);
    if (gap <= distance) {
      best = point;
      distance = gap;
    }
  }
  return best;
}

/**
 * Inicio de un clip de `length` que se arrastra a `start`: se pega por su inicio o por su final,
 * lo que quede más cerca. Devuelve también a qué punto se pegó (para dibujar la guía).
 */
export function snapMove(start: number, length: number, points: readonly number[], threshold: number): { start: number; point: number | null } {
  const byStart = snapTime(start, points, threshold);
  const byEnd = snapTime(start + length, points, threshold);
  const startGap = byStart === start ? Number.POSITIVE_INFINITY : Math.abs(byStart - start);
  const endGap = byEnd === start + length ? Number.POSITIVE_INFINITY : Math.abs(byEnd - (start + length));
  if (startGap === Number.POSITIVE_INFINITY && endGap === Number.POSITIVE_INFINITY) return { start, point: null };
  return startGap <= endGap ? { start: byStart, point: byStart } : { start: byEnd - length, point: byEnd };
}

/** Puntos donde pegarse: bordes de los clips (menos los del que se arrastra), el cabezal y los extremos. */
export function snapPoints(spans: readonly { id: string; start: number; end: number }[], except: string | null, extra: readonly number[]): number[] {
  const points = new Set<number>(extra);
  for (const span of spans) {
    if (span.id === except) continue;
    points.add(span.start);
    points.add(span.end);
  }
  return [...points];
}
