// Remuestreo clásico separable (primero filas, luego columnas) sobre alfa premultiplicado, por
// franjas de filas para que la memoria no crezca con el tamaño del resultado. Sin DOM: corre en
// el Worker de imagen, en el de IA y en Vitest.
//
// Convenio de coordenadas: el píxel j del origen ocupa [j, j + 1) y su centro es j + 0,5. El
// píxel i del resultado toma el punto `rect.x + (i + 0,5) · rect.width / ancho`. Fuera de la
// imagen se repite el borde (por eso un rectángulo mayor que la imagen «extiende los bordes»).
// Al reducir, el núcleo se ensancha en la misma proporción (sin dientes de sierra).
import type { RGBAImage } from '../photo/pipeline';
import { KERNELS, type ResampleMethod } from './kernels';

/** Zona del origen que se lleva al resultado, en píxeles (puede salirse de la imagen). */
export interface SourceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResampleHooks {
  onProgress?: (value: number) => void;
  isCancelled?: () => boolean;
  pause?: () => Promise<void>;
}

export class ResampleCancelled extends Error {
  constructor() {
    super('cancelado');
    this.name = 'ResampleCancelled';
  }
}

/** Para cada píxel del resultado, qué píxeles del origen intervienen y con qué peso (suman 1). */
export interface Taps {
  offset: Int32Array;
  count: Int32Array;
  index: Int32Array;
  weight: Float32Array;
}

const clampIndex = (value: number, size: number) => (value < 0 ? 0 : value >= size ? size - 1 : value);

/** Centro, en el origen, del píxel `i` del resultado. Se multiplica antes de dividir: 1,5x da centros exactos. */
function centerOf(i: number, start: number, length: number, size: number): number {
  return start + ((i + 0.5) * length) / size;
}

export function nearestIndices(srcSize: number, dstSize: number, start: number, length: number): Int32Array {
  const out = new Int32Array(dstSize);
  for (let i = 0; i < dstSize; i += 1) out[i] = clampIndex(Math.floor(centerOf(i, start, length, dstSize)), srcSize);
  return out;
}

export function computeTaps(srcSize: number, dstSize: number, start: number, length: number, method: Exclude<ResampleMethod, 'nearest'>): Taps {
  const kernel = KERNELS[method];
  const scale = length / dstSize;
  const widen = Math.max(1, scale);
  const support = kernel.radius * widen;
  const offset = new Int32Array(dstSize);
  const count = new Int32Array(dstSize);
  const index: number[] = [];
  const weight: number[] = [];
  for (let i = 0; i < dstSize; i += 1) {
    const x = centerOf(i, start, length, dstSize) - 0.5;
    const from = Math.ceil(x - support);
    const to = Math.floor(x + support);
    offset[i] = index.length;
    let sum = 0;
    for (let j = from; j <= to; j += 1) {
      const w = kernel.weight((j - x) / widen);
      if (w === 0) continue;
      index.push(clampIndex(j, srcSize));
      weight.push(w);
      sum += w;
    }
    if (sum === 0) {
      // Solo pasa si el punto cae justo entre dos ceros del núcleo: se toma el más cercano.
      index.push(clampIndex(Math.round(x), srcSize));
      weight.push(1);
      sum = 1;
    }
    const n = index.length - offset[i]!;
    count[i] = n;
    for (let k = offset[i]!; k < index.length; k += 1) weight[k] = weight[k]! / sum;
  }
  return { offset, count, index: Int32Array.from(index), weight: Float32Array.from(weight) };
}

/** Filas del resultado por franja: unas 512 000 muestras, al menos 8 filas. */
function stripRows(width: number): number {
  return Math.max(8, Math.floor(512_000 / Math.max(1, width)));
}

async function step(hooks: ResampleHooks, value: number): Promise<void> {
  hooks.onProgress?.(value);
  if (hooks.pause) await hooks.pause();
  if (hooks.isCancelled?.()) throw new ResampleCancelled();
}

async function resampleNearest(src: RGBAImage, rect: SourceRect, width: number, height: number, hooks: ResampleHooks): Promise<RGBAImage> {
  const xs = nearestIndices(src.width, width, rect.x, rect.width);
  const ys = nearestIndices(src.height, height, rect.y, rect.height);
  const data = new Uint8ClampedArray(width * height * 4);
  const rows = stripRows(width);
  for (let y0 = 0; y0 < height; y0 += rows) {
    const y1 = Math.min(height, y0 + rows);
    for (let y = y0; y < y1; y += 1) {
      const from = ys[y]! * src.width * 4;
      let o = y * width * 4;
      for (let x = 0; x < width; x += 1, o += 4) {
        const i = from + xs[x]! * 4;
        data[o] = src.data[i]!;
        data[o + 1] = src.data[i + 1]!;
        data[o + 2] = src.data[i + 2]!;
        data[o + 3] = src.data[i + 3]!;
      }
    }
    await step(hooks, y1 / height);
  }
  return { width, height, data };
}

/** Una fila del origen premultiplicada y filtrada en horizontal al ancho del resultado. */
function filterRow(src: RGBAImage, row: number, taps: Taps, width: number, scratch: Float32Array): Float32Array {
  const base = row * src.width * 4;
  for (let x = 0, i = base; x < src.width; x += 1, i += 4) {
    const a = src.data[i + 3]! / 255;
    scratch[x * 4] = src.data[i]! * a;
    scratch[x * 4 + 1] = src.data[i + 1]! * a;
    scratch[x * 4 + 2] = src.data[i + 2]! * a;
    scratch[x * 4 + 3] = src.data[i + 3]!;
  }
  const out = new Float32Array(width * 4);
  for (let x = 0; x < width; x += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    const end = taps.offset[x]! + taps.count[x]!;
    for (let k = taps.offset[x]!; k < end; k += 1) {
      const w = taps.weight[k]!;
      const j = taps.index[k]! * 4;
      r += scratch[j]! * w;
      g += scratch[j + 1]! * w;
      b += scratch[j + 2]! * w;
      a += scratch[j + 3]! * w;
    }
    out[x * 4] = r;
    out[x * 4 + 1] = g;
    out[x * 4 + 2] = b;
    out[x * 4 + 3] = a;
  }
  return out;
}

async function resampleFiltered(
  src: RGBAImage,
  rect: SourceRect,
  width: number,
  height: number,
  method: Exclude<ResampleMethod, 'nearest'>,
  hooks: ResampleHooks,
): Promise<RGBAImage> {
  const horizontal = computeTaps(src.width, width, rect.x, rect.width, method);
  const vertical = computeTaps(src.height, height, rect.y, rect.height, method);
  const data = new Uint8ClampedArray(width * height * 4);
  const scratch = new Float32Array(src.width * 4);
  // Filas del origen ya filtradas en horizontal: cada una sirve a varias filas del resultado.
  const cache = new Map<number, Float32Array>();
  const rowOf = (row: number) => {
    let known = cache.get(row);
    if (!known) {
      known = filterRow(src, row, horizontal, width, scratch);
      cache.set(row, known);
    }
    return known;
  };
  const rows = stripRows(width);
  for (let y0 = 0; y0 < height; y0 += rows) {
    const y1 = Math.min(height, y0 + rows);
    for (let y = y0; y < y1; y += 1) {
      const from = vertical.offset[y]!;
      const end = from + vertical.count[y]!;
      const lines: Float32Array[] = [];
      for (let k = from; k < end; k += 1) lines.push(rowOf(vertical.index[k]!));
      let o = y * width * 4;
      for (let x = 0; x < width; x += 1, o += 4) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        const c = x * 4;
        for (let k = 0; k < lines.length; k += 1) {
          const w = vertical.weight[from + k]!;
          const line = lines[k]!;
          r += line[c]! * w;
          g += line[c + 1]! * w;
          b += line[c + 2]! * w;
          a += line[c + 3]! * w;
        }
        if (a <= 0.5) {
          data[o] = 0;
          data[o + 1] = 0;
          data[o + 2] = 0;
          data[o + 3] = 0;
          continue;
        }
        // Se deshace la premultiplicación: un borde transparente no oscurece el color.
        const alpha = a > 255 ? 255 : a;
        const k255 = 255 / alpha;
        data[o] = r * k255;
        data[o + 1] = g * k255;
        data[o + 2] = b * k255;
        data[o + 3] = alpha;
      }
    }
    // Las filas que ya no usará ninguna franja posterior se sueltan.
    if (y1 < height) {
      let lowest = Infinity;
      const end = vertical.offset[y1]! + vertical.count[y1]!;
      for (let k = vertical.offset[y1]!; k < end; k += 1) lowest = Math.min(lowest, vertical.index[k]!);
      for (const row of cache.keys()) if (row < lowest) cache.delete(row);
    }
    await step(hooks, y1 / height);
  }
  return { width, height, data };
}

/** Lleva la zona `rect` del origen a una imagen de `width` × `height` con el método elegido. */
export function resample(src: RGBAImage, rect: SourceRect, width: number, height: number, method: ResampleMethod, hooks: ResampleHooks = {}): Promise<RGBAImage> {
  if (width < 1 || height < 1 || !Number.isInteger(width) || !Number.isInteger(height)) throw new Error('tamaño inválido');
  if (!(rect.width > 0) || !(rect.height > 0)) throw new Error('zona inválida');
  return method === 'nearest' ? resampleNearest(src, rect, width, height, hooks) : resampleFiltered(src, rect, width, height, method, hooks);
}
