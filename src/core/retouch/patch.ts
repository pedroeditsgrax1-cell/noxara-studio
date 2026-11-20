// El parche de los objetos eliminados: un PNG que se pone encima del original, en su espacio,
// antes de cualquier otro paso. Lienzo, PNG, miniatura y ampliación lo componen con esta función.
// Hay dos formatos (ver `RetouchFormat` en core/photo/types.ts):
// - 1: color opaco y su alfa como «dónde se aplica». La transparencia del original se conserva.
// - 2: dos mitades apiladas: arriba el píxel reconstruido con su alfa real; abajo, en grises,
//   dónde se aplica. Lo eliminado sobre algo transparente puede quedar transparente.
import type { RGBAImage } from '../photo/pipeline';
import type { CropRect, RetouchFormat } from '../photo/types';
import type { PixelRect } from './selection';

/** Media de una caja del parche con alfa premultiplicado. Escribe en `out` [r, g, b, a] (0 a 255). */
function boxSample(patch: RGBAImage, x0: number, y0: number, x1: number, y1: number, out: Float64Array): void {
  const left = Math.max(0, Math.floor(x0));
  const top = Math.max(0, Math.floor(y0));
  const right = Math.min(patch.width, Math.max(left + 1, Math.ceil(x1)));
  const bottom = Math.min(patch.height, Math.max(top + 1, Math.ceil(y1)));
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let count = 0;
  const data = patch.data;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const i = (y * patch.width + x) * 4;
      const alpha = data[i + 3] as number;
      r += (data[i] as number) * alpha;
      g += (data[i + 1] as number) * alpha;
      b += (data[i + 2] as number) * alpha;
      a += alpha;
      count += 1;
    }
  }
  out[0] = a > 0 ? r / a : 0;
  out[1] = a > 0 ? g / a : 0;
  out[2] = a > 0 ? b / a : 0;
  out[3] = count > 0 ? a / count : 0;
}

/** Interpolación bilineal del parche con alfa premultiplicado. */
function bilinearSample(patch: RGBAImage, x: number, y: number, out: Float64Array): void {
  const fx = Math.min(patch.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(patch.height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(patch.width - 1, x0 + 1);
  const y1 = Math.min(patch.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = patch.data;
  const w = patch.width;
  const corners: [number, number][] = [
    [(y0 * w + x0) * 4, (1 - tx) * (1 - ty)],
    [(y0 * w + x1) * 4, tx * (1 - ty)],
    [(y1 * w + x0) * 4, (1 - tx) * ty],
    [(y1 * w + x1) * 4, tx * ty],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (const [i, weight] of corners) {
    const alpha = (d[i + 3] as number) * weight;
    r += (d[i] as number) * alpha;
    g += (d[i + 1] as number) * alpha;
    b += (d[i + 2] as number) * alpha;
    a += alpha;
  }
  out[0] = a > 0 ? r / a : 0;
  out[1] = a > 0 ? g / a : 0;
  out[2] = a > 0 ? b / a : 0;
  out[3] = a;
}

/**
 * Muestra del parche apilado (formato 2) en un punto de su mitad de color. Cada píxel pesa
 * según su cobertura: así el borde de la zona no se mezcla con lo que no cambió.
 * Escribe en `out` [r·a, g·a, b·a, a, cobertura]: color premultiplicado (0 a 255·255), alfa
 * del parche (0 a 255) y cobertura (0 a 1).
 */
function layeredSample(patch: RGBAImage, half: number, x0: number, y0: number, x1: number, y1: number, box: boolean, out: Float64Array): void {
  const w = patch.width;
  const d = patch.data;
  const offset = half * w * 4;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let cover = 0;
  let total = 0;
  const add = (index: number, weight: number) => {
    const c = ((d[offset + index] as number) / 255) * weight;
    total += weight;
    if (c <= 0) return;
    const alpha = d[index + 3] as number;
    r += (d[index] as number) * alpha * c;
    g += (d[index + 1] as number) * alpha * c;
    b += (d[index + 2] as number) * alpha * c;
    a += alpha * c;
    cover += c;
  };
  if (box) {
    const left = Math.max(0, Math.floor(x0));
    const top = Math.max(0, Math.floor(y0));
    const right = Math.min(w, Math.max(left + 1, Math.ceil(x1)));
    const bottom = Math.min(half, Math.max(top + 1, Math.ceil(y1)));
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) add((y * w + x) * 4, 1);
    }
  } else {
    // Bilineal en (x0, y0), sin salir de la mitad de color.
    const fx = Math.min(w - 1, Math.max(0, x0 - 0.5));
    const fy = Math.min(half - 1, Math.max(0, y0 - 0.5));
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const jx = Math.min(w - 1, ix + 1);
    const jy = Math.min(half - 1, iy + 1);
    const tx = fx - ix;
    const ty = fy - iy;
    add((iy * w + ix) * 4, (1 - tx) * (1 - ty));
    add((iy * w + jx) * 4, tx * (1 - ty));
    add((jy * w + ix) * 4, (1 - tx) * ty);
    add((jy * w + jx) * 4, tx * ty);
  }
  if (cover <= 0 || total <= 0) {
    out.fill(0);
    return;
  }
  out[0] = r / cover;
  out[1] = g / cover;
  out[2] = b / cover;
  out[3] = a / cover;
  out[4] = cover / total;
}

/** Tamaño de la zona que cubre un parche (en el formato 2, la mitad de su alto). */
export function patchArea(patch: { width: number; height: number }, format: RetouchFormat): { width: number; height: number } {
  return format === 2 ? { width: patch.width, height: Math.floor(patch.height / 2) } : { width: patch.width, height: patch.height };
}

/**
 * Pone el parche sobre una copia de la imagen (el original leído a cualquier tamaño). Si el
 * parche es mucho mayor que su sitio, se promedia por cajas para no perder suavidad.
 */
export function compositePatch(source: RGBAImage, patch: RGBAImage, rect: CropRect, format: RetouchFormat = 1): RGBAImage {
  const out = new Uint8ClampedArray(source.data);
  const { width: W, height: H } = source;
  const area = patchArea(patch, format);
  const left = Math.max(0, Math.floor(rect.x * W));
  const top = Math.max(0, Math.floor(rect.y * H));
  const right = Math.min(W, Math.ceil((rect.x + rect.width) * W));
  const bottom = Math.min(H, Math.ceil((rect.y + rect.height) * H));
  // Píxeles del parche por píxel de la imagen.
  const scaleX = area.width / (rect.width * W);
  const scaleY = area.height / (rect.height * H);
  const useBox = scaleX > 1.5 || scaleY > 1.5;
  const sample = new Float64Array(5);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      // Centro del píxel en coordenadas del parche.
      const px = ((x + 0.5) / W - rect.x) * (area.width / rect.width);
      const py = ((y + 0.5) / H - rect.y) * (area.height / rect.height);
      if (px < 0 || py < 0 || px > area.width || py > area.height) continue;
      const i = (y * W + x) * 4;
      if (format === 2) {
        if (useBox) layeredSample(patch, area.height, px - scaleX / 2, py - scaleY / 2, px + scaleX / 2, py + scaleY / 2, true, sample);
        else layeredSample(patch, area.height, px, py, 0, 0, false, sample);
        const cover = sample[4] as number;
        if (cover <= 0) continue;
        // Mezcla con alfa premultiplicado: el alfa del parche sustituye al del original.
        const baseAlpha = out[i + 3] as number;
        const patchAlpha = sample[3] as number;
        const alpha = baseAlpha * (1 - cover) + patchAlpha * cover;
        if (alpha < 0.5) {
          out[i] = 0;
          out[i + 1] = 0;
          out[i + 2] = 0;
          out[i + 3] = 0;
          continue;
        }
        for (let ch = 0; ch < 3; ch += 1) {
          const premultiplied = (out[i + ch] as number) * baseAlpha * (1 - cover) + (sample[ch] as number) * cover;
          out[i + ch] = premultiplied / alpha;
        }
        out[i + 3] = alpha;
        continue;
      }
      if (useBox) boxSample(patch, px - scaleX / 2, py - scaleY / 2, px + scaleX / 2, py + scaleY / 2, sample);
      else bilinearSample(patch, px, py, sample);
      const alpha = (sample[3] as number) / 255;
      if (alpha <= 0) continue;
      for (let ch = 0; ch < 3; ch += 1) {
        out[i + ch] = (out[i + ch] as number) * (1 - alpha) + (sample[ch] as number) * alpha;
      }
      // Formato 1: el parche es opaco y la transparencia del original se conserva.
    }
  }
  return { width: W, height: H, data: out };
}

/** Rectángulo de la zona en fracciones de la imagen. */
function fractionRect(area: PixelRect, image: RGBAImage): CropRect {
  return {
    x: area.x / image.width,
    y: area.y / image.height,
    width: area.width / image.width,
    height: area.height / image.height,
  };
}

/**
 * Formato 1 (lo usan las pruebas de la Etapa 5): saca el parche de la zona `area` (en píxeles de
 * `result`): opaco donde el resultado difiere del original, transparente donde es igual.
 */
export function extractPatch(original: RGBAImage, result: RGBAImage, area: PixelRect): { patch: RGBAImage; rect: CropRect; changed: number } {
  const data = new Uint8ClampedArray(area.width * area.height * 4);
  let changed = 0;
  for (let y = 0; y < area.height; y += 1) {
    for (let x = 0; x < area.width; x += 1) {
      const from = ((area.y + y) * original.width + area.x + x) * 4;
      const to = (y * area.width + x) * 4;
      let differs = false;
      for (let ch = 0; ch < 3; ch += 1) {
        const value = result.data[from + ch] as number;
        data[to + ch] = value;
        if (value !== original.data[from + ch]) differs = true;
      }
      if (differs) {
        data[to + 3] = 255;
        changed += 1;
      }
    }
  }
  return { patch: { width: area.width, height: area.height, data }, rect: fractionRect(area, original), changed };
}

/** Dos píxeles son el mismo; con alfa 0 el color no cuenta. */
function samePixel(a: Uint8ClampedArray, b: Uint8ClampedArray, i: number): boolean {
  const alpha = a[i + 3] as number;
  if (alpha !== b[i + 3]) return false;
  if (alpha === 0) return true;
  return a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2];
}

/**
 * Formato 2: saca el parche apilado de la zona `area` (en píxeles de `result`). Se ciñe a lo que
 * cambió (con un píxel de margen), así ocupa lo menos posible. Arriba, el píxel nuevo con su
 * alfa real; abajo, blanco donde cambió y negro donde no.
 */
export function extractLayeredPatch(original: RGBAImage, result: RGBAImage, area: PixelRect): { patch: RGBAImage; rect: CropRect; changed: number } {
  const W = original.width;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  let changed = 0;
  for (let y = area.y; y < area.y + area.height; y += 1) {
    for (let x = area.x; x < area.x + area.width; x += 1) {
      if (samePixel(original.data, result.data, (y * W + x) * 4)) continue;
      changed += 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const tight: PixelRect =
    changed === 0
      ? area
      : {
          x: Math.max(0, x0 - 1),
          y: Math.max(0, y0 - 1),
          width: Math.min(W, x1 + 2) - Math.max(0, x0 - 1),
          height: Math.min(original.height, y1 + 2) - Math.max(0, y0 - 1),
        };
  const { width, height } = tight;
  const data = new Uint8ClampedArray(width * height * 2 * 4);
  const lower = width * height * 4;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = ((tight.y + y) * W + tight.x + x) * 4;
      const to = (y * width + x) * 4;
      // La mitad de abajo es opaca: el PNG la guarda sin pérdida.
      data[lower + to + 3] = 255;
      if (samePixel(original.data, result.data, from)) continue;
      const alpha = result.data[from + 3] as number;
      if (alpha > 0) {
        data[to] = result.data[from] as number;
        data[to + 1] = result.data[from + 1] as number;
        data[to + 2] = result.data[from + 2] as number;
        data[to + 3] = alpha;
      }
      data[lower + to] = 255;
      data[lower + to + 1] = 255;
      data[lower + to + 2] = 255;
    }
  }
  return { patch: { width, height: height * 2, data }, rect: fractionRect(tight, original), changed };
}

/** Rectángulo en fracciones a píxeles de una imagen de ese tamaño (hacia fuera). */
export function rectToPixels(rect: CropRect, width: number, height: number): PixelRect {
  const x = Math.max(0, Math.floor(rect.x * width));
  const y = Math.max(0, Math.floor(rect.y * height));
  const right = Math.min(width, Math.ceil((rect.x + rect.width) * width - 1e-9));
  const bottom = Math.min(height, Math.ceil((rect.y + rect.height) * height - 1e-9));
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}
