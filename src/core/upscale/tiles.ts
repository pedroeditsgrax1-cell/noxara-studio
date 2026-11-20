// Superresolución por teselas solapadas. El modelo ve trozos pequeños (así cabe en la memoria de
// cualquier equipo y las fotos grandes también funcionan); cada trozo se funde con sus vecinos con
// pesos que bajan en rampa dentro del solape, y se normaliza por la suma: no quedan costuras.
// Sin DOM ni ONNX: el modelo llega como una función (`infer`), y en Vitest se prueba con una falsa.
import type { RGBAImage } from '../photo/pipeline';

/** Imagen en planos RGB (3 × alto × ancho), valores de 0 a 1: lo que comen los modelos ONNX. */
export interface PlanarImage {
  width: number;
  height: number;
  data: Float32Array;
}

export interface TileEngine {
  /** Lado de cada tesela de entrada. */
  tile: number;
  /** Píxeles de entrada que comparte con su vecina. */
  overlap: number;
  /** El modelo pide lados múltiplos de esto (las teselas pequeñas se completan repitiendo el borde). */
  multiple: number;
  infer: (input: PlanarImage) => Promise<PlanarImage>;
}

export interface TileHooks {
  onTile?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
  pause?: () => Promise<void>;
}

export class TilesCancelled extends Error {
  constructor() {
    super('cancelado');
    this.name = 'TilesCancelled';
  }
}

/** La salida del modelo no es la entrada ampliada un número entero de veces. */
export class TileModelError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = 'TileModelError';
  }
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Inicios de las teselas en un eje: repartidos por igual, con al menos `overlap` de solape y la
 * última pegada al final. Si el lado cabe en una tesela, una sola.
 */
export function tileStarts(size: number, tile: number, overlap: number): number[] {
  if (size <= tile) return [0];
  const step = tile - overlap;
  const count = Math.ceil((size - overlap) / step);
  const starts: number[] = [];
  for (let i = 0; i < count; i += 1) starts.push(Math.round((i * (size - tile)) / (count - 1)));
  return [...new Set(starts)];
}

export function tileCount(width: number, height: number, tile: number, overlap: number): number {
  return tileStarts(width, tile, overlap).length * tileStarts(height, tile, overlap).length;
}

/** Píxeles que el modelo procesa de verdad (con solapes y relleno): da el tiempo estimado. */
export function processedPixels(width: number, height: number, tile: number, overlap: number, multiple: number): number {
  const side = (size: number) => {
    const len = Math.min(tile, size);
    return Math.ceil(len / multiple) * multiple;
  };
  return tileCount(width, height, tile, overlap) * side(width) * side(height);
}

/** Peso de cada columna (o fila) de la salida de una tesela: rampa en los lados que se solapan. */
function ramp(length: number, scale: number, before: number, after: number): Float32Array {
  const out = new Float32Array(length * scale);
  for (let u = 0; u < out.length; u += 1) {
    let w = 1;
    if (before > 0) w = Math.min(w, (u + 0.5) / (before * scale));
    if (after > 0) w = Math.min(w, (out.length - u - 0.5) / (after * scale));
    out[u] = w;
  }
  return out;
}

/** Recorta la tesela del original, la pasa a planos y completa hasta el múltiplo repitiendo el borde. */
function cutTile(src: RGBAImage, x0: number, y0: number, w: number, h: number, multiple: number): PlanarImage {
  const pw = Math.ceil(w / multiple) * multiple;
  const ph = Math.ceil(h / multiple) * multiple;
  const plane = pw * ph;
  const data = new Float32Array(plane * 3);
  for (let y = 0; y < ph; y += 1) {
    const sy = y0 + Math.min(y, h - 1);
    for (let x = 0; x < pw; x += 1) {
      const sx = x0 + Math.min(x, w - 1);
      const i = (sy * src.width + sx) * 4;
      const p = y * pw + x;
      data[p] = src.data[i]! / 255;
      data[plane + p] = src.data[i + 1]! / 255;
      data[plane * 2 + p] = src.data[i + 2]! / 255;
    }
  }
  return { width: pw, height: ph, data };
}

/**
 * Amplía `region` del original con el modelo, tesela a tesela. Devuelve RGB opaco a la escala del
 * modelo (la transparencia la pone quien llama). La memoria extra es solo la banda de filas abierta.
 */
export async function upscaleTiled(src: RGBAImage, region: Region, engine: TileEngine, hooks: TileHooks = {}): Promise<{ image: RGBAImage; scale: number }> {
  const xs = tileStarts(region.width, engine.tile, engine.overlap);
  const ys = tileStarts(region.height, engine.tile, engine.overlap);
  const tw = Math.min(engine.tile, region.width);
  const th = Math.min(engine.tile, region.height);
  const total = xs.length * ys.length;
  let scale = 0;
  let out: RGBAImage | null = null;
  // Filas de salida aún abiertas: R, G, B y suma de pesos por píxel.
  const open = new Map<number, Float32Array>();
  let done = 0;

  const flush = (below: number) => {
    if (!out) return;
    for (const [row, acc] of open) {
      if (row >= below) continue;
      const base = row * out.width * 4;
      for (let x = 0; x < out.width; x += 1) {
        const weight = acc[x * 4 + 3]!;
        const o = base + x * 4;
        out.data[o] = (acc[x * 4]! / weight) * 255;
        out.data[o + 1] = (acc[x * 4 + 1]! / weight) * 255;
        out.data[o + 2] = (acc[x * 4 + 2]! / weight) * 255;
        out.data[o + 3] = 255;
      }
      open.delete(row);
    }
  };

  for (let r = 0; r < ys.length; r += 1) {
    const ty = ys[r]!;
    for (let c = 0; c < xs.length; c += 1) {
      const tx = xs[c]!;
      if (hooks.isCancelled?.()) throw new TilesCancelled();
      const input = cutTile(src, region.x + tx, region.y + ty, tw, th, engine.multiple);
      const result = await engine.infer(input);
      const k = result.width / input.width;
      if (!Number.isInteger(k) || k < 1 || k > 8 || result.height !== input.height * k || result.data.length < result.width * result.height * 3) {
        throw new TileModelError(`${input.width}x${input.height} -> ${result.width}x${result.height}`);
      }
      if (scale === 0) {
        scale = k;
        out = { width: region.width * k, height: region.height * k, data: new Uint8ClampedArray(region.width * k * region.height * k * 4) };
      } else if (k !== scale) {
        throw new TileModelError('escala variable');
      }
      const target = out as RGBAImage;
      const before = c > 0 ? xs[c - 1]! + tw - tx : 0;
      const after = c < xs.length - 1 ? tx + tw - xs[c + 1]! : 0;
      const top = r > 0 ? ys[r - 1]! + th - ty : 0;
      const bottom = r < ys.length - 1 ? ty + th - ys[r + 1]! : 0;
      const wx = ramp(tw, k, before, after);
      const wy = ramp(th, k, top, bottom);
      const plane = result.width * result.height;
      for (let v = 0; v < th * k; v += 1) {
        const row = ty * k + v;
        let acc = open.get(row);
        if (!acc) {
          acc = new Float32Array(target.width * 4);
          open.set(row, acc);
        }
        const rowWeight = wy[v]!;
        for (let u = 0; u < tw * k; u += 1) {
          const w = rowWeight * wx[u]!;
          const p = v * result.width + u;
          const a = (tx * k + u) * 4;
          // Se recorta a [0, 1]: los modelos se pasan un poco por encima y por debajo.
          const red = result.data[p]!;
          const green = result.data[plane + p]!;
          const blue = result.data[plane * 2 + p]!;
          acc[a] = acc[a]! + w * (red < 0 ? 0 : red > 1 ? 1 : red);
          acc[a + 1] = acc[a + 1]! + w * (green < 0 ? 0 : green > 1 ? 1 : green);
          acc[a + 2] = acc[a + 2]! + w * (blue < 0 ? 0 : blue > 1 ? 1 : blue);
          acc[a + 3] = acc[a + 3]! + w;
        }
      }
      done += 1;
      hooks.onTile?.(done, total);
      if (hooks.pause) await hooks.pause();
    }
    // Las filas por encima de la siguiente fila de teselas ya no cambian.
    flush(r < ys.length - 1 ? ys[r + 1]! * scale : Infinity);
  }
  return { image: out as RGBAImage, scale };
}
