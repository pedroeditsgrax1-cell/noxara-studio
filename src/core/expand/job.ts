// Una expansión completa, sin DOM: de la foto y los márgenes a la imagen más grande. La usa el
// Worker de expansión con uno de dos motores de relleno: LaMa (IA) o el relleno clásico por
// parches (sin IA). El motor recibe una tesela cuadrada y su hueco (1 = reconstruir) y devuelve
// la tesela rellena; aquí solo se decide qué tesela va cuándo y cómo se junta todo.
import type { RGBAImage } from '../photo/pipeline';
import type { JobHooks } from '../retouch/job';
import { cropResize, RetouchCancelled } from '../retouch/job';
import { cleanMargins, expandedSize, expandSchedule, expandWork, ringDistance, type ExpandMargins, type ExpandWork, type Rect } from './plan';

export interface ExpandEngine {
  /** Lado de la tesela con la que trabaja (el lienzo se reparte en teselas de ese lado). */
  tile: number;
  fill: (crop: RGBAImage, hole: Uint8Array, hooks: JobHooks) => Promise<RGBAImage>;
}

export interface ExpandHooks extends JobHooks {
  onTile?: (done: number, total: number) => void;
}

export interface ExpandOutput {
  image: RGBAImage;
  /** Teselas procesadas. */
  tiles: number;
  work: ExpandWork;
}

function check(hooks: JobHooks): void {
  if (hooks.isCancelled?.()) throw new RetouchCancelled();
}

/**
 * Lienzo de trabajo con la foto reducida en su sitio. Lo nuevo empieza repitiendo el borde más
 * cercano de la foto: así cada tesela es opaca (si la foto lo es) y el motor parte de algo
 * razonable. Lo que vale de verdad es `known`: 1 donde ya hay contenido fiable.
 */
export function workCanvas(original: RGBAImage, work: ExpandWork): { canvas: RGBAImage; known: Uint8Array } {
  const { size, inner } = work;
  const small = inner.width === original.width && inner.height === original.height ? original : cropResize(original, { x: 0, y: 0, width: original.width, height: original.height }, inner);
  const data = new Uint8ClampedArray(size.width * size.height * 4);
  const known = new Uint8Array(size.width * size.height);
  for (let y = 0; y < size.height; y += 1) {
    const sy = Math.min(inner.height - 1, Math.max(0, y - inner.y));
    for (let x = 0; x < size.width; x += 1) {
      const sx = Math.min(inner.width - 1, Math.max(0, x - inner.x));
      const from = (sy * inner.width + sx) * 4;
      const to = (y * size.width + x) * 4;
      data[to] = small.data[from] as number;
      data[to + 1] = small.data[from + 1] as number;
      data[to + 2] = small.data[from + 2] as number;
      data[to + 3] = small.data[from + 3] as number;
      if (x >= inner.x && x < inner.x + inner.width && y >= inner.y && y < inner.y + inner.height) known[y * size.width + x] = 1;
    }
  }
  return { canvas: { width: size.width, height: size.height, data }, known };
}

function cut(image: RGBAImage, rect: Rect): RGBAImage {
  const data = new Uint8ClampedArray(rect.width * rect.height * 4);
  for (let y = 0; y < rect.height; y += 1) {
    const from = ((rect.y + y) * image.width + rect.x) * 4;
    data.set(image.data.subarray(from, from + rect.width * 4), y * rect.width * 4);
  }
  return { width: rect.width, height: rect.height, data };
}

/**
 * Lleva una coordenada del resultado a la del lienzo de trabajo por tramos (margen, foto, margen):
 * así los bordes de la foto caen exactamente en su sitio aunque el lienzo esté reducido.
 */
function mapAxis(value: number, before: number, size: number, workBefore: number, workSize: number, after: number, workAfter: number): number {
  if (value < before) return before > 0 ? (value / before) * workBefore : 0;
  if (value < before + size) return workBefore + ((value - before) / size) * workSize;
  return workBefore + workSize + (after > 0 ? ((value - before - size) / after) * workAfter : 0);
}

/** Bilineal con alfa premultiplicado en un punto del lienzo (en píxeles continuos). */
function sample(image: RGBAImage, x: number, y: number, out: Float64Array): void {
  const fx = Math.min(image.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(image.height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  out.fill(0);
  const d = image.data;
  const w = image.width;
  for (const [p, weight] of [
    [y0 * w + x0, (1 - tx) * (1 - ty)],
    [y0 * w + x1, tx * (1 - ty)],
    [y1 * w + x0, (1 - tx) * ty],
    [y1 * w + x1, tx * ty],
  ] as const) {
    const alpha = (d[p * 4 + 3] as number) * weight;
    out[0] = (out[0] as number) + (d[p * 4] as number) * alpha;
    out[1] = (out[1] as number) + (d[p * 4 + 1] as number) * alpha;
    out[2] = (out[2] as number) + (d[p * 4 + 2] as number) * alpha;
    out[3] = (out[3] as number) + alpha;
  }
}

/**
 * Junta el resultado a tamaño real: la foto original píxel a píxel en su sitio y, alrededor, lo
 * reconstruido en el lienzo de trabajo (ampliado si se trabajó reducido).
 */
export function composeExpanded(original: RGBAImage, margins: ExpandMargins, canvas: RGBAImage, work: ExpandWork): RGBAImage {
  const m = cleanMargins(margins);
  const size = expandedSize(original, m);
  const data = new Uint8ClampedArray(size.width * size.height * 4);
  const exact = work.scale === 1 && canvas.width === size.width && canvas.height === size.height;
  const value = new Float64Array(4);
  for (let y = 0; y < size.height; y += 1) {
    const inRows = y >= m.top && y < m.top + original.height;
    const wy = mapAxis(y + 0.5, m.top, original.height, work.inner.y, work.inner.height, m.bottom, work.margins.bottom);
    for (let x = 0; x < size.width; x += 1) {
      const to = (y * size.width + x) * 4;
      if (inRows && x >= m.left && x < m.left + original.width) {
        const from = ((y - m.top) * original.width + (x - m.left)) * 4;
        data[to] = original.data[from] as number;
        data[to + 1] = original.data[from + 1] as number;
        data[to + 2] = original.data[from + 2] as number;
        data[to + 3] = original.data[from + 3] as number;
        continue;
      }
      if (exact) {
        data.set(canvas.data.subarray(to, to + 4), to);
        continue;
      }
      const wx = mapAxis(x + 0.5, m.left, original.width, work.inner.x, work.inner.width, m.right, work.margins.right);
      sample(canvas, wx, wy, value);
      const alpha = value[3] as number;
      if (alpha <= 0) continue;
      data[to] = (value[0] as number) / alpha;
      data[to + 1] = (value[1] as number) / alpha;
      data[to + 2] = (value[2] as number) / alpha;
      data[to + 3] = alpha;
    }
  }
  return { width: size.width, height: size.height, data };
}

export async function runExpand(original: RGBAImage, margins: ExpandMargins, engine: ExpandEngine, hooks: ExpandHooks = {}, workSide?: number, band?: number): Promise<ExpandOutput> {
  const work = expandWork(original, margins, workSide);
  const { canvas, known } = workCanvas(original, work);
  const schedule = expandSchedule(work.size, work.inner, engine.tile, band);
  hooks.onProgress?.(0.02);
  hooks.onTile?.(0, schedule.length);
  const width = work.size.width;
  let done = 0;
  for (const { rect, reach } of schedule) {
    if (hooks.pause) await hooks.pause();
    check(hooks);
    // El hueco se mira ahora: las teselas anteriores ya rellenaron parte de esta.
    const hole = new Uint8Array(rect.width * rect.height);
    let keep = 0;
    for (let y = 0; y < rect.height; y += 1) {
      for (let x = 0; x < rect.width; x += 1) {
        if (known[(rect.y + y) * width + rect.x + x]) continue;
        hole[y * rect.width + x] = 1;
        if (ringDistance(rect.x + x, rect.y + y, work.inner) <= reach) keep += 1;
      }
    }
    if (keep > 0) {
      const share = 0.94 / schedule.length;
      const start = 0.04 + done * share;
      const filled = await engine.fill(cut(canvas, rect), hole, {
        onProgress: (value) => hooks.onProgress?.(start + value * share),
        isCancelled: hooks.isCancelled,
        pause: hooks.pause,
      });
      check(hooks);
      if (filled.width !== rect.width || filled.height !== rect.height) throw new Error('tesela de otro tamaño');
      // Solo se escribe lo que faltaba y está dentro de la franja de esta pasada: lo conocido (la
      // foto y lo ya reconstruido) no se toca, y lo de más lejos se reconstruye después.
      for (let y = 0; y < rect.height; y += 1) {
        for (let x = 0; x < rect.width; x += 1) {
          if (!hole[y * rect.width + x] || ringDistance(rect.x + x, rect.y + y, work.inner) > reach) continue;
          const to = ((rect.y + y) * width + rect.x + x) * 4;
          const from = (y * rect.width + x) * 4;
          canvas.data[to] = filled.data[from] as number;
          canvas.data[to + 1] = filled.data[from + 1] as number;
          canvas.data[to + 2] = filled.data[from + 2] as number;
          canvas.data[to + 3] = filled.data[from + 3] as number;
          known[(rect.y + y) * width + rect.x + x] = 1;
        }
      }
    }
    done += 1;
    hooks.onTile?.(done, schedule.length);
    hooks.onProgress?.(0.04 + (0.94 * done) / schedule.length);
  }
  const image = composeExpanded(original, margins, canvas, work);
  hooks.onProgress?.(1);
  return { image, tiles: schedule.length, work };
}
