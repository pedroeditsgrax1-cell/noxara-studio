// «Quitar fondo», sin DOM (se prueba en Vitest): de la foto a la entrada del modelo de
// segmentación, de su salida a una opacidad («mate») del tamaño que haga falta, el refinado de
// bordes y los dos resultados: la máscara del modo foto y el PNG recortado.
//
// El modelo (IS-Net) ve la foto reducida a 1024 × 1024 y devuelve, para cada píxel, cuánto es
// «sujeto». Al llevar esa respuesta a la resolución real, un remuestreo simple deja el borde tan
// borroso como la reducción: un mechón fino se queda en una mancha tenue. El refinado por color
// (`colorRefine`) mira los colores de la foto a tamaño real en la franja dudosa del borde.
// Se probó también el filtro guiado (He y otros, 2010): en la escena de prueba con «pelo» apenas
// mejoraba (error de 0,0257 a 0,0249) y la proyección por color lo baja a 0,0143.
import type { GrayImage, RGBAImage } from '../photo/pipeline';
import { cropResize } from '../retouch/job';

export interface Size {
  width: number;
  height: number;
}

/** Un canal en coma flotante (0–1). */
export interface FloatPlane {
  width: number;
  height: number;
  data: Float32Array;
}

/** Lado de la imagen que espera el modelo. */
export const MATTE_SIDE = 1024;

export { EDITOR_MASK_SIDE, editorMaskSize } from './size';

/** Lado mayor al que se refina el borde: más daría poca mejora y mucha memoria. */
export const REFINE_SIDE = 2048;

/** El tamaño reducido para que su lado mayor no pase de `side` (nunca se amplía). */
export function fitSide(size: Size, side: number): Size {
  const scale = Math.min(1, side / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/**
 * Entrada del modelo: 1 × 3 × lado × lado, con cada canal como valor / 255 − 0,5 (la
 * normalización con la que se entrenó IS-Net). La foto se lleva al cuadrado sin conservar la
 * proporción, como en su entrenamiento. Lo transparente entra como gris medio (0): no es nada.
 */
export function matteInput(image: RGBAImage, side = MATTE_SIDE): Float32Array {
  const square = cropResize(image, { x: 0, y: 0, width: image.width, height: image.height }, { width: side, height: side });
  const plane = side * side;
  const out = new Float32Array(plane * 3);
  for (let p = 0; p < plane; p += 1) {
    const alpha = (square.data[p * 4 + 3] as number) / 255;
    for (let ch = 0; ch < 3; ch += 1) out[ch * plane + p] = ((square.data[p * 4 + ch] as number) / 255 - 0.5) * alpha;
  }
  return out;
}

/**
 * Lleva la salida del modelo a 0–1 estirando su rango (lo más bajo a 0 y lo más alto a 1), como
 * hace la publicación del modelo. `range` es la distancia entre ambos: si es casi nula, el modelo
 * no distinguió nada y no hay sujeto.
 */
export function normalizeMatte(raw: Float32Array): { data: Float32Array; range: number } {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < raw.length; i += 1) {
    const value = raw[i] as number;
    if (value < low) low = value;
    if (value > high) high = value;
  }
  const range = high - low;
  const data = new Float32Array(raw.length);
  if (!(range > 1e-6)) return { data, range: 0 };
  for (let i = 0; i < raw.length; i += 1) data[i] = ((raw[i] as number) - low) / range;
  return { data, range };
}

/** Remuestreo bilineal de un canal (centros de píxel alineados). Al reducir mucho, promedia por cajas. */
export function resizePlane(source: FloatPlane, out: Size): FloatPlane {
  const data = new Float32Array(out.width * out.height);
  const sx = source.width / out.width;
  const sy = source.height / out.height;
  const src = source.data;
  const w = source.width;
  if (sx > 2 || sy > 2) {
    for (let y = 0; y < out.height; y += 1) {
      const top = Math.floor(y * sy);
      const bottom = Math.max(top + 1, Math.min(source.height, Math.floor((y + 1) * sy)));
      for (let x = 0; x < out.width; x += 1) {
        const left = Math.floor(x * sx);
        const right = Math.max(left + 1, Math.min(source.width, Math.floor((x + 1) * sx)));
        let sum = 0;
        for (let py = top; py < bottom; py += 1) for (let px = left; px < right; px += 1) sum += src[py * w + px] as number;
        data[y * out.width + x] = sum / ((right - left) * (bottom - top));
      }
    }
    return { width: out.width, height: out.height, data };
  }
  for (let y = 0; y < out.height; y += 1) {
    const fy = Math.min(source.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(source.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < out.width; x += 1) {
      const fx = Math.min(source.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(source.width - 1, x0 + 1);
      const tx = fx - x0;
      const top = (src[y0 * w + x0] as number) * (1 - tx) + (src[y0 * w + x1] as number) * tx;
      const bottom = (src[y1 * w + x0] as number) * (1 - tx) + (src[y1 * w + x1] as number) * tx;
      data[y * out.width + x] = top * (1 - ty) + bottom * ty;
    }
  }
  return { width: out.width, height: out.height, data };
}

/** Media en una ventana cuadrada de lado 2r + 1 (recortada en los bordes), en O(n). */
export function boxMean(data: Float32Array, width: number, height: number, radius: number): Float32Array {
  const rows = new Float32Array(width * height);
  // Primero en horizontal…
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = 0; x <= Math.min(width - 1, radius); x += 1) sum += data[row + x] as number;
    for (let x = 0; x < width; x += 1) {
      const left = x - radius - 1;
      const right = x + radius;
      if (x > 0) {
        if (right < width) sum += data[row + right] as number;
        if (left >= 0) sum -= data[row + left] as number;
      }
      const count = Math.min(width - 1, right) - Math.max(0, x - radius) + 1;
      rows[row + x] = sum / count;
    }
  }
  // …y luego en vertical, sobre las medias de cada fila.
  const out = new Float32Array(width * height);
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = 0; y <= Math.min(height - 1, radius); y += 1) sum += rows[y * width + x] as number;
    for (let y = 0; y < height; y += 1) {
      const top = y - radius - 1;
      const bottom = y + radius;
      if (y > 0) {
        if (bottom < height) sum += rows[bottom * width + x] as number;
        if (top >= 0) sum -= rows[top * width + x] as number;
      }
      const count = Math.min(height - 1, bottom) - Math.max(0, y - radius) + 1;
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

/** Por encima, seguro sujeto; por debajo, seguro fondo (salida normalizada del modelo). */
const SURE_FG = 0.95;
const SURE_BG = 0.02;
/** Distancia de color (al cuadrado, en 0–3) a partir de la cual la proyección se cree del todo. */
const COLOR_TRUST = 0.04;

/**
 * Refinado por color en la franja dudosa: cada píxel se compara con el color medio cercano de lo
 * que seguro es sujeto (F) y de lo que seguro es fondo (B). Su opacidad es dónde cae entre ambos,
 * proyectado sobre la línea B → F: (I − B) · (F − B) / |F − B|². Así un mechón fino, que el modelo
 * a 1024 px solo ve como una mancha tenue, recupera su opacidad si su color es el del sujeto.
 * Donde F y B se parecen (la proyección no es fiable) o falta alguno de los dos, manda el mate.
 * Lo que es seguro sujeto o seguro fondo no cambia.
 */
export function colorRefine(image: RGBAImage, p: FloatPlane, radius: number): FloatPlane {
  const { width, height } = p;
  const n = width * height;
  if (image.width !== width || image.height !== height) throw new Error('foto de otro tamaño');
  const out = new Float32Array(p.data);
  const isFg = new Float32Array(n);
  const isBg = new Float32Array(n);
  let band = 0;
  for (let i = 0; i < n; i += 1) {
    const value = p.data[i] as number;
    if (value >= SURE_FG) isFg[i] = 1;
    else if (value <= SURE_BG) isBg[i] = 1;
    else band += 1;
  }
  if (band === 0) return { width, height, data: out };
  const channel = (ch: number, weight: Float32Array) => {
    const values = new Float32Array(n);
    for (let i = 0; i < n; i += 1) values[i] = ((image.data[i * 4 + ch] as number) / 255) * (weight[i] as number);
    return boxMean(values, width, height, radius);
  };
  const fgWeight = boxMean(isFg, width, height, radius);
  const bgWeight = boxMean(isBg, width, height, radius);
  const fg = [channel(0, isFg), channel(1, isFg), channel(2, isFg)];
  const bg = [channel(0, isBg), channel(1, isBg), channel(2, isBg)];
  for (let i = 0; i < n; i += 1) {
    const value = p.data[i] as number;
    if (value >= SURE_FG || value <= SURE_BG) continue;
    const wf = fgWeight[i] as number;
    const wb = bgWeight[i] as number;
    if (wf < 0.02 || wb < 0.02) continue;
    let dot = 0;
    let norm = 0;
    for (let ch = 0; ch < 3; ch += 1) {
      const f = (fg[ch]?.[i] as number) / wf;
      const b = (bg[ch]?.[i] as number) / wb;
      const pixel = (image.data[i * 4 + ch] as number) / 255;
      dot += (pixel - b) * (f - b);
      norm += (f - b) * (f - b);
    }
    // Colores parecidos: la proyección no distingue y se mezcla con el mate según lo distintos que sean.
    const trust = Math.min(1, norm / COLOR_TRUST);
    if (trust <= 0) continue;
    const projected = Math.min(1, Math.max(0, dot / norm));
    out[i] = projected * trust + value * (1 - trust);
  }
  return { width, height, data: out };
}

/** Radio del refinado a una resolución dada: unos 8 píxeles del modelo llevados a esa escala (medido en Vitest). */
export function refineRadius(refine: Size, modelSide = MATTE_SIDE): number {
  const scale = Math.max(refine.width, refine.height) / modelSide;
  return Math.max(3, Math.round(8 * scale));
}

/**
 * De la salida del modelo (lado × lado) al mate del tamaño de la foto dada: se normaliza, se
 * remuestrea y, si se pide, se refina el borde con los colores de esa foto.
 */
export function matteFromModel(raw: Float32Array, side: number, image: RGBAImage, refine: boolean): { matte: FloatPlane; range: number } {
  const { data, range } = normalizeMatte(raw);
  const resized = resizePlane({ width: side, height: side, data }, image);
  if (!refine || range === 0) return { matte: resized, range };
  return { matte: colorRefine(image, resized, refineRadius(image, side)), range };
}

/** Parte de la foto que el modelo considera sujeto (mate por encima de 0,5). */
export function coverage(matte: FloatPlane): number {
  let count = 0;
  for (let i = 0; i < matte.data.length; i += 1) if ((matte.data[i] as number) > 0.5) count += 1;
  return count / Math.max(1, matte.data.length);
}

/** Menos que esto de sujeto (o un rango casi nulo) se considera «no encontró nada claro». */
export const MIN_COVERAGE = 0.002;

/**
 * Máscara del modo foto (Etapa 4) en modo «ocultar»: blanco donde hay fondo (se oculta), negro
 * donde está el sujeto. Opaca y en grises, como la que pinta el pincel: después se retoca con él.
 */
export function backgroundMask(matte: FloatPlane): GrayImage {
  const data = new Uint8Array(matte.data.length);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.round((1 - Math.min(1, Math.max(0, matte.data[i] as number))) * 255);
  return { width: matte.width, height: matte.height, data };
}

/** La máscara en RGBA opaco para guardarla como PNG. */
export function grayToRgba(mask: GrayImage): RGBAImage {
  const data = new Uint8ClampedArray(mask.width * mask.height * 4);
  for (let i = 0; i < mask.data.length; i += 1) {
    const value = mask.data[i] as number;
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  return { width: mask.width, height: mask.height, data };
}

/**
 * PNG recortado: la foto con el fondo transparente. El alfa de cada píxel es el suyo por el mate
 * (lo que ya era transparente sigue siéndolo). Lo que queda del todo transparente se guarda como
 * (0, 0, 0, 0). No cambia ningún color.
 */
export function cutout(image: RGBAImage, matte: FloatPlane): RGBAImage {
  if (image.width !== matte.width || image.height !== matte.height) throw new Error('mate de otro tamaño');
  const data = new Uint8ClampedArray(image.data);
  for (let i = 0; i < matte.data.length; i += 1) {
    const alpha = Math.round((data[i * 4 + 3] as number) * Math.min(1, Math.max(0, matte.data[i] as number)));
    data[i * 4 + 3] = alpha;
    if (alpha === 0) {
      data[i * 4] = 0;
      data[i * 4 + 1] = 0;
      data[i * 4 + 2] = 0;
    }
  }
  return { width: image.width, height: image.height, data };
}
