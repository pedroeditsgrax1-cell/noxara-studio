// Patrones y texturas de fondo, generados y originales. Cada uno es una baldosa de trazados:
// el lienzo, el PNG y la miniatura pintan esos mismos trazados, sin imágenes ni servicios.
import { ellipsePath } from './vector';

export interface TileLayer {
  d: string;
  mode: 'fill' | 'stroke';
  strokeWidth?: number;
  opacity: number;
}

export interface Tile {
  size: number;
  layers: TileLayer[];
}

const fill = (d: string, opacity = 1): TileLayer => ({ d, mode: 'fill', opacity });
const stroke = (d: string, strokeWidth: number, opacity = 1): TileLayer => ({ d, mode: 'stroke', strokeWidth, opacity });

export const PATTERN_IDS = [
  'dots',
  'grid',
  'stripes',
  'diagonal',
  'checker',
  'zigzag',
  'waves',
  'triangles',
  'hexagons',
  'plus',
  'scales',
  'diamonds',
  'rings',
  'confetti',
] as const;
export type PatternId = (typeof PATTERN_IDS)[number];

export const TEXTURE_IDS = ['paper', 'linen', 'concrete', 'speckle', 'terrazzo', 'chalk', 'grain', 'weave'] as const;
export type TextureId = (typeof TEXTURE_IDS)[number];

const PATTERNS: Record<PatternId, () => Tile> = {
  dots: () => ({ size: 32, layers: [fill(ellipsePath(16, 16, 5, 5))] }),
  grid: () => ({ size: 40, layers: [stroke('M0 0H40M0 0V40', 3)] }),
  stripes: () => ({ size: 40, layers: [fill('M0 0H20V40H0Z')] }),
  diagonal: () => ({ size: 40, layers: [stroke('M-10 10 10-10M-10 50 50-10M30 50 50 30', 8)] }),
  checker: () => ({ size: 48, layers: [fill('M0 0H24V24H0ZM24 24H48V48H24Z')] }),
  zigzag: () => ({ size: 40, layers: [stroke('M-5 25 10 10 30 30 45 15M-5 65 10 50 30 70 45 55', 5)] }),
  waves: () => ({ size: 60, layers: [stroke('M-15 15C0 0 15 0 30 15S60 30 75 15M-15 45C0 30 15 30 30 45S60 60 75 45', 4)] }),
  triangles: () => ({ size: 48, layers: [fill('M0 48 24 0 48 48Z')] }),
  hexagons: () => ({
    size: 60,
    layers: [stroke('M15 0 30 9V26L15 35 0 26V9ZM45 30 60 39V56L45 65 30 56V39ZM45-30 60-21V-4L45 5 30-4V-21Z', 3)],
  }),
  plus: () => ({ size: 36, layers: [fill('M15 8H21V15H28V21H21V28H15V21H8V15H15Z')] }),
  scales: () => ({
    size: 40,
    layers: [stroke('M0 20a20 20 0 0 0 40 0M-20 40a20 20 0 0 0 40 0M20 40a20 20 0 0 0 40 0M-20 0a20 20 0 0 0 40 0M20 0a20 20 0 0 0 40 0', 3)],
  }),
  diamonds: () => ({ size: 40, layers: [fill('M20 4 36 20 20 36 4 20Z')] }),
  rings: () => ({ size: 56, layers: [stroke(`${ellipsePath(28, 28, 20, 20)}${ellipsePath(28, 28, 8, 8)}`, 3)] }),
  confetti: () => confetti(),
};

/** Generador con semilla: la textura sale idéntica en cada pintado. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mix = Math.imul(state ^ (state >>> 15), 1 | state);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

const fixed = (value: number) => Math.round(value * 10) / 10;

/** Puntos que asoman por un borde reaparecen por el opuesto: así no se notan las uniones. */
function wrapped(x: number, y: number, reach: number, size: number): [number, number][] {
  const xs = x < reach ? [x, x + size] : x > size - reach ? [x, x - size] : [x];
  const ys = y < reach ? [y, y + size] : y > size - reach ? [y, y - size] : [y];
  return xs.flatMap((px) => ys.map((py) => [px, py] as [number, number]));
}

function specks(random: () => number, size: number, count: number, minRadius: number, maxRadius: number): string {
  let d = '';
  for (let index = 0; index < count; index += 1) {
    const radius = minRadius + random() * (maxRadius - minRadius);
    const [x, y] = [random() * size, random() * size];
    for (const [px, py] of wrapped(x, y, radius, size)) {
      const r = fixed(radius);
      d += `M${fixed(px - r)} ${fixed(py)}h${fixed(r * 2)}v${r}h${fixed(-r * 2)}Z`;
    }
  }
  return d;
}

function blobs(random: () => number, size: number, count: number, minRadius: number, maxRadius: number): string {
  let d = '';
  for (let index = 0; index < count; index += 1) {
    const radius = minRadius + random() * (maxRadius - minRadius);
    const [x, y] = [random() * size, random() * size];
    const sides = 5 + Math.floor(random() * 3);
    for (const [px, py] of wrapped(x, y, radius, size)) {
      for (let side = 0; side < sides; side += 1) {
        const angle = (side / sides) * Math.PI * 2;
        const reach = radius * (0.7 + random() * 0.5);
        d += `${side === 0 ? 'M' : 'L'}${fixed(px + Math.cos(angle) * reach)} ${fixed(py + Math.sin(angle) * reach)}`;
      }
      d += 'Z';
    }
  }
  return d;
}

function fibers(random: () => number, size: number, count: number, length: number, angle: number, spread: number): string {
  let d = '';
  for (let index = 0; index < count; index += 1) {
    const [x, y] = [random() * size, random() * size];
    const direction = angle + (random() - 0.5) * spread;
    const reach = length * (0.5 + random());
    for (const [px, py] of wrapped(x, y, reach, size)) {
      d += `M${fixed(px)} ${fixed(py)}l${fixed(Math.cos(direction) * reach)} ${fixed(Math.sin(direction) * reach)}`;
    }
  }
  return d;
}

function confetti(): Tile {
  const random = seededRandom(71);
  return { size: 120, layers: [stroke(fibers(random, 120, 26, 7, 0, Math.PI * 2), 3.5), fill(blobs(random, 120, 12, 3, 5), 0.8)] };
}

const TEXTURES: Record<TextureId, () => Tile> = {
  paper: () => {
    const random = seededRandom(11);
    return {
      size: 200,
      layers: [fill(specks(random, 200, 420, 0.3, 0.8), 0.16), stroke(fibers(random, 200, 90, 9, 0, Math.PI * 2), 0.5, 0.12)],
    };
  },
  linen: () => {
    const random = seededRandom(23);
    return {
      size: 200,
      layers: [
        stroke(fibers(random, 200, 240, 26, 0, 0.05), 0.7, 0.2),
        stroke(fibers(random, 200, 240, 26, Math.PI / 2, 0.05), 0.7, 0.16),
      ],
    };
  },
  concrete: () => {
    const random = seededRandom(37);
    return {
      size: 240,
      layers: [
        fill(blobs(random, 240, 26, 6, 20), 0.06),
        fill(specks(random, 240, 380, 0.4, 1.3), 0.2),
        stroke(fibers(random, 240, 14, 20, 0, Math.PI * 2), 0.6, 0.18),
      ],
    };
  },
  speckle: () => {
    const random = seededRandom(41);
    return { size: 160, layers: [fill(specks(random, 160, 260, 0.5, 1.8), 0.5)] };
  },
  terrazzo: () => {
    const random = seededRandom(53);
    return {
      size: 240,
      layers: [fill(blobs(random, 240, 42, 3, 9), 0.55), fill(blobs(random, 240, 90, 1, 3), 0.3)],
    };
  },
  chalk: () => {
    const random = seededRandom(61);
    return {
      size: 200,
      layers: [stroke(fibers(random, 200, 200, 16, -0.5, 0.5), 0.8, 0.16), fill(specks(random, 200, 180, 0.3, 0.9), 0.25)],
    };
  },
  grain: () => {
    const random = seededRandom(67);
    let d = '';
    for (let row = 0; row < 18; row += 1) {
      const y = row * 10 + random() * 3;
      const [a, b] = [(random() - 0.5) * 8, (random() - 0.5) * 8];
      d += `M0 ${fixed(y)}C60 ${fixed(y + a)} 120 ${fixed(y + b)} 180 ${fixed(y)}`;
    }
    return { size: 180, layers: [stroke(d, 1, 0.3), stroke(fibers(random, 180, 90, 22, 0, 0.1), 0.5, 0.2)] };
  },
  weave: () => ({
    size: 16,
    layers: [fill('M0 0H7V3H0ZM8 8H15V11H8ZM12 0H15V7H12ZM4 8H7V15H4Z', 0.34)],
  }),
};

const cache = new Map<string, Tile>();

function memo(key: string, build: () => Tile): Tile {
  let tile = cache.get(key);
  if (!tile) {
    tile = build();
    cache.set(key, tile);
  }
  return tile;
}

export function isPatternId(value: string): value is PatternId {
  return (PATTERN_IDS as readonly string[]).includes(value);
}

export function isTextureId(value: string): value is TextureId {
  return (TEXTURE_IDS as readonly string[]).includes(value);
}

/** Baldosa de un patrón; un id desconocido cae en el primero, nunca en un fallo al dibujar. */
export function patternTile(id: string): Tile {
  const known = isPatternId(id) ? id : PATTERN_IDS[0];
  return memo(`p:${known}`, PATTERNS[known]);
}

export function textureTile(id: string): Tile {
  const known = isTextureId(id) ? id : TEXTURE_IDS[0];
  return memo(`t:${known}`, TEXTURES[known]);
}
