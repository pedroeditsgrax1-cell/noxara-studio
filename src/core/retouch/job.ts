// Una eliminación completa, sin DOM: de la foto y la selección al parche nuevo. La usan el
// Worker de imagen (relleno clásico) y el Worker de IA (relleno con modelo), con su propio
// motor de relleno. Se trabaja en un recorte alrededor de la zona, no en la foto entera.
import type { GrayImage, RGBAImage } from '../photo/pipeline';
import type { CropRect, RetouchFormat } from '../photo/types';
import { capHoleAlpha } from './alpha-cap';
import { isOpaque, premultiply, toFloat, toRGBA, unpremultiply } from './diffuse';
import { compositePatch, extractLayeredPatch, rectToPixels } from './patch';
import { sampleSelection, unionRect, type PixelRect } from './selection';

export interface Size {
  width: number;
  height: number;
}

/** Cómo rellena cada motor. `fill` recibe el recorte y el hueco (1 = rellenar) y devuelve el recorte relleno. */
export interface FillEngine {
  /** Tamaño de trabajo para un recorte de ese tamaño. */
  workSize: (region: Size) => Size;
  /** Margen de contexto alrededor de la zona, en proporción a su tamaño. */
  context: number;
  /** Forzar un recorte cuadrado (los modelos trabajan mejor sin deformar). */
  square: boolean;
  fill: (image: RGBAImage, hole: Uint8Array, hooks: JobHooks) => Promise<RGBAImage>;
}

export interface JobHooks {
  onProgress?: (value: number) => void;
  isCancelled?: () => boolean;
  pause?: () => Promise<void>;
}

export interface RetouchInput {
  /** Archivo original leído al tamaño de trabajo. */
  original: RGBAImage;
  /** Parche anterior, su sitio y su formato, si ya se eliminó algo antes. */
  previous: { patch: RGBAImage; rect: CropRect; format: RetouchFormat } | null;
  /** Lo que hay que eliminar, en el espacio del original (cualquier resolución). */
  selection: GrayImage;
}

export interface RetouchOutput {
  /** Parche nuevo: une el anterior y lo de ahora. Siempre del formato 2 (apilado). */
  patch: RGBAImage;
  rect: CropRect;
  format: RetouchFormat;
  /** Recorte que se procesó, en píxeles del original leído. */
  region: PixelRect;
  /** Tamaño al que se procesó. */
  work: Size;
}

export class RetouchCancelled extends Error {
  constructor() {
    super('cancelado');
    this.name = 'RetouchCancelled';
  }
}

export class EmptySelection extends Error {
  constructor() {
    super('selección vacía');
    this.name = 'EmptySelection';
  }
}

/** Píxeles de la selección que se consideran parte de la zona (muy poco cuenta como nada). */
const SELECTED = 2;

/** Celdas por lado al buscar zonas separadas: basta para distinguir objetos sueltos. */
const AREA_GRID = 256;

/**
 * Zonas seleccionadas por separado (por ejemplo, un objeto y una marca en otra esquina), en
 * píxeles del original. Cada una se procesa con su propio recorte: así no se mezcla todo en
 * un recorte enorme que habría que reducir. Las que quedarían juntas en un recorte se unen.
 */
export function selectionAreas(selection: GrayImage, size: Size): PixelRect[] {
  const cell = Math.max(1, Math.ceil(Math.max(selection.width, selection.height) / AREA_GRID));
  const gw = Math.ceil(selection.width / cell);
  const gh = Math.ceil(selection.height / cell);
  const grid = new Uint8Array(gw * gh);
  for (let y = 0; y < selection.height; y += 1) {
    const row = y * selection.width;
    for (let x = 0; x < selection.width; x += 1) {
      if ((selection.data[row + x] as number) > SELECTED) grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = 1;
    }
  }
  // Componentes conexas (8 vecinos) de la rejilla.
  const label = new Int32Array(gw * gh).fill(-1);
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const stack: number[] = [];
  for (let start = 0; start < grid.length; start += 1) {
    if (!grid[start] || label[start] !== -1) continue;
    const id = boxes.length;
    const box = { x0: gw, y0: gh, x1: -1, y1: -1 };
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const p = stack.pop() as number;
      const px = p % gw;
      const py = (p - px) / gw;
      box.x0 = Math.min(box.x0, px);
      box.y0 = Math.min(box.y0, py);
      box.x1 = Math.max(box.x1, px);
      box.y1 = Math.max(box.y1, py);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const q = ny * gw + nx;
          if (grid[q] && label[q] === -1) {
            label[q] = id;
            stack.push(q);
          }
        }
      }
    }
    boxes.push(box);
  }
  const sx = size.width / selection.width;
  const sy = size.height / selection.height;
  let areas: PixelRect[] = boxes.map((box) => {
    const x = Math.max(0, Math.floor(box.x0 * cell * sx) - 1);
    const y = Math.max(0, Math.floor(box.y0 * cell * sy) - 1);
    return {
      x,
      y,
      width: Math.min(size.width, Math.ceil((box.x1 + 1) * cell * sx) + 1) - x,
      height: Math.min(size.height, Math.ceil((box.y1 + 1) * cell * sy) + 1) - y,
    };
  });
  // Se unen las zonas muy cercanas (a menos de unos 50 px): juntas se reconstruyen mejor.
  // Las lejanas van por separado; si sus contextos se pisan no pasa nada, porque la segunda
  // parte del resultado de la primera.
  const touches = (a: PixelRect, b: PixelRect) => {
    const ra = workRegion(a, size, 0, false);
    const rb = workRegion(b, size, 0, false);
    return ra.x < rb.x + rb.width && rb.x < ra.x + ra.width && ra.y < rb.y + rb.height && rb.y < ra.y + ra.height;
  };
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < areas.length; i += 1) {
      for (let j = i + 1; j < areas.length; j += 1) {
        if (touches(areas[i] as PixelRect, areas[j] as PixelRect)) {
          const union = unionRect(areas[i] as PixelRect, areas[j] as PixelRect) as PixelRect;
          areas = [...areas.filter((_, index) => index !== i && index !== j), union];
          merged = true;
          break outer;
        }
      }
    }
  }
  return areas.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Recorte de trabajo: la zona más un margen de contexto, dentro de la foto. */
export function workRegion(area: PixelRect, size: Size, context: number, square: boolean): PixelRect {
  const margin = Math.max(24, Math.round(Math.max(area.width, area.height) * context));
  let x0 = area.x - margin;
  let y0 = area.y - margin;
  let x1 = area.x + area.width + margin;
  let y1 = area.y + area.height + margin;
  if (square) {
    const side = Math.max(x1 - x0, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    x0 = Math.round(cx - side / 2);
    x1 = x0 + side;
    y0 = Math.round(cy - side / 2);
    y1 = y0 + side;
    // Si se sale por un lado, se desliza hacia dentro antes de recortar.
    if (x0 < 0) {
      x1 -= x0;
      x0 = 0;
    }
    if (y0 < 0) {
      y1 -= y0;
      y0 = 0;
    }
    if (x1 > size.width) {
      x0 -= x1 - size.width;
      x1 = size.width;
    }
    if (y1 > size.height) {
      y0 -= y1 - size.height;
      y1 = size.height;
    }
  }
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(size.width, x1);
  y1 = Math.min(size.height, y1);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** La zona no tiene ningún píxel con transparencia. */
function regionOpaque(image: RGBAImage, area: PixelRect): boolean {
  for (let y = area.y; y < area.y + area.height; y += 1) {
    const row = (y * image.width + area.x) * 4;
    for (let x = 0; x < area.width; x += 1) if ((image.data[row + x * 4 + 3] as number) !== 255) return false;
  }
  return true;
}

/**
 * Saca un recorte y lo lleva al tamaño de trabajo (media por cajas al reducir, bilineal al
 * ampliar). Con transparencia se promedia con alfa premultiplicado, para que lo transparente
 * (que suele guardarse como negro) no oscurezca los bordes.
 */
export function cropResize(image: RGBAImage, area: PixelRect, out: Size): RGBAImage {
  if (!regionOpaque(image, area)) return cropResizePremultiplied(image, area, out);
  const data = new Uint8ClampedArray(out.width * out.height * 4);
  const sx = area.width / out.width;
  const sy = area.height / out.height;
  const sum = new Float64Array(4);
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const to = (y * out.width + x) * 4;
      if (sx <= 1 && sy <= 1) {
        // Ampliar o igual: bilineal.
        const fx = Math.min(area.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
        const fy = Math.min(area.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(area.width - 1, x0 + 1);
        const y1 = Math.min(area.height - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;
        for (let ch = 0; ch < 4; ch += 1) {
          const at = (px: number, py: number) => image.data[((area.y + py) * image.width + area.x + px) * 4 + ch] as number;
          data[to + ch] = (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
        }
        continue;
      }
      const left = Math.floor(x * sx);
      const top = Math.floor(y * sy);
      const right = Math.max(left + 1, Math.min(area.width, Math.floor((x + 1) * sx)));
      const bottom = Math.max(top + 1, Math.min(area.height, Math.floor((y + 1) * sy)));
      sum.fill(0);
      for (let py = top; py < bottom; py += 1) {
        for (let px = left; px < right; px += 1) {
          const from = ((area.y + py) * image.width + area.x + px) * 4;
          for (let ch = 0; ch < 4; ch += 1) sum[ch] = (sum[ch] as number) + (image.data[from + ch] as number);
        }
      }
      const count = (right - left) * (bottom - top);
      for (let ch = 0; ch < 4; ch += 1) data[to + ch] = (sum[ch] as number) / count;
    }
  }
  return { width: out.width, height: out.height, data };
}

/** `cropResize` con alfa premultiplicado. */
function cropResizePremultiplied(image: RGBAImage, area: PixelRect, out: Size): RGBAImage {
  const data = new Uint8ClampedArray(out.width * out.height * 4);
  const sx = area.width / out.width;
  const sy = area.height / out.height;
  const sum = new Float64Array(4);
  const add = (px: number, py: number, weight: number) => {
    const from = ((area.y + py) * image.width + area.x + px) * 4;
    const alpha = (image.data[from + 3] as number) * weight;
    sum[0] = (sum[0] as number) + (image.data[from] as number) * alpha;
    sum[1] = (sum[1] as number) + (image.data[from + 1] as number) * alpha;
    sum[2] = (sum[2] as number) + (image.data[from + 2] as number) * alpha;
    sum[3] = (sum[3] as number) + alpha;
  };
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const to = (y * out.width + x) * 4;
      sum.fill(0);
      let total = 0;
      if (sx <= 1 && sy <= 1) {
        const fx = Math.min(area.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
        const fy = Math.min(area.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(area.width - 1, x0 + 1);
        const y1 = Math.min(area.height - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;
        add(x0, y0, (1 - tx) * (1 - ty));
        add(x1, y0, tx * (1 - ty));
        add(x0, y1, (1 - tx) * ty);
        add(x1, y1, tx * ty);
        total = 1;
      } else {
        const left = Math.floor(x * sx);
        const top = Math.floor(y * sy);
        const right = Math.max(left + 1, Math.min(area.width, Math.floor((x + 1) * sx)));
        const bottom = Math.max(top + 1, Math.min(area.height, Math.floor((y + 1) * sy)));
        for (let py = top; py < bottom; py += 1) for (let px = left; px < right; px += 1) add(px, py, 1);
        total = (right - left) * (bottom - top);
      }
      const alpha = sum[3] as number;
      if (alpha <= 0) continue;
      data[to] = (sum[0] as number) / alpha;
      data[to + 1] = (sum[1] as number) / alpha;
      data[to + 2] = (sum[2] as number) / alpha;
      data[to + 3] = alpha / total;
    }
  }
  return { width: out.width, height: out.height, data };
}

/** Hueco del recorte de trabajo: lo seleccionado más un par de píxeles, para no dejar el halo del objeto. */
export function workHole(selection: GrayImage, region: PixelRect, size: Size, work: Size, grow = 2): Uint8Array {
  const hole = new Uint8Array(work.width * work.height);
  const kx = region.width / work.width;
  const ky = region.height / work.height;
  const toSelX = selection.width / size.width;
  const toSelY = selection.height / size.height;
  for (let y = 0; y < work.height; y += 1) {
    for (let x = 0; x < work.width; x += 1) {
      // Se mira el centro y las esquinas de la caja: un trazo fino no se escapa al reducir.
      let value = 0;
      for (const [ox, oy] of [
        [0.5, 0.5],
        [0.1, 0.1],
        [0.9, 0.1],
        [0.1, 0.9],
        [0.9, 0.9],
      ] as const) {
        const px = (region.x + (x + ox) * kx) * toSelX;
        const py = (region.y + (y + oy) * ky) * toSelY;
        value = Math.max(value, sampleSelection(selection, px, py));
      }
      if (value > SELECTED) hole[y * work.width + x] = 1;
    }
  }
  if (grow <= 0) return hole;
  // Agranda el hueco `grow` píxeles (cuadrado): barato y suficiente para el halo.
  const grown = new Uint8Array(hole);
  for (let y = 0; y < work.height; y += 1) {
    for (let x = 0; x < work.width; x += 1) {
      if (!hole[y * work.width + x]) continue;
      for (let dy = -grow; dy <= grow; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= work.height) continue;
        for (let dx = -grow; dx <= grow; dx += 1) {
          const nx = x + dx;
          if (nx >= 0 && nx < work.width) grown[ny * work.width + nx] = 1;
        }
      }
    }
  }
  return grown;
}

/** Bilineal de un recorte relleno en un punto del espacio de trabajo. */
function sampleRGBA(image: RGBAImage, x: number, y: number, ch: number): number {
  const fx = Math.min(image.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(image.height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = image.data;
  const w = image.width;
  return (
    ((d[(y0 * w + x0) * 4 + ch] as number) * (1 - tx) + (d[(y0 * w + x1) * 4 + ch] as number) * tx) * (1 - ty) +
    ((d[(y1 * w + x0) * 4 + ch] as number) * (1 - tx) + (d[(y1 * w + x1) * 4 + ch] as number) * tx) * ty
  );
}

/**
 * Funde el relleno con la foto: donde la selección es plena manda el relleno; en su borde
 * suave se mezclan. Fuera de la selección la foto no cambia.
 */
function blendInto(base: RGBAImage, filled: RGBAImage, selection: GrayImage, region: PixelRect): RGBAImage {
  const out = new Uint8ClampedArray(base.data);
  const kx = filled.width / region.width;
  const ky = filled.height / region.height;
  const toSelX = selection.width / base.width;
  const toSelY = selection.height / base.height;
  // Foto opaca: la mezcla de siempre (mismo resultado exacto que antes de la transparencia).
  const opaque = regionOpaque(base, region) && isOpaque(filled.data);
  const sample = new Float64Array(4);
  for (let y = region.y; y < region.y + region.height; y += 1) {
    for (let x = region.x; x < region.x + region.width; x += 1) {
      const alpha = sampleSelection(selection, (x + 0.5) * toSelX, (y + 0.5) * toSelY) / 255;
      if (alpha <= SELECTED / 255) continue;
      const i = (y * base.width + x) * 4;
      const wx = (x - region.x + 0.5) * kx;
      const wy = (y - region.y + 0.5) * ky;
      if (opaque) {
        for (let ch = 0; ch < 4; ch += 1) {
          out[i + ch] = (base.data[i + ch] as number) * (1 - alpha) + sampleRGBA(filled, wx, wy, ch) * alpha;
        }
        continue;
      }
      // Con transparencia, mezcla con alfa premultiplicado.
      samplePremultiplied(filled, wx, wy, sample);
      const baseAlpha = base.data[i + 3] as number;
      const mixed = baseAlpha * (1 - alpha) + (sample[3] as number) * alpha;
      if (mixed < 0.5) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = 0;
        continue;
      }
      for (let ch = 0; ch < 3; ch += 1) {
        out[i + ch] = ((base.data[i + ch] as number) * baseAlpha * (1 - alpha) + (sample[ch] as number) * alpha) / mixed;
      }
      out[i + 3] = mixed;
    }
  }
  return { width: base.width, height: base.height, data: out };
}

/** Bilineal con alfa premultiplicado: `out` = [r·a, g·a, b·a, a]. */
function samplePremultiplied(image: RGBAImage, x: number, y: number, out: Float64Array): void {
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

function check(hooks: JobHooks): void {
  if (hooks.isCancelled?.()) throw new RetouchCancelled();
}

export async function runRetouch(input: RetouchInput, engine: FillEngine, hooks: JobHooks = {}): Promise<RetouchOutput> {
  const { original, previous, selection } = input;
  const size = { width: original.width, height: original.height };
  const areas = selectionAreas(selection, size);
  if (areas.length === 0) throw new EmptySelection();
  hooks.onProgress?.(0.02);

  // Lo que ya se eliminó antes sigue eliminado: se trabaja sobre la foto con su parche.
  let base = previous ? compositePatch(original, previous.patch, previous.rect, previous.format) : original;
  let covered: PixelRect | null = previous ? rectToPixels(previous.rect, size.width, size.height) : null;
  let lastRegion: PixelRect | null = null;
  let lastWork: Size = { width: 0, height: 0 };
  const share = 0.93 / areas.length;
  for (const [index, area] of areas.entries()) {
    const start = 0.04 + index * share;
    const region = workRegion(area, size, engine.context, engine.square);
    const work = engine.workSize(region);
    const crop = cropResize(base, region, work);
    const hole = workHole(selection, region, size, work);
    if (hooks.pause) await hooks.pause();
    check(hooks);
    const filled = await engine.fill(crop, hole, {
      onProgress: (value) => hooks.onProgress?.(start + value * share),
      isCancelled: hooks.isCancelled,
      pause: hooks.pause,
    });
    check(hooks);
    // Cada zona parte de lo que dejó la anterior.
    base = blendInto(base, filled, selection, region);
    covered = unionRect(covered, region);
    lastRegion = region;
    lastWork = work;
  }

  // El parche nuevo cubre lo de ahora y lo de antes: uno solo, que se pone sobre el original.
  const { patch, rect } = extractLayeredPatch(original, base, covered as PixelRect);
  hooks.onProgress?.(1);
  return { patch, rect, format: 2, region: lastRegion as PixelRect, work: lastWork };
}

// ——— Hacer transparente ———

/**
 * «Hacer transparente»: lo seleccionado deja de existir. Cada píxel conserva su color y su alfa
 * se multiplica por lo que falta de selección (1 − selección), así que el borde suave de la
 * selección queda como un borde suave de transparencia. No inventa nada: funciona igual en una
 * foto opaca que en un PNG con transparencia. Se trabaja a la resolución de lectura, sin recortes.
 */
export async function runErase(input: RetouchInput, hooks: JobHooks = {}): Promise<RetouchOutput> {
  const { original, previous, selection } = input;
  const size = { width: original.width, height: original.height };
  const areas = selectionAreas(selection, size);
  if (areas.length === 0) throw new EmptySelection();
  hooks.onProgress?.(0.02);
  const base = previous ? compositePatch(original, previous.patch, previous.rect, previous.format) : original;
  const out = new Uint8ClampedArray(base.data);
  let covered: PixelRect | null = previous ? rectToPixels(previous.rect, size.width, size.height) : null;
  const toSelX = selection.width / size.width;
  const toSelY = selection.height / size.height;
  const rows = areas.reduce((sum, area) => sum + area.height, 0);
  let done = 0;
  for (const area of areas) {
    for (let y = area.y; y < area.y + area.height; y += 1) {
      for (let x = area.x; x < area.x + area.width; x += 1) {
        const amount = sampleSelection(selection, (x + 0.5) * toSelX, (y + 0.5) * toSelY) / 255;
        if (amount <= SELECTED / 255) continue;
        const i = (y * size.width + x) * 4;
        const alpha = Math.round((out[i + 3] as number) * (1 - amount));
        out[i + 3] = alpha;
        if (alpha === 0) {
          out[i] = 0;
          out[i + 1] = 0;
          out[i + 2] = 0;
        }
      }
      done += 1;
      if (done % 64 === 0) {
        hooks.onProgress?.(0.04 + (0.9 * done) / rows);
        if (hooks.pause) await hooks.pause();
        check(hooks);
      }
    }
    covered = unionRect(covered, area);
  }
  const result = { width: size.width, height: size.height, data: out };
  const { patch, rect } = extractLayeredPatch(original, result, covered as PixelRect);
  hooks.onProgress?.(1);
  const last = areas[areas.length - 1] as PixelRect;
  return { patch, rect, format: 2, region: last, work: { width: last.width, height: last.height } };
}

// ——— Motor clásico ———

/** Lado mayor del recorte con el que trabaja el relleno clásico. */
export const CLASSIC_WORK_SIDE = 1024;

export function classicWorkSize(region: Size): Size {
  const scale = Math.min(1, CLASSIC_WORK_SIDE / Math.max(region.width, region.height));
  return { width: Math.max(1, Math.round(region.width * scale)), height: Math.max(1, Math.round(region.height * scale)) };
}

/**
 * Relleno clásico por parches, por pasos: cede el turno para el avance y la cancelación. Si el
 * recorte tiene transparencia se rellena con alfa premultiplicado (el alfa también se
 * reconstruye: alrededor de algo transparente, el hueco queda transparente). Una foto opaca
 * pasa tal cual, con el mismo resultado de siempre.
 */
export async function classicFill(
  image: RGBAImage,
  hole: Uint8Array,
  hooks: JobHooks,
  run: (image: ReturnType<typeof toFloat>, hole: Uint8Array, alpha: boolean) => Generator<number, void, void>,
): Promise<RGBAImage> {
  const working = toFloat(image);
  const alpha = !isOpaque(image.data);
  if (alpha) premultiply(working);
  for (const progress of run(working, hole, alpha)) {
    hooks.onProgress?.(progress);
    if (hooks.pause) await hooks.pause();
    check(hooks);
  }
  if (alpha) unpremultiply(working);
  const result = toRGBA(working);
  // Con transparencia, el hueco no puede quedar más opaco que su borde (mejora, bloque 1).
  if (alpha) capHoleAlpha(result.data, hole, result.width, result.height);
  return result;
}
