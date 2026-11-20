// Entrada y salida del modelo LaMa en ONNX, sin DOM (se prueba en Vitest).
// Entrada: imagen 1 × 3 × N × N en [0, 1] y máscara 1 × 1 × N × N (1 = rellenar).
// Salida: imagen 1 × 3 × N × N; según la exportación viene en [0, 1] o en [0, 255].
// El modelo solo ve color. Si el recorte tiene transparencia, el color lo pone el modelo y el
// alfa se reconstruye aparte con la síntesis por parches (lo de alrededor del hueco decide si
// queda opaco o transparente); ver `prepareModelInput` y `fillAlpha`.
import type { RGBAImage } from '../core/photo/pipeline';
import { diffuseFill, isOpaque, type FloatImage } from '../core/retouch/diffuse';
import { capHoleAlpha } from '../core/retouch/alpha-cap';
import { patchMatchFillSync } from '../core/retouch/patchmatch';

export function imageTensor(image: RGBAImage, hole: Uint8Array): Float32Array {
  const plane = image.width * image.height;
  const out = new Float32Array(plane * 3);
  for (let p = 0; p < plane; p += 1) {
    // Lo que se va a rellenar entra en negro: el modelo no debe ver el objeto.
    const keep = hole[p] ? 0 : 1;
    out[p] = ((image.data[p * 4] as number) / 255) * keep;
    out[plane + p] = ((image.data[p * 4 + 1] as number) / 255) * keep;
    out[plane * 2 + p] = ((image.data[p * 4 + 2] as number) / 255) * keep;
  }
  return out;
}

export function maskTensor(hole: Uint8Array): Float32Array {
  return Float32Array.from(hole, (value) => (value ? 1 : 0));
}

export interface ModelInput {
  /** Lo que ve el modelo: opaco, sin negro donde la foto era transparente. */
  image: RGBAImage;
  /** Alfa final de cada píxel (el del recorte fuera del hueco; difundido dentro). `null` si todo es opaco. */
  alpha: Uint8ClampedArray | null;
}

/**
 * Prepara un recorte para el modelo. Una foto opaca pasa tal cual. Con transparencia:
 * - Color: los píxeles transparentes suelen guardarse como negro, y el modelo los tomaría por
 *   algo negro y lo copiaría en el hueco. Se sustituyen por el color de lo visible más cercano
 *   (difusión de color con alfa premultiplicado: cada píxel pesa según lo visible que es).
 * - Alfa: se reconstruye con la síntesis por parches (`fillAlpha`). Rodeado de transparencia
 *   queda transparente; rodeado de algo opaco, opaco; un borde que cruza el hueco sigue nítido.
 */
export function prepareModelInput(crop: RGBAImage, hole: Uint8Array): ModelInput {
  if (isOpaque(crop.data)) return { image: crop, alpha: null };
  const { width, height } = crop;
  const plane = width * height;
  // Color: difusión del color premultiplicado sobre lo que no se ve (transparente o hueco).
  const color: FloatImage = { width, height, data: new Float32Array(plane * 4) };
  const hidden = new Uint8Array(plane);
  let visible = 0;
  for (let p = 0; p < plane; p += 1) {
    const alpha = crop.data[p * 4 + 3] as number;
    if (hole[p] || alpha === 0) {
      hidden[p] = 1;
      continue;
    }
    const k = alpha / 255;
    color.data[p * 4] = (crop.data[p * 4] as number) * k;
    color.data[p * 4 + 1] = (crop.data[p * 4 + 1] as number) * k;
    color.data[p * 4 + 2] = (crop.data[p * 4 + 2] as number) * k;
    color.data[p * 4 + 3] = alpha;
    visible += 1;
  }
  if (visible > 0) diffuseFill(color, hidden, 8);
  const image = new Uint8ClampedArray(plane * 4);
  for (let p = 0; p < plane; p += 1) {
    const alpha = crop.data[p * 4 + 3] as number;
    if (!hidden[p] && alpha === 255) {
      image[p * 4] = crop.data[p * 4] as number;
      image[p * 4 + 1] = crop.data[p * 4 + 1] as number;
      image[p * 4 + 2] = crop.data[p * 4 + 2] as number;
    } else {
      const weight = color.data[p * 4 + 3] as number;
      const gray = visible === 0 || weight <= 0;
      for (let ch = 0; ch < 3; ch += 1) image[p * 4 + ch] = gray ? 128 : ((color.data[p * 4 + ch] as number) * 255) / weight;
    }
    image[p * 4 + 3] = 255;
  }
  return { image: { width, height, data: image }, alpha: fillAlpha(crop, hole) };
}

/**
 * Alfa dentro del hueco (mejora, bloque 1). Antes era una difusión desde el borde: donde el
 * hueco cruzaba el límite entre algo opaco y lo transparente quedaba un borrón semitransparente.
 * Ahora el canal alfa se rellena con la síntesis por parches del relleno clásico (en grises),
 * que continúa los bordes nítidos y los suaves tal como son alrededor.
 */
export function fillAlpha(crop: RGBAImage, hole: Uint8Array): Uint8ClampedArray {
  const { width, height } = crop;
  const plane = width * height;
  const gray: FloatImage = { width, height, data: new Float32Array(plane * 4) };
  for (let p = 0; p < plane; p += 1) {
    const value = hole[p] ? 0 : (crop.data[p * 4 + 3] as number);
    gray.data[p * 4] = value;
    gray.data[p * 4 + 1] = value;
    gray.data[p * 4 + 2] = value;
    gray.data[p * 4 + 3] = 255;
  }
  patchMatchFillSync(gray, hole, { seed: 1 });
  // Mismo tope que el relleno clásico: el hueco no queda más opaco que su borde.
  const rgba = new Uint8ClampedArray(plane * 4);
  for (let p = 0; p < plane; p += 1) rgba[p * 4 + 3] = hole[p] ? (gray.data[p * 4] as number) : (crop.data[p * 4 + 3] as number);
  capHoleAlpha(rgba, hole, width, height);
  const alpha = new Uint8ClampedArray(plane);
  for (let p = 0; p < plane; p += 1) {
    const value = rgba[p * 4 + 3] as number;
    // Lo casi transparente es transparente: no quedan velos.
    alpha[p] = hole[p] && value < 8 ? 0 : value;
  }
  return alpha;
}

/**
 * Convierte la salida a píxeles. Detecta la escala mirando el valor más alto. El alfa sale de
 * `alpha` si se da (ver `prepareModelInput`); si no, del recorte (`alphaFrom`).
 */
export function outputToImage(output: Float32Array, width: number, height: number, alphaFrom: RGBAImage, alpha: Uint8ClampedArray | null = null): RGBAImage {
  const plane = width * height;
  let peak = 0;
  for (let i = 0; i < output.length; i += 97) peak = Math.max(peak, output[i] as number);
  const scale = peak <= 1.5 ? 255 : 1;
  const data = new Uint8ClampedArray(plane * 4);
  for (let p = 0; p < plane; p += 1) {
    const a = alpha ? (alpha[p] as number) : (alphaFrom.data[p * 4 + 3] as number);
    if (a === 0) continue;
    data[p * 4] = (output[p] as number) * scale;
    data[p * 4 + 1] = (output[plane + p] as number) * scale;
    data[p * 4 + 2] = (output[plane * 2 + p] as number) * scale;
    data[p * 4 + 3] = a;
  }
  return { width, height, data };
}
