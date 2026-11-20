// Relleno clásico por parches, sin IA: síntesis de textura en varias escalas guiada por
// PatchMatch (búsqueda aleatoria de parches parecidos con propagación entre vecinos).
//
// Idea, de las publicaciones públicas de Wexler, Shechtman e Irani (2007, «Space-time
// completion of video») y de Barnes y otros (2009, «PatchMatch»): el hueco se rellena de forma
// que cada parche de 7 × 7 que lo toca se parezca lo más posible a algún parche entero de la
// zona conocida. Se alterna (1) buscar para cada parche su mejor pareja y (2) recalcular cada
// píxel del hueco como la media ponderada de lo que proponen todos los parches que lo cubren.
// Se empieza en una versión reducida (donde el hueco es pequeño) y se sube de escala.
import { diffuseFill, type FloatImage } from './diffuse';
import { distanceField } from './selection';

export interface PatchMatchOptions {
  /** Radio del parche: 3 da parches de 7 × 7. */
  patchRadius?: number;
  /** Semilla de los números aleatorios: el mismo hueco da siempre el mismo relleno. */
  seed?: number;
  /** Solo para depurar: recibe cada escala tras arrancarla y tras resolverla. */
  trace?: (stage: string, image: FloatImage) => void;
  /**
   * La imagen tiene transparencia (y viene con alfa premultiplicado): el alfa cuenta al
   * comparar parches. En una foto opaca no se usa y el resultado es idéntico al de siempre.
   */
  alpha?: boolean;
  /**
   * Preferencia por los parches cercanos (mejora, bloque 1): coste extra por píxel y canal de
   * `locality · (distancia / lado de la escala)²`. Con 1000, un parche a un tercio del recorte
   * tiene que parecerse unos 10 niveles más que uno de al lado para ganar. Evita copiar trozos
   * lejanos (otra marca aún sin quitar, un objeto) dentro del hueco cuando uno cercano encaja
   * casi igual. 0 lo apaga.
   */
  locality?: number;
}

/** Valor por omisión de `locality`. */
export const DEFAULT_LOCALITY = 1000;

interface Level {
  width: number;
  height: number;
  image: Float32Array;
  hole: Uint8Array;
}

/** Mínimo de parches de origen para que una escala sirva. */
const MIN_SOURCES = 24;
const MAX_LEVELS = 9;

/** Números aleatorios reproducibles (xorshift de 32 bits). */
function random(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x100000000;
  };
}

/** Mitad de tamaño: media de lo conocido; un píxel es hueco si toca alguno de sus cuatro hijos. */
function downsample(level: Level): Level {
  const { width, height, image, hole } = level;
  const w = Math.max(1, Math.ceil(width / 2));
  const h = Math.max(1, Math.ceil(height / 2));
  const out = new Float32Array(w * h * 4);
  const outHole = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let count = 0;
      let touches = 0;
      const q = y * w + x;
      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          const sx = Math.min(width - 1, x * 2 + dx);
          const sy = Math.min(height - 1, y * 2 + dy);
          const p = sy * width + sx;
          if (hole[p]) touches = 1;
          for (let ch = 0; ch < 4; ch += 1) out[q * 4 + ch] = (out[q * 4 + ch] as number) + (image[p * 4 + ch] as number);
          count += 1;
        }
      }
      for (let ch = 0; ch < 4; ch += 1) out[q * 4 + ch] = (out[q * 4 + ch] as number) / count;
      outHole[q] = touches;
    }
  }
  return { width: w, height: h, image: out, hole: outHole };
}

/** Suma de una ventana con la imagen integral (incluye los bordes de la ventana). */
function integral(hole: Uint8Array, width: number, height: number): Int32Array {
  const table = new Int32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1) {
      row += hole[y * width + x] as number;
      table[(y + 1) * (width + 1) + x + 1] = (table[y * (width + 1) + x + 1] as number) + row;
    }
  }
  return table;
}

function windowSum(table: Int32Array, width: number, x0: number, y0: number, x1: number, y1: number): number {
  const stride = width + 1;
  return (
    (table[(y1 + 1) * stride + x1 + 1] as number) -
    (table[y0 * stride + x1 + 1] as number) -
    (table[(y1 + 1) * stride + x0] as number) +
    (table[y0 * stride + x0] as number)
  );
}

interface Sources {
  /** Índices de los centros cuyo parche entero está dentro y no toca el hueco. */
  list: Int32Array;
  valid: Uint8Array;
}

function findSources(level: Level, radius: number): Sources {
  const { width, height, hole } = level;
  const table = integral(hole, width, height);
  const valid = new Uint8Array(width * height);
  const list: number[] = [];
  for (let y = radius; y < height - radius; y += 1) {
    for (let x = radius; x < width - radius; x += 1) {
      if (windowSum(table, width, x - radius, y - radius, x + radius, y + radius) === 0) {
        valid[y * width + x] = 1;
        list.push(y * width + x);
      }
    }
  }
  return { list: Int32Array.from(list), valid };
}

/** Centros de parche que tocan el hueco: son los que hay que emparejar. */
function findTargets(level: Level, radius: number): Int32Array {
  const { width, height, hole } = level;
  const table = integral(hole, width, height);
  const list: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const y0 = Math.max(0, y - radius);
      const x1 = Math.min(width - 1, x + radius);
      const y1 = Math.min(height - 1, y + radius);
      if (windowSum(table, width, x0, y0, x1, y1) > 0) list.push(y * width + x);
    }
  }
  return Int32Array.from(list);
}

/** Lo más hondo del hueco: distancia en píxeles hasta lo conocido. */
function holeDepth(level: Level): number {
  const field = distanceField(level.width, level.height, (i) => !level.hole[i]);
  let deepest = 0;
  for (let i = 0; i < level.hole.length; i += 1) if (level.hole[i] && (field[i] as number) > deepest) deepest = field[i] as number;
  return deepest;
}

class Solver {
  readonly width: number;
  readonly height: number;
  readonly image: Float32Array;
  readonly hole: Uint8Array;
  readonly radius: number;
  readonly sources: Sources;
  readonly targets: Int32Array;
  readonly isTarget: Uint8Array;
  readonly nnf: Int32Array;
  readonly dist: Float32Array;
  readonly alpha: boolean;
  /** Coste por píxel de parche y por unidad de (distancia / lado)². */
  private readonly locality: number;
  private readonly side2: number;
  private readonly rand: () => number;

  constructor(level: Level, radius: number, rand: () => number, alpha = false, locality = 0) {
    this.alpha = alpha;
    this.locality = locality * (alpha ? 4 : 3);
    this.side2 = Math.max(1, Math.max(level.width, level.height) ** 2);
    this.width = level.width;
    this.height = level.height;
    this.image = level.image;
    this.hole = level.hole;
    this.radius = radius;
    this.rand = rand;
    this.sources = findSources(level, radius);
    this.targets = findTargets(level, radius);
    this.isTarget = new Uint8Array(level.width * level.height);
    for (const p of this.targets) this.isTarget[p] = 1;
    this.nnf = new Int32Array(level.width * level.height).fill(-1);
    this.dist = new Float32Array(level.width * level.height);
  }

  randomSource(): number {
    const list = this.sources.list;
    return list[Math.floor(this.rand() * list.length)] as number;
  }

  /** Suma de diferencias al cuadrado (RGB, y alfa si hay transparencia) entre el parche de `p` y el de `s`. Corta al pasar `limit`. */
  distance(p: number, s: number, limit: number): number {
    const { width, height, radius, image, alpha } = this;
    const px = p % width;
    const py = (p - px) / width;
    const sx = s % width;
    const sy = (s - sx) / width;
    const x0 = Math.max(-radius, -px);
    const x1 = Math.min(radius, width - 1 - px);
    const y0 = Math.max(-radius, -py);
    const y1 = Math.min(radius, height - 1 - py);
    // Lo lejano parte con un coste: a igualdad, gana lo cercano.
    let sum = this.locality > 0 ? (this.locality * (x1 - x0 + 1) * (y1 - y0 + 1) * ((px - sx) ** 2 + (py - sy) ** 2)) / this.side2 : 0;
    if (sum >= limit) return sum;
    for (let dy = y0; dy <= y1; dy += 1) {
      let t = ((py + dy) * width + px + x0) * 4;
      let u = ((sy + dy) * width + sx + x0) * 4;
      for (let dx = x0; dx <= x1; dx += 1) {
        const r = (image[t] as number) - (image[u] as number);
        const g = (image[t + 1] as number) - (image[u + 1] as number);
        const b = (image[t + 2] as number) - (image[u + 2] as number);
        sum += r * r + g * g + b * b;
        if (alpha) {
          const a = (image[t + 3] as number) - (image[u + 3] as number);
          sum += a * a;
        }
        t += 4;
        u += 4;
      }
      if (sum >= limit) return sum;
    }
    return sum;
  }

  /** Píxeles del parche de `p` que caen dentro de la imagen. */
  patchArea(p: number): number {
    const { width, height, radius } = this;
    const px = p % width;
    const py = (p - px) / width;
    return (Math.min(radius, width - 1 - px) + Math.min(radius, px) + 1) * (Math.min(radius, height - 1 - py) + Math.min(radius, py) + 1);
  }

  refreshDistances(): void {
    for (const p of this.targets) this.dist[p] = this.distance(p, this.nnf[p] as number, Infinity);
  }

  randomInit(): void {
    for (const p of this.targets) this.nnf[p] = this.randomSource();
    this.refreshDistances();
  }

  private tryCandidate(p: number, candidate: number): void {
    if (candidate < 0 || candidate === this.nnf[p] || !this.sources.valid[candidate]) return;
    const d = this.distance(p, candidate, this.dist[p] as number);
    if (d < (this.dist[p] as number)) {
      this.dist[p] = d;
      this.nnf[p] = candidate;
    }
  }

  /** Una pasada de PatchMatch: propagación desde los vecinos ya vistos y búsqueda aleatoria. */
  search(forward: boolean): void {
    const { width, height, radius, targets, isTarget, nnf } = this;
    const step = forward ? 1 : -1;
    const count = targets.length;
    const maxRadius = Math.max(width, height);
    for (let k = 0; k < count; k += 1) {
      const p = targets[forward ? k : count - 1 - k] as number;
      const px = p % width;
      const py = (p - px) / width;
      // Propagación: si el vecino encontró un buen parche, el de al lado suele serlo para mí.
      const qx = px - step;
      if (qx >= 0 && qx < width && isTarget[p - step]) {
        const s = nnf[p - step] as number;
        const sx = (s % width) + step;
        if (sx >= radius && sx < width - radius) this.tryCandidate(p, s + step);
      }
      const qy = py - step;
      if (qy >= 0 && qy < height && isTarget[p - step * width]) {
        const s = nnf[p - step * width] as number;
        const sy = Math.floor(s / width) + step;
        if (sy >= radius && sy < height - radius) this.tryCandidate(p, s + step * width);
      }
      // Búsqueda aleatoria alrededor del mejor, en radios que se van partiendo a la mitad.
      let span = maxRadius;
      while (span >= 1) {
        const best = nnf[p] as number;
        const bx = best % width;
        const by = (best - bx) / width;
        const cx = Math.min(width - 1 - radius, Math.max(radius, Math.round(bx + (this.rand() * 2 - 1) * span)));
        const cy = Math.min(height - 1 - radius, Math.max(radius, Math.round(by + (this.rand() * 2 - 1) * span)));
        this.tryCandidate(p, cy * width + cx);
        span = Math.floor(span / 2);
      }
      // Un salto a cualquier parte: evita quedarse atascado en una zona.
      this.tryCandidate(p, this.randomSource());
    }
  }

  /**
   * Votación: cada píxel del hueco pasa a ser la media de lo que proponen los parches que lo
   * cubren, pesando más a los que encontraron una pareja muy parecida.
   */
  vote(): void {
    const { width, height, radius, image, hole, targets, nnf, dist } = this;
    const normalized = new Float32Array(targets.length);
    for (let k = 0; k < targets.length; k += 1) {
      const p = targets[k] as number;
      normalized[k] = (dist[p] as number) / (this.patchArea(p) * 3);
    }
    const sorted = Float32Array.from(normalized).sort();
    const sigma2 = Math.max(4, sorted[Math.floor(sorted.length * 0.75)] ?? 4);
    const acc = new Float32Array(width * height * 4);
    const weights = new Float32Array(width * height);
    for (let k = 0; k < targets.length; k += 1) {
      const p = targets[k] as number;
      const s = nnf[p] as number;
      const weight = Math.exp(-(normalized[k] as number) / (2 * sigma2)) + 1e-6;
      const px = p % width;
      const py = (p - px) / width;
      const x0 = Math.max(-radius, -px);
      const x1 = Math.min(radius, width - 1 - px);
      const y0 = Math.max(-radius, -py);
      const y1 = Math.min(radius, height - 1 - py);
      for (let dy = y0; dy <= y1; dy += 1) {
        for (let dx = x0; dx <= x1; dx += 1) {
          const q = p + dy * width + dx;
          if (!hole[q]) continue;
          const from = (s + dy * width + dx) * 4;
          const to = q * 4;
          acc[to] = (acc[to] as number) + weight * (image[from] as number);
          acc[to + 1] = (acc[to + 1] as number) + weight * (image[from + 1] as number);
          acc[to + 2] = (acc[to + 2] as number) + weight * (image[from + 2] as number);
          acc[to + 3] = (acc[to + 3] as number) + weight * (image[from + 3] as number);
          weights[q] = (weights[q] as number) + weight;
        }
      }
    }
    for (let q = 0; q < hole.length; q += 1) {
      const weight = weights[q] as number;
      if (!hole[q] || weight <= 0) continue;
      for (let ch = 0; ch < 4; ch += 1) image[q * 4 + ch] = (acc[q * 4 + ch] as number) / weight;
    }
  }

  /**
   * Cierre nítido: cada píxel del hueco toma el color que propone el parche más fiable que lo
   * cubre (el de menor diferencia media). La media de la votación suaviza las líneas finas;
   * esto las recupera sin perder la coherencia que ya ganó la votación.
   */
  sharpen(): void {
    const { width, height, radius, image, hole, targets, nnf, dist } = this;
    const best = new Float32Array(width * height).fill(Infinity);
    const color = new Float32Array(width * height * 4);
    for (const p of targets) {
      const score = (dist[p] as number) / this.patchArea(p);
      const s = nnf[p] as number;
      const px = p % width;
      const py = (p - px) / width;
      const x0 = Math.max(-radius, -px);
      const x1 = Math.min(radius, width - 1 - px);
      const y0 = Math.max(-radius, -py);
      const y1 = Math.min(radius, height - 1 - py);
      for (let dy = y0; dy <= y1; dy += 1) {
        for (let dx = x0; dx <= x1; dx += 1) {
          const q = p + dy * width + dx;
          if (!hole[q] || score >= (best[q] as number)) continue;
          best[q] = score;
          const from = (s + dy * width + dx) * 4;
          for (let ch = 0; ch < 4; ch += 1) color[q * 4 + ch] = image[from + ch] as number;
        }
      }
    }
    for (let q = 0; q < hole.length; q += 1) {
      if (!hole[q] || !Number.isFinite(best[q] as number)) continue;
      for (let ch = 0; ch < 4; ch += 1) image[q * 4 + ch] = color[q * 4 + ch] as number;
    }
  }

  /** Arranca la escala con el emparejamiento de la anterior, al doble de tamaño. */
  inheritFrom(coarse: Solver): void {
    const { width, height, radius } = this;
    for (const p of this.targets) {
      const px = p % width;
      const py = (p - px) / width;
      const cx = Math.min(coarse.width - 1, px >> 1);
      const cy = Math.min(coarse.height - 1, py >> 1);
      const parent = coarse.nnf[cy * coarse.width + cx] as number;
      let candidate = -1;
      if (parent >= 0) {
        const sx = Math.min(width - 1 - radius, Math.max(radius, (parent % coarse.width) * 2 + (px & 1)));
        const sy = Math.min(height - 1 - radius, Math.max(radius, Math.floor(parent / coarse.width) * 2 + (py & 1)));
        candidate = sy * width + sx;
      }
      this.nnf[p] = candidate >= 0 && this.sources.valid[candidate] ? candidate : this.randomSource();
    }
    this.refreshDistances();
  }
}

/** Más allá de este trabajo (candidatos × píxeles) la capa de cebolla busca al azar. */
const EXHAUSTIVE_LIMIT = 3_000_000;
const PEEL_SAMPLES = 400;

/**
 * Arranque por «capas de cebolla» en la escala más chica: se rellena desde el borde hacia
 * dentro y cada píxel copia el centro del parche que mejor encaja con lo ya conocido a su
 * alrededor. Así las líneas y los bordes que llegan al hueco siguen dentro de él; una media
 * suave los borraría y la síntesis ya no los recuperaría.
 */
function onionPeel(level: Level, radius: number, sources: Sources, rand: () => number, alpha = false, locality = 0): void {
  const { width, height, image, hole } = level;
  // La misma preferencia por lo cercano que en la búsqueda, por píxel conocido.
  const near = (locality * (alpha ? 4 : 3)) / Math.max(1, Math.max(width, height) ** 2);
  const known = new Uint8Array(width * height);
  for (let i = 0; i < known.length; i += 1) known[i] = hole[i] ? 0 : 1;
  const depth = distanceField(width, height, (i) => known[i] === 1);
  const order: number[] = [];
  for (let i = 0; i < hole.length; i += 1) if (hole[i]) order.push(i);
  order.sort((a, b) => (depth[a] as number) - (depth[b] as number));
  const match = new Int32Array(width * height).fill(-1);
  const exhaustive = sources.list.length * order.length <= EXHAUSTIVE_LIMIT;

  const masked = (q: number, s: number): number => {
    const qx = q % width;
    const qy = (q - qx) / width;
    const sx = s % width;
    const sy = (s - sx) / width;
    let sum = 0;
    let count = 0;
    for (let dy = -radius; dy <= radius; dy += 1) {
      const ty = qy + dy;
      if (ty < 0 || ty >= height) continue;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const tx = qx + dx;
        if (tx < 0 || tx >= width) continue;
        const t = ty * width + tx;
        if (!known[t]) continue;
        const u = ((sy + dy) * width + sx + dx) * 4;
        const r = (image[t * 4] as number) - (image[u] as number);
        const g = (image[t * 4 + 1] as number) - (image[u + 1] as number);
        const b = (image[t * 4 + 2] as number) - (image[u + 2] as number);
        sum += r * r + g * g + b * b;
        if (alpha) {
          const a = (image[t * 4 + 3] as number) - (image[u + 3] as number);
          sum += a * a;
        }
        count += 1;
      }
    }
    return count === 0 ? Infinity : sum / count;
  };

  /**
   * Con transparencia, alfa medio de lo ya conocido alrededor de `q`. En una zona transparente
   * todos los parches cuestan cero, así que «nada» empata con «continuar el borde de un objeto
   * opaco», y una vez empezada la copia sigue gratis. Se penaliza que el centro elegido tenga
   * otro alfa que su alrededor: el hueco sigue lo que lo rodea.
   */
  const knownAlpha = (q: number): number => {
    const qx = q % width;
    const qy = (q - qx) / width;
    let sum = 0;
    let count = 0;
    for (let dy = -radius; dy <= radius; dy += 1) {
      const ty = qy + dy;
      if (ty < 0 || ty >= height) continue;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const tx = qx + dx;
        if (tx < 0 || tx >= width) continue;
        const t = ty * width + tx;
        if (!known[t]) continue;
        sum += image[t * 4 + 3] as number;
        count += 1;
      }
    }
    return count === 0 ? -1 : sum / count;
  };

  for (const q of order) {
    let best = -1;
    let bestScore = Infinity;
    const around = alpha ? knownAlpha(q) : -1;
    const qx0 = q % width;
    const qy0 = (q - qx0) / width;
    const consider = (s: number) => {
      if (s < 0 || !sources.valid[s]) return;
      let score = masked(q, s);
      if (near > 0) {
        const sx0 = s % width;
        score += near * ((sx0 - qx0) ** 2 + ((s - sx0) / width - qy0) ** 2);
      }
      if (around >= 0) {
        const diff = (image[s * 4 + 3] as number) - around;
        score += diff * diff;
      }
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    };
    if (exhaustive) {
      for (const s of sources.list) consider(s);
    } else {
      // Lo que eligieron los vecinos ya rellenos, desplazado: continúa su estructura.
      const qx = q % width;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const n = q + dy * width + dx;
          if ((dx === 0 && dy === 0) || n < 0 || n >= match.length || Math.abs((n % width) - qx) > 1) continue;
          const s = match[n] as number;
          if (s >= 0) consider(s - dy * width - dx);
        }
      }
      for (let k = 0; k < PEEL_SAMPLES; k += 1) consider(sources.list[Math.floor(rand() * sources.list.length)] as number);
    }
    if (best < 0) continue;
    match[q] = best;
    for (let ch = 0; ch < 4; ch += 1) image[q * 4 + ch] = image[best * 4 + ch] as number;
    known[q] = 1;
  }
}

/** El hueco de la escala fina arranca con la escala gruesa ampliada (bilineal). */
function upsampleInto(coarse: Level, fine: Level): void {
  const { width: cw, height: ch, image: source } = coarse;
  for (let y = 0; y < fine.height; y += 1) {
    for (let x = 0; x < fine.width; x += 1) {
      const p = y * fine.width + x;
      if (!fine.hole[p]) continue;
      const fx = Math.min(cw - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
      const fy = Math.min(ch - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(cw - 1, x0 + 1);
      const y1 = Math.min(ch - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      for (let c = 0; c < 4; c += 1) {
        const a = source[(y0 * cw + x0) * 4 + c] as number;
        const b = source[(y0 * cw + x1) * 4 + c] as number;
        const d = source[(y1 * cw + x0) * 4 + c] as number;
        const e = source[(y1 * cw + x1) * 4 + c] as number;
        fine.image[p * 4 + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty;
      }
    }
  }
}

/** Píxeles de hueco: con muy pocos basta la difusión. */
export function holeArea(hole: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < hole.length; i += 1) count += hole[i] as number;
  return count;
}

/** Hueco tan pequeño o fino que la difusión no se nota: motas, rayones de un par de píxeles. */
export const TINY_HOLE_AREA = 48;

/**
 * Rellena el hueco de `image` (en el sitio). Generador: cede el turno con el avance (0 a 1)
 * entre pasos para poder informar y cancelar.
 */
export function* patchMatchFill(image: FloatImage, hole: Uint8Array, options: PatchMatchOptions = {}): Generator<number, void, void> {
  const radius = options.patchRadius ?? 3;
  const rand = random(options.seed ?? 1);
  const locality = options.locality ?? DEFAULT_LOCALITY;
  const area = holeArea(hole);
  if (area === 0) return;

  const finest: Level = { width: image.width, height: image.height, image: image.data, hole };
  const finestSources = findSources(finest, radius);
  // Sin parches de origen enteros (el hueco lo ocupa casi todo) o con un hueco minúsculo, la
  // síntesis no tiene de dónde copiar o no hace falta: se difunde.
  if (area <= TINY_HOLE_AREA || finestSources.list.length < MIN_SOURCES) {
    diffuseFill(image, hole);
    yield 1;
    return;
  }

  // Pirámide: se reduce mientras el hueco siga siendo hondo y queden parches de origen.
  const levels: Level[] = [finest];
  while (levels.length < MAX_LEVELS) {
    const current = levels[levels.length - 1] as Level;
    if (holeDepth(current) <= radius * 2 || Math.min(current.width, current.height) < radius * 6) break;
    const next = downsample(current);
    if (findSources(next, radius).list.length < MIN_SOURCES) break;
    levels.push(next);
  }

  // Peso de cada escala en el avance: proporcional a sus píxeles.
  const sizes = levels.map((level) => level.width * level.height);
  const total = sizes.reduce((sum, value) => sum + value, 0);
  let done = 0;

  let previous: Solver | null = null;
  for (let index = levels.length - 1; index >= 0; index -= 1) {
    const level = levels[index] as Level;
    const coarsest = index === levels.length - 1;
    if (coarsest) {
      diffuseFill({ width: level.width, height: level.height, data: level.image }, level.hole, 30);
      onionPeel(level, radius, findSources(level, radius), rand, options.alpha ?? false, locality);
    } else {
      upsampleInto(levels[index + 1] as Level, level);
    }
    options.trace?.(`inicio-${index}`, { width: level.width, height: level.height, data: level.image });
    const solver: Solver = new Solver(level, radius, rand, options.alpha ?? false, locality);
    if (previous) {
      // El emparejamiento heredado vota el hueco ya a esta escala: así llegan nítidas las
      // estructuras que la escala gruesa encontró (la ampliación bilineal las emborronaría).
      solver.inheritFrom(previous);
      solver.vote();
      solver.refreshDistances();
    } else {
      solver.randomInit();
    }
    // Más vueltas en las escalas chicas, que son baratas y deciden la estructura.
    const rounds = coarsest ? 8 : Math.max(3, Math.round(3 + (index / Math.max(1, levels.length - 1)) * 4));
    for (let round = 0; round < rounds; round += 1) {
      const searches = round === 0 ? 3 : 2;
      for (let pass = 0; pass < searches; pass += 1) solver.search(pass % 2 === 0);
      solver.vote();
      solver.refreshDistances();
      yield Math.min(0.99, (done + ((round + 1) / rounds) * (sizes[index] as number)) / total);
    }
    options.trace?.(`fin-${index}`, { width: level.width, height: level.height, data: level.image });
    done += sizes[index] as number;
    previous = solver;
  }
  if (previous) {
    // Dos vueltas más en la escala final con el cierre nítido: se buscan parejas para el
    // resultado nítido y se vuelve a cerrar con ellas.
    for (let round = 0; round < 2; round += 1) {
      previous.sharpen();
      previous.refreshDistances();
      previous.search(round % 2 === 0);
    }
    previous.sharpen();
  }
  yield 1;
}

/** Versión directa (pruebas). */
export function patchMatchFillSync(image: FloatImage, hole: Uint8Array, options: PatchMatchOptions = {}): void {
  for (const _ of patchMatchFill(image, hole, options)) void _;
}
