// «Expandir imagen»: cuánto lienzo nuevo se añade a cada lado, en píxeles del original, y cómo se
// reparte el trabajo. Puro: lo comparten la pantalla, el Worker y Vitest.
//
// Lo nuevo se reconstruye por teselas cuadradas que solapan la mitad, empezando por las que tocan
// la foto y siguiendo hacia fuera: cada tesela ve como contexto la foto y lo ya reconstruido. Todo
// se hace en un lienzo de trabajo de 2048 px de lado como máximo (los modelos y el relleno clásico
// trabajan a ese detalle); la foto original vuelve a ponerse encima a su tamaño real, píxel a píxel.

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Píxeles que se añaden a cada lado, medidos en el original. */
export interface ExpandMargins {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type ExpandMethod = 'ai' | 'classic';

export interface ExpandSettings {
  margins: ExpandMargins;
  method: ExpandMethod;
}

export const EXPAND_LIMITS = {
  /** Lado máximo del resultado. */
  maxSide: 8192,
  /** Píxeles máximos del resultado (32 MP). */
  maxPixels: 33_554_432,
  /** Original más grande que se acepta. */
  maxSourcePixels: 40_000_000,
  /** Lado mayor del lienzo de trabajo. */
  workSide: 2048,
  /** Lado de cada tesela: el del modelo de relleno (LaMa trabaja a 512 × 512). */
  tile: 512,
} as const;

export const NO_MARGINS: ExpandMargins = { left: 0, top: 0, right: 0, bottom: 0 };

export function expandedSize(source: Size, margins: ExpandMargins): Size {
  return { width: source.width + margins.left + margins.right, height: source.height + margins.top + margins.bottom };
}

/** Márgenes válidos: enteros, sin negativos. */
export function cleanMargins(margins: ExpandMargins): ExpandMargins {
  const clean = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
  return { left: clean(margins.left), top: clean(margins.top), right: clean(margins.right), bottom: clean(margins.bottom) };
}

/**
 * Márgenes para llegar a una proporción (ancho / alto) agrandando lo justo y repartiendo por igual
 * a cada lado. Si la foto ya la tiene, no se añade nada.
 */
export function marginsForAspect(source: Size, aspect: number): ExpandMargins {
  const current = source.width / source.height;
  if (Math.abs(current - aspect) < 1e-6) return { ...NO_MARGINS };
  if (current < aspect) {
    const extra = Math.max(0, Math.round(source.height * aspect) - source.width);
    const left = Math.floor(extra / 2);
    return { left, right: extra - left, top: 0, bottom: 0 };
  }
  const extra = Math.max(0, Math.round(source.width / aspect) - source.height);
  const top = Math.floor(extra / 2);
  return { left: 0, right: 0, top, bottom: extra - top };
}

/** Márgenes para crecer un porcentaje en cada dirección, repartido a partes iguales. */
export function marginsForPercent(source: Size, percent: number): ExpandMargins {
  const extraW = Math.round((source.width * percent) / 100);
  const extraH = Math.round((source.height * percent) / 100);
  const left = Math.floor(extraW / 2);
  const top = Math.floor(extraH / 2);
  return { left, right: extraW - left, top, bottom: extraH - top };
}

export type ExpandIssue = 'none' | 'side' | 'pixels' | 'source';

export function expandIssues(source: Size, margins: ExpandMargins): ExpandIssue[] {
  const issues: ExpandIssue[] = [];
  if (source.width * source.height > EXPAND_LIMITS.maxSourcePixels) issues.push('source');
  const m = cleanMargins(margins);
  if (m.left + m.top + m.right + m.bottom === 0) issues.push('none');
  const size = expandedSize(source, m);
  if (size.width > EXPAND_LIMITS.maxSide || size.height > EXPAND_LIMITS.maxSide) issues.push('side');
  if (size.width * size.height > EXPAND_LIMITS.maxPixels) issues.push('pixels');
  return issues;
}

/** El lienzo de trabajo: escala, tamaño y dónde queda la foto dentro de él. */
export interface ExpandWork {
  scale: number;
  size: Size;
  /** La foto, en píxeles del lienzo de trabajo. */
  inner: Rect;
  /** Márgenes en píxeles de trabajo. */
  margins: ExpandMargins;
}

export function expandWork(source: Size, margins: ExpandMargins, workSide: number = EXPAND_LIMITS.workSide): ExpandWork {
  const m = cleanMargins(margins);
  const full = expandedSize(source, m);
  const scale = Math.min(1, workSide / Math.max(full.width, full.height));
  const at = (value: number) => Math.round(value * scale);
  const inner = { x: at(m.left), y: at(m.top), width: Math.max(1, at(source.width)), height: Math.max(1, at(source.height)) };
  const workMargins = { left: inner.x, top: inner.y, right: at(m.right), bottom: at(m.bottom) };
  return {
    scale,
    size: { width: inner.x + inner.width + workMargins.right, height: inner.y + inner.height + workMargins.bottom },
    inner,
    margins: workMargins,
  };
}

/** Distancia entre dos rectángulos (0 si se tocan o se solapan). */
function gap(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

/** Posiciones de una fila o columna de teselas de lado `side` que se solapan la mitad. */
function positions(length: number, side: number): number[] {
  if (length <= side) return [0];
  const stride = Math.max(1, Math.round(side / 2));
  const out: number[] = [];
  for (let at = 0; at + side < length; at += stride) out.push(at);
  out.push(length - side);
  return out;
}

/**
 * Teselas que hay que procesar, en orden: primero las que tocan la foto y luego hacia fuera. Se
 * omiten las que quedan enteras dentro de la foto. Cuadradas, de lado `tile` (o menos si el
 * lienzo es más pequeño).
 */
export function expandTiles(work: Size, inner: Rect, tile: number = EXPAND_LIMITS.tile): Rect[] {
  const side = Math.max(1, Math.min(tile, work.width, work.height));
  const tiles: { rect: Rect; distance: number }[] = [];
  for (const y of positions(work.height, side)) {
    for (const x of positions(work.width, side)) {
      const rect = { x, y, width: side, height: side };
      const inside = x >= inner.x && y >= inner.y && x + side <= inner.x + inner.width && y + side <= inner.y + inner.height;
      if (inside) continue;
      tiles.push({ rect, distance: gap(rect, inner) });
    }
  }
  tiles.sort((a, b) => a.distance - b.distance || a.rect.y - b.rect.y || a.rect.x - b.rect.x);
  return tiles.map((entry) => entry.rect);
}

/** Ancho de cada franja en píxeles de trabajo: lo que se da por bueno en cada pasada. */
export const EXPAND_BAND = 128;
/** Pasadas como máximo. */
export const MAX_PASSES = 3;

/** Distancia (en píxeles, la mayor de las dos direcciones) de un píxel a la foto. 0 dentro. */
export function ringDistance(x: number, y: number, inner: Rect): number {
  const dx = Math.max(0, inner.x - x, x - (inner.x + inner.width - 1));
  const dy = Math.max(0, inner.y - y, y - (inner.y + inner.height - 1));
  return Math.max(dx, dy);
}

/** Una tesela en su pasada: se reconstruye todo lo que falta en ella, pero solo se da por bueno hasta `reach`. */
export interface ScheduledTile {
  rect: Rect;
  pass: number;
  /** Distancia máxima a la foto de lo que se conserva (Infinity en la última pasada). */
  reach: number;
}

/**
 * Orden del trabajo por franjas: en la pasada k se procesan las teselas que tocan la franja k (lo
 * que está a entre (k − 1)·franja y k·franja de la foto). El modelo reconstruye todo el hueco de la
 * tesela, pero solo se conserva lo cercano; lo de más lejos se vuelve a reconstruir en la pasada
 * siguiente, ya con esa franja como contexto. Así el relleno avanza desde la foto hacia fuera y no
 * tiene que inventar de golpe lo que está lejos de todo lo conocido (con LaMa, rellenar 200 px de
 * una vez dejaba el cielo gris en el borde; con franjas sigue la foto).
 */
export function expandSchedule(work: Size, inner: Rect, tile: number = EXPAND_LIMITS.tile, band: number = EXPAND_BAND): ScheduledTile[] {
  const tiles = expandTiles(work, inner, tile);
  const corners = (r: Rect) => [
    ringDistance(r.x, r.y, inner),
    ringDistance(r.x + r.width - 1, r.y, inner),
    ringDistance(r.x, r.y + r.height - 1, inner),
    ringDistance(r.x + r.width - 1, r.y + r.height - 1, inner),
  ];
  const farthest = Math.max(0, ...tiles.map((r) => Math.max(...corners(r))));
  // Como mucho 3 pasadas: con márgenes muy grandes la franja se ensancha (si no, el tiempo se dispara).
  band = Math.max(band, Math.ceil(farthest / MAX_PASSES));
  const passes = Math.max(1, Math.ceil(farthest / band));
  const schedule: ScheduledTile[] = [];
  for (let pass = 1; pass <= passes; pass += 1) {
    const low = (pass - 1) * band;
    const high = pass * band;
    for (const rect of tiles) {
      const far = Math.max(...corners(rect));
      const near = Math.max(0, Math.max(inner.x - (rect.x + rect.width - 1), rect.x - (inner.x + inner.width - 1)), Math.max(inner.y - (rect.y + rect.height - 1), rect.y - (inner.y + inner.height - 1)));
      if (far > low && near <= high) schedule.push({ rect, pass, reach: pass === passes ? Number.POSITIVE_INFINITY : high });
    }
  }
  return schedule;
}

/** Cuántas teselas costará (para estimar el tiempo antes de empezar). */
export function tileCount(source: Size, margins: ExpandMargins): number {
  const work = expandWork(source, margins);
  return expandSchedule(work.size, work.inner).length;
}

/**
 * Segundos por tesela de 512 × 512 medidos en un Intel Core i5-8500T con gráfica Intel UHD 630
 * (ver CONSTRUCCION.md): el relleno clásico no usa la gráfica; LaMa con WebGPU incluye la parte de
 * la carga del modelo; sin WebGPU, lo medido en la Etapa 5 con un hilo de WebAssembly.
 */
export const SECONDS_PER_TILE: Record<ExpandMethod, { webgpu: number; wasm: number }> = {
  ai: { webgpu: 14, wasm: 35 },
  classic: { webgpu: 4, wasm: 4 },
};
