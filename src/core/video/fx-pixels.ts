// Píxeles de los efectos de video y de las transiciones (mejora, bloque 7). Puro: trabaja sobre
// RGBA (como `ImageData`), sin lienzo ni GPU, así que da lo mismo en la vista previa, la
// presentación y la exportación, y se prueba en Vitest. Los desenfoques van en alfa
// premultiplicado (sin bordes oscuros alrededor de lo transparente).
import { hashNoise, type PixelFx } from './effects';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Rectángulo de la página dentro de la imagen, en píxeles (para la viñeta y las líneas de VHS). */
export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Planes = [Float32Array, Float32Array, Float32Array, Float32Array];

function toPremultiplied(image: Pixels): Planes {
  const count = image.width * image.height;
  const r = new Float32Array(count);
  const g = new Float32Array(count);
  const b = new Float32Array(count);
  const a = new Float32Array(count);
  const data = image.data;
  for (let i = 0; i < count; i += 1) {
    const alpha = (data[i * 4 + 3] as number) / 255;
    r[i] = (data[i * 4] as number) * alpha;
    g[i] = (data[i * 4 + 1] as number) * alpha;
    b[i] = (data[i * 4 + 2] as number) * alpha;
    a[i] = alpha;
  }
  return [r, g, b, a];
}

function fromPremultiplied(planes: Planes, image: Pixels): void {
  const [r, g, b, a] = planes;
  const data = image.data;
  const count = image.width * image.height;
  for (let i = 0; i < count; i += 1) {
    const alpha = a[i] as number;
    if (alpha <= 1e-4) {
      data[i * 4 + 3] = 0;
      continue;
    }
    data[i * 4] = (r[i] as number) / alpha;
    data[i * 4 + 1] = (g[i] as number) / alpha;
    data[i * 4 + 2] = (b[i] as number) / alpha;
    data[i * 4 + 3] = alpha * 255;
  }
}

/** Promedio móvil de radio `radius` sobre una fila o columna (bordes repetidos). */
function boxLine(src: Float32Array, dst: Float32Array, start: number, stride: number, length: number, radius: number): void {
  const window = radius * 2 + 1;
  const at = (index: number) => src[start + Math.min(length - 1, Math.max(0, index)) * stride] as number;
  let sum = 0;
  for (let k = -radius; k <= radius; k += 1) sum += at(k);
  for (let index = 0; index < length; index += 1) {
    dst[start + index * stride] = sum / window;
    sum += at(index + radius + 1) - at(index - radius);
  }
}

function boxPass(plane: Float32Array, temp: Float32Array, width: number, height: number, rx: number, ry: number): void {
  if (rx > 0) {
    for (let y = 0; y < height; y += 1) boxLine(plane, temp, y * width, 1, width, rx);
    plane.set(temp);
  }
  if (ry > 0) {
    for (let x = 0; x < width; x += 1) boxLine(plane, temp, x, width, height, ry);
    plane.set(temp);
  }
}

/** Desenfoque casi gaussiano (tres pasadas de caja) en horizontal `rx` y vertical `ry` píxeles. */
export function blurPixels(image: Pixels, rx: number, ry: number): void {
  const radiusX = Math.min(Math.round(rx / 1.7), Math.floor(image.width / 2));
  const radiusY = Math.min(Math.round(ry / 1.7), Math.floor(image.height / 2));
  if (radiusX <= 0 && radiusY <= 0) return;
  const planes = toPremultiplied(image);
  const temp = new Float32Array(image.width * image.height);
  for (const plane of planes) for (let pass = 0; pass < 3; pass += 1) boxPass(plane, temp, image.width, image.height, radiusX, radiusY);
  fromPremultiplied(planes, image);
}

/** Desplaza el rojo hacia un lado y el azul hacia el otro `shift` píxeles. */
export function splitChannels(image: Pixels, shift: number): void {
  const d = Math.round(shift);
  if (d === 0) return;
  const { width, height } = image;
  const source = new Uint8ClampedArray(image.data);
  const data = image.data;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = (row + x) * 4;
      const left = (row + Math.max(0, x - d)) * 4;
      const right = (row + Math.min(width - 1, x + d)) * 4;
      const aL = source[left + 3] as number;
      const aR = source[right + 3] as number;
      const aC = source[i + 3] as number;
      const alpha = Math.max(aC, aL, aR);
      if (alpha === 0) continue;
      data[i] = ((source[left] as number) * aL) / alpha;
      data[i + 1] = ((source[i + 1] as number) * aC) / alpha;
      data[i + 2] = ((source[right + 2] as number) * aR) / alpha;
      data[i + 3] = alpha;
    }
  }
}

/** Mezcla hacia el gris (0–1). */
export function grayscale(image: Pixels, amount: number): void {
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] as number;
    const g = data[i + 1] as number;
    const b = data[i + 2] as number;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    data[i] = r + (luma - r) * amount;
    data[i + 1] = g + (luma - g) * amount;
    data[i + 2] = b + (luma - b) * amount;
  }
}

/** Mezcla hacia el blanco (0–1). */
export function flashWhite(image: Pixels, amount: number): void {
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = (data[i] as number) + (255 - (data[i] as number)) * amount;
    data[i + 1] = (data[i + 1] as number) + (255 - (data[i + 1] as number)) * amount;
    data[i + 2] = (data[i + 2] as number) + (255 - (data[i + 2] as number)) * amount;
  }
}

/** Oscurece los bordes de la página (0–1). */
export function vignette(image: Pixels, amount: number, frame: Frame): void {
  const { width, height, data } = image;
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const hx = Math.max(1, frame.width / 2);
  const hy = Math.max(1, frame.height / 2);
  for (let y = 0; y < height; y += 1) {
    const ny = (y + 0.5 - cy) / hy;
    for (let x = 0; x < width; x += 1) {
      const nx = (x + 0.5 - cx) / hx;
      const r = Math.sqrt(nx * nx + ny * ny) / Math.SQRT2;
      const t = Math.min(1, Math.max(0, (r - 0.3) / 0.7));
      const k = 1 - amount * 0.85 * t * t * (3 - 2 * t);
      const i = (y * width + x) * 4;
      data[i] = (data[i] as number) * k;
      data[i + 1] = (data[i + 1] as number) * k;
      data[i + 2] = (data[i + 2] as number) * k;
    }
  }
}

/** Grano de película: ruido de luz repetible para cada `seed`. */
export function filmGrain(image: Pixels, amount: number, seed: number): void {
  const data = image.data;
  const strength = 48 * amount;
  const base = Math.imul(seed + 1, 7919);
  for (let p = 0, i = 0; i < data.length; i += 4, p += 1) {
    if (data[i + 3] === 0) continue;
    const n = hashNoise(base + p, 3) * strength;
    data[i] = (data[i] as number) + n;
    data[i + 1] = (data[i + 1] as number) + n;
    data[i + 2] = (data[i + 2] as number) + n;
  }
}

/** Falla digital: franjas corridas a los lados y alguna con los colores cambiados. */
export function glitchBands(image: Pixels, amount: number, seed: number, scale: number): void {
  const { width, height } = image;
  const source = new Uint8ClampedArray(image.data);
  const data = image.data;
  const band = Math.max(2, Math.round(height * 0.025));
  for (let start = 0, index = 0; start < height; start += band, index += 1) {
    const roll = hashNoise(seed * 131 + index, 11);
    if (roll < 1 - amount * 1.2) continue;
    const offset = Math.round(hashNoise(seed * 977 + index, 12) * width * 0.09 * amount);
    const swap = hashNoise(seed * 31 + index, 13) > 0.4;
    const lift = Math.round(18 * amount * scale);
    for (let y = start; y < Math.min(height, start + band); y += 1) {
      const row = y * width;
      for (let x = 0; x < width; x += 1) {
        const sx = Math.min(width - 1, Math.max(0, x - offset));
        const s = (row + sx) * 4;
        const i = (row + x) * 4;
        if (swap) {
          data[i] = (source[s + 2] as number) + lift;
          data[i + 1] = source[s + 1] as number;
          data[i + 2] = (source[s] as number) + lift;
        } else {
          data[i] = source[s] as number;
          data[i + 1] = source[s + 1] as number;
          data[i + 2] = source[s + 2] as number;
        }
        data[i + 3] = source[s + 3] as number;
      }
    }
  }
}

/** Cinta VHS: tono lavado y cálido, líneas de barrido, filas que tiemblan y una franja de ruido. */
export function vhsTape(image: Pixels, amount: number, seed: number, frame: Frame): void {
  const { width, height } = image;
  const source = new Uint8ClampedArray(image.data);
  const data = image.data;
  const line = Math.max(2, Math.round(frame.height / 240));
  const noiseRow = frame.y + (((seed * 37) % 100) / 100) * frame.height;
  const noiseHeight = Math.max(2, frame.height * 0.02);
  for (let y = 0; y < height; y += 1) {
    const wobble = Math.round(Math.sin((y + seed * 3) * 0.07) * amount * Math.max(1, width / 400));
    const scan = Math.floor((y - frame.y) / line) % 2 === 0 ? 1 : 1 - 0.22 * amount;
    const inNoise = Math.abs(y - noiseRow) < noiseHeight;
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const sx = Math.min(width - 1, Math.max(0, x - wobble));
      const s = (row + sx) * 4;
      const i = (row + x) * 4;
      let r = source[s] as number;
      let g = source[s + 1] as number;
      let b = source[s + 2] as number;
      // Menos saturado, negros levantados y un poco cálido.
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma + (r - luma) * (1 - 0.3 * amount);
      g = luma + (g - luma) * (1 - 0.3 * amount);
      b = luma + (b - luma) * (1 - 0.3 * amount);
      r = (r * (1 - 0.12 * amount) + 22 * amount) * scan + 6 * amount;
      g = (g * (1 - 0.12 * amount) + 18 * amount) * scan;
      b = (b * (1 - 0.16 * amount) + 14 * amount) * scan;
      if (inNoise) {
        const n = hashNoise(seed * 5003 + y * width + x, 5) * 90 * amount;
        r += n;
        g += n;
        b += n;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = source[s + 3] as number;
    }
  }
}

/** Resplandor: lo claro se desenfoca y se suma por encima (modo pantalla). */
export function glow(image: Pixels, amount: number, radius: number): void {
  const bright: Pixels = { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height };
  const data = bright.data;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * (data[i] as number) + 0.587 * (data[i + 1] as number) + 0.114 * (data[i + 2] as number);
    const keep = Math.max(0, (luma - 150) / 105);
    data[i] = (data[i] as number) * keep;
    data[i + 1] = (data[i + 1] as number) * keep;
    data[i + 2] = (data[i + 2] as number) * keep;
  }
  blurPixels(bright, radius, radius);
  const out = image.data;
  for (let i = 0; i < out.length; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const a = (out[i + c] as number) / 255;
      const b = ((bright.data[i + c] as number) / 255) * amount;
      out[i + c] = (1 - (1 - a) * (1 - b)) * 255;
    }
  }
}

/**
 * Pinta los efectos sobre la imagen de un clip. `scale` son los píxeles de la imagen por píxel del
 * documento (las medidas de `fx` van en píxeles del documento). El orden es fijo.
 */
export function applyPixelFx(image: Pixels, fx: PixelFx, scale: number, frame: Frame): void {
  if (fx.bw > 0.001) grayscale(image, fx.bw);
  if (fx.glitch > 0.001) glitchBands(image, fx.glitch, fx.seed, scale);
  if (fx.rgb * scale >= 0.5) splitChannels(image, fx.rgb * scale);
  if (fx.motionBlur * scale >= 1) blurPixels(image, fx.motionBlur * scale, 0);
  if (fx.blur * scale >= 0.6) blurPixels(image, fx.blur * scale, fx.blur * scale);
  if (fx.glow > 0.001) glow(image, fx.glow, Math.max(2, Math.min(frame.width, frame.height) * 0.02));
  if (fx.vhs > 0.001) vhsTape(image, fx.vhs, fx.seed, frame);
  if (fx.vignette > 0.001) vignette(image, fx.vignette, frame);
  if (fx.grain > 0.001) filmGrain(image, fx.grain, fx.seed);
  if (fx.flash > 0.001) flashWhite(image, fx.flash);
}

/** Margen que los efectos pueden pintar fuera del clip (desenfoques, colores corridos), en px del documento. */
export function fxMargin(fx: PixelFx): number {
  return fx.blur * 3 + fx.motionBlur * 2 + fx.rgb + 2;
}
