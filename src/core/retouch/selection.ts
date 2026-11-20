// Selección de lo que se quiere eliminar: un mapa en grises (255 = seleccionado) en el
// espacio del archivo original. Sin DOM: se prueba en Vitest y se pinta en el hilo principal.
import type { GrayImage } from '../photo/pipeline';

export type SelectionOp = 'add' | 'subtract';

/** Rectángulo en píxeles de la selección. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Lado mayor de la selección: el mismo que el de las máscaras. */
export const SELECTION_SIDE = 2048;

export function createSelection(width: number, height: number): GrayImage {
  return { width, height, data: new Uint8Array(width * height) };
}

/** Selección vacía con la proporción de la foto. */
export function selectionFor(aspect: number, side = SELECTION_SIDE): GrayImage {
  const width = aspect >= 1 ? side : Math.max(1, Math.round(side * aspect));
  const height = aspect >= 1 ? Math.max(1, Math.round(side / aspect)) : side;
  return createSelection(width, height);
}

function clampRect(selection: GrayImage, x0: number, y0: number, x1: number, y1: number): PixelRect | null {
  const left = Math.max(0, Math.floor(x0));
  const top = Math.max(0, Math.floor(y0));
  const right = Math.min(selection.width, Math.ceil(x1));
  const bottom = Math.min(selection.height, Math.ceil(y1));
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

/** Une dos rectángulos (cualquiera puede faltar). */
export function unionRect(a: PixelRect | null, b: PixelRect | null): PixelRect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

/** Mezcla una cobertura (0 a 1) con lo que ya había: sumar se queda con el máximo; restar quita. */
function combine(data: Uint8Array, index: number, coverage: number, op: SelectionOp): void {
  if (coverage <= 0) return;
  const value = data[index] as number;
  if (op === 'add') {
    const next = Math.round(coverage * 255);
    if (next > value) data[index] = next;
  } else {
    data[index] = Math.round(value * (1 - Math.min(1, coverage)));
  }
}

export interface Dab {
  x: number;
  y: number;
  radius: number;
}

/**
 * Toques redondos del pincel. `hardness` de 0 (borde muy suave) a 100 (borde duro): el
 * centro es pleno hasta `radius * hardness` y luego cae hasta el borde.
 */
export function paintDabs(selection: GrayImage, dabs: readonly Dab[], hardness: number, op: SelectionOp): PixelRect | null {
  const inner = Math.min(0.98, Math.max(0, hardness / 100));
  let dirty: PixelRect | null = null;
  for (const dab of dabs) {
    const radius = Math.max(0.5, dab.radius);
    const area = clampRect(selection, dab.x - radius, dab.y - radius, dab.x + radius + 1, dab.y + radius + 1);
    if (!area) continue;
    dirty = unionRect(dirty, area);
    const solid = radius * inner;
    const fall = Math.max(0.5, radius - solid);
    for (let y = area.y; y < area.y + area.height; y += 1) {
      for (let x = area.x; x < area.x + area.width; x += 1) {
        const distance = Math.hypot(x + 0.5 - dab.x, y + 0.5 - dab.y);
        // Medio píxel de suavizado también en el pincel duro: sin dientes de sierra.
        const coverage = distance <= solid ? 1 : 1 - (distance - solid) / fall;
        combine(selection.data, y * selection.width + x, Math.min(1, Math.max(0, coverage)), op);
      }
    }
  }
  return dirty;
}

/** Toques repartidos a un cuarto de radio entre dos puntos: el trazo sale continuo. */
export function dabsBetween(from: Dab, to: Dab): Dab[] {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const step = Math.max(0.5, Math.min(from.radius, to.radius) / 4);
  const count = Math.max(1, Math.ceil(distance / step));
  return Array.from({ length: count }, (_, index) => {
    const k = (index + 1) / count;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, radius: from.radius + (to.radius - from.radius) * k };
  });
}

/**
 * Suaviza el pulso: cada punto nuevo se acerca al anterior según la precisión (0, sin
 * suavizar; 100, mucho). Devuelve el punto que se pinta.
 */
export function steadyPoint(previous: { x: number; y: number }, next: { x: number; y: number }, precision: number): { x: number; y: number } {
  const keep = Math.min(0.9, Math.max(0, precision / 100) * 0.9);
  return { x: next.x + (previous.x - next.x) * keep, y: next.y + (previous.y - next.y) * keep };
}

const SUB_ROWS = 4;

/**
 * Rellena un polígono (puntos en píxeles) con regla par-impar y bordes suavizados: cuatro
 * líneas por fila y cobertura horizontal exacta en los extremos de cada tramo.
 */
export function fillPolygon(selection: GrayImage, points: readonly { x: number; y: number }[], op: SelectionOp): PixelRect | null {
  if (points.length < 3) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const area = clampRect(selection, minX, minY, maxX, maxY);
  if (!area) return null;
  const coverage = new Float32Array(area.width);
  const crossings: number[] = [];
  for (let y = area.y; y < area.y + area.height; y += 1) {
    coverage.fill(0);
    for (let sub = 0; sub < SUB_ROWS; sub += 1) {
      const sy = y + (sub + 0.5) / SUB_ROWS;
      crossings.length = 0;
      for (let i = 0; i < points.length; i += 1) {
        const a = points[i] as { x: number; y: number };
        const b = points[(i + 1) % points.length] as { x: number; y: number };
        if (a.y <= sy === b.y <= sy) continue;
        crossings.push(a.x + ((sy - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      crossings.sort((p, q) => p - q);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const from = Math.max(area.x, crossings[i] as number);
        const to = Math.min(area.x + area.width, crossings[i + 1] as number);
        if (to <= from) continue;
        const first = Math.floor(from);
        const last = Math.min(area.x + area.width - 1, Math.floor(to));
        for (let x = first; x <= last; x += 1) {
          const inside = Math.min(to, x + 1) - Math.max(from, x);
          if (inside > 0) coverage[x - area.x] = (coverage[x - area.x] as number) + inside / SUB_ROWS;
        }
      }
    }
    const row = y * selection.width;
    for (let x = 0; x < area.width; x += 1) combine(selection.data, row + area.x + x, Math.min(1, coverage[x] as number), op);
  }
  return area;
}

export function fillRect(selection: GrayImage, x0: number, y0: number, x1: number, y1: number, op: SelectionOp): PixelRect | null {
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  return fillPolygon(
    selection,
    [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
    ],
    op,
  );
}

/** Rectángulo que ocupa lo seleccionado (valor mayor que `threshold`), o `null` si está vacía. */
export function selectionBounds(selection: GrayImage, threshold = 0): PixelRect | null {
  const { width, height, data } = selection;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if ((data[row + x] as number) <= threshold) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function isEmptySelection(selection: GrayImage): boolean {
  return selectionBounds(selection) === null;
}

/** Fracción de la foto seleccionada (contando la cobertura parcial). */
export function selectionCoverage(selection: GrayImage): number {
  let sum = 0;
  for (let i = 0; i < selection.data.length; i += 1) sum += selection.data[i] as number;
  return sum / (255 * selection.data.length);
}

const FAR = 1e9;

/** Distancia euclídea al píxel marcado más cercano (transformada exacta de Felzenszwalb). */
function distance1D(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const meet = (q: number, p: number) => ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
  for (let q = 1; q < n; q += 1) {
    let s = meet(q, v[k] as number);
    // z[0] es −∞ y los valores son finitos: el bucle siempre se detiene en k = 0.
    while (s <= (z[k] as number)) {
      k -= 1;
      s = meet(q, v[k] as number);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while ((z[k + 1] as number) < q) k += 1;
    const p = v[k] as number;
    d[q] = (q - p) * (q - p) + (f[p] as number);
  }
}

/** Distancia (en píxeles) de cada píxel al más cercano con `marked` verdadero. */
export function distanceField(width: number, height: number, marked: (index: number) => boolean): Float64Array {
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i += 1) grid[i] = marked(i) ? 0 : FAR;
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) f[y] = grid[y * width + x] as number;
    distance1D(f, height, d, v, z);
    for (let y = 0; y < height; y += 1) grid[y * width + x] = d[y] as number;
  }
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) f[x] = grid[row + x] as number;
    distance1D(f, width, d, v, z);
    for (let x = 0; x < width; x += 1) grid[row + x] = Math.sqrt(d[x] as number);
  }
  return grid;
}

/**
 * Agranda (amount > 0) o encoge (amount < 0) la selección `amount` píxeles. El borde queda
 * suavizado un píxel. Lo que esté a medias cuenta como seleccionado desde la mitad.
 */
export function growSelection(selection: GrayImage, amount: number): void {
  if (amount === 0) return;
  const { width, height, data } = selection;
  const grow = amount > 0;
  const radius = Math.abs(amount);
  // Al agrandar se mide desde lo seleccionado; al encoger, desde lo que no lo está.
  const field = distanceField(width, height, (i) => ((data[i] as number) >= 128) === grow);
  for (let i = 0; i < data.length; i += 1) {
    const distance = field[i] as number;
    // Hasta `radius` píxeles de distancia cuenta entero; el siguiente píxel hace de borde suave.
    const edge = Math.min(1, Math.max(0, radius + 1 - distance));
    if (grow) {
      const value = Math.round(edge * 255);
      if (value > (data[i] as number)) data[i] = value;
    } else {
      data[i] = Math.round((data[i] as number) * (1 - edge));
    }
  }
}

/** Promedio de una ventana de `2r + 1` en una dirección (con el borde repetido). */
function boxPass(input: Float32Array, output: Float32Array, width: number, height: number, radius: number, horizontal: boolean): void {
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const stride = horizontal ? 1 : width;
  const size = radius * 2 + 1;
  for (let line = 0; line < lines; line += 1) {
    const base = horizontal ? line * width : line;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += input[base + Math.min(length - 1, Math.max(0, k)) * stride] as number;
    for (let i = 0; i < length; i += 1) {
      output[base + i * stride] = sum / size;
      const leaving = Math.max(0, i - radius);
      const entering = Math.min(length - 1, i + radius + 1);
      sum += (input[base + entering * stride] as number) - (input[base + leaving * stride] as number);
    }
  }
}

/** Suaviza el borde: tres pasadas de caja se parecen a un desenfoque gaussiano de ese radio. */
export function featherSelection(selection: GrayImage, radius: number): void {
  if (radius <= 0) return;
  const { width, height, data } = selection;
  const box = Math.max(1, Math.round(radius / Math.sqrt(3)));
  const a = Float32Array.from(data);
  const b = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass += 1) {
    boxPass(a, b, width, height, box, true);
    boxPass(b, a, width, height, box, false);
  }
  for (let i = 0; i < data.length; i += 1) data[i] = Math.round(a[i] as number);
}

/** Remuestrea la selección (bilineal) en un punto en píxeles de la selección. */
export function sampleSelection(selection: GrayImage, x: number, y: number): number {
  const fx = Math.min(selection.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(selection.height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(selection.width - 1, x0 + 1);
  const y1 = Math.min(selection.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = selection.data;
  const w = selection.width;
  const top = (d[y0 * w + x0] as number) * (1 - tx) + (d[y0 * w + x1] as number) * tx;
  const bottom = (d[y1 * w + x0] as number) * (1 - tx) + (d[y1 * w + x1] as number) * tx;
  return top * (1 - ty) + bottom * ty;
}
