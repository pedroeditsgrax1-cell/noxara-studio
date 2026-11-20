// Relleno por difusión: cada píxel del hueco toma la media de sus vecinos hasta estabilizarse
// (una membrana que une los bordes). No inventa textura: solo sirve para zonas muy pequeñas,
// como una mota o un rayón fino, y para arrancar el relleno por parches en su escala más chica.
import type { RGBAImage } from '../photo/pipeline';

/** Imagen de trabajo: 4 canales en coma flotante (0 a 255). */
export interface FloatImage {
  width: number;
  height: number;
  data: Float32Array;
}

export function toFloat(image: RGBAImage): FloatImage {
  return { width: image.width, height: image.height, data: Float32Array.from(image.data) };
}

export function toRGBA(image: FloatImage): RGBAImage {
  return { width: image.width, height: image.height, data: Uint8ClampedArray.from(image.data, (value) => Math.round(value)) };
}

/** Todos los píxeles son opacos: entonces premultiplicar no cambia nada y se omite. */
export function isOpaque(data: ArrayLike<number>): boolean {
  for (let i = 3; i < data.length; i += 4) if ((data[i] as number) !== 255) return false;
  return true;
}

/**
 * Color por alfa (en el sitio). Con alfa premultiplicado, un píxel transparente vale (0, 0, 0, 0)
 * y al promediar no tiñe de negro a sus vecinos: la media de «nada» y «rojo» es «rojo a medias».
 */
export function premultiply(image: FloatImage): void {
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const k = (data[i + 3] as number) / 255;
    data[i] = (data[i] as number) * k;
    data[i + 1] = (data[i + 1] as number) * k;
    data[i + 2] = (data[i + 2] as number) * k;
  }
}

/** Vuelta al color normal (en el sitio). Lo casi transparente queda (0, 0, 0, 0). */
export function unpremultiply(image: FloatImage): void {
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = Math.min(255, Math.max(0, data[i + 3] as number));
    if (alpha < 0.5) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
      continue;
    }
    const k = 255 / alpha;
    data[i] = Math.min(255, (data[i] as number) * k);
    data[i + 1] = Math.min(255, (data[i + 1] as number) * k);
    data[i + 2] = Math.min(255, (data[i + 2] as number) * k);
    data[i + 3] = alpha;
  }
}

/**
 * «Empujar y tirar»: reduce la imagen a la mitad promediando solo lo conocido, hasta que no
 * queden huecos, y vuelve rellenando cada hueco desde la escala de abajo. Da un primer
 * relleno suave sin costuras en un tiempo proporcional al tamaño.
 */
function pushPull(image: FloatImage, hole: Uint8Array): void {
  const { width, height, data } = image;
  let unknown = 0;
  for (let i = 0; i < hole.length; i += 1) unknown += hole[i] as number;
  if (unknown === 0) return;
  if (unknown === hole.length || width <= 1 || height <= 1) {
    // Nada conocido: no hay de dónde sacar color; se deja gris medio opaco.
    for (let i = 0; i < hole.length; i += 1) {
      if (!hole[i]) continue;
      data[i * 4] = 128;
      data[i * 4 + 1] = 128;
      data[i * 4 + 2] = 128;
      data[i * 4 + 3] = 255;
    }
    return;
  }
  const w2 = Math.max(1, Math.ceil(width / 2));
  const h2 = Math.max(1, Math.ceil(height / 2));
  const small: FloatImage = { width: w2, height: h2, data: new Float32Array(w2 * h2 * 4) };
  const smallHole = new Uint8Array(w2 * h2);
  for (let y = 0; y < h2; y += 1) {
    for (let x = 0; x < w2; x += 1) {
      let count = 0;
      const sum = [0, 0, 0, 0];
      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          const sx = x * 2 + dx;
          const sy = y * 2 + dy;
          if (sx >= width || sy >= height) continue;
          const p = sy * width + sx;
          if (hole[p]) continue;
          for (let ch = 0; ch < 4; ch += 1) sum[ch] = (sum[ch] as number) + (data[p * 4 + ch] as number);
          count += 1;
        }
      }
      const q = y * w2 + x;
      if (count === 0) smallHole[q] = 1;
      else for (let ch = 0; ch < 4; ch += 1) small.data[q * 4 + ch] = (sum[ch] as number) / count;
    }
  }
  pushPull(small, smallHole);
  // Vuelta: cada hueco toma la interpolación bilineal de la escala de abajo.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      if (!hole[p]) continue;
      const fx = Math.min(w2 - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
      const fy = Math.min(h2 - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(w2 - 1, x0 + 1);
      const y1 = Math.min(h2 - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      for (let ch = 0; ch < 4; ch += 1) {
        const a = small.data[(y0 * w2 + x0) * 4 + ch] as number;
        const b = small.data[(y0 * w2 + x1) * 4 + ch] as number;
        const c = small.data[(y1 * w2 + x0) * 4 + ch] as number;
        const d = small.data[(y1 * w2 + x1) * 4 + ch] as number;
        data[p * 4 + ch] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      }
    }
  }
}

/** Rellena el hueco por difusión (empujar y tirar, y luego relajación de Gauss-Seidel). */
export function diffuseFill(image: FloatImage, hole: Uint8Array, iterations = 60): void {
  pushPull(image, hole);
  const { width, height, data } = image;
  const holes: number[] = [];
  for (let i = 0; i < hole.length; i += 1) if (hole[i]) holes.push(i);
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    for (const p of holes) {
      const x = p % width;
      const y = (p - x) / width;
      let count = 0;
      const sum = [0, 0, 0, 0];
      const add = (q: number) => {
        for (let ch = 0; ch < 4; ch += 1) sum[ch] = (sum[ch] as number) + (data[q * 4 + ch] as number);
        count += 1;
      };
      if (x > 0) add(p - 1);
      if (x < width - 1) add(p + 1);
      if (y > 0) add(p - width);
      if (y < height - 1) add(p + width);
      if (count > 0) for (let ch = 0; ch < 4; ch += 1) data[p * 4 + ch] = (sum[ch] as number) / count;
    }
  }
}
