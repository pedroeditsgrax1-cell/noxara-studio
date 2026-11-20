// Desenfoque gaussiano aproximado con tres pasadas de caja en cada eje: el coste no depende
// del radio. Trabaja sobre RGBA premultiplicado para que lo transparente no oscurezca bordes.

/** Radios de las tres cajas que imitan un gaussiano de esa desviación. */
export function boxRadii(sigma: number): [number, number, number] {
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower -= 1;
  const upper = lower + 2;
  const m = Math.round((12 * sigma * sigma - 3 * lower * lower - 12 * lower - 9) / (-4 * lower - 4));
  const sizes = [0, 1, 2].map((index) => (index < m ? lower : upper));
  return sizes.map((size) => Math.max(0, (size - 1) / 2)) as [number, number, number];
}

function boxPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, width: number, height: number, radius: number, horizontal: boolean): void {
  if (radius <= 0) {
    dst.set(src);
    return;
  }
  const length = horizontal ? width : height;
  const lines = horizontal ? height : width;
  const step = horizontal ? 4 : width * 4;
  const span = radius * 2 + 1;
  for (let line = 0; line < lines; line += 1) {
    const start = horizontal ? line * width * 4 : line * 4;
    for (let channel = 0; channel < 4; channel += 1) {
      const base = start + channel;
      const last = base + (length - 1) * step;
      // Borde repetido: el primero y el último píxel se extienden.
      let sum = (radius + 1) * (src[base] as number);
      for (let i = 1; i <= radius; i += 1) sum += src[base + Math.min(i, length - 1) * step] as number;
      for (let i = 0; i < length; i += 1) {
        dst[base + i * step] = sum / span;
        const add = i + radius + 1;
        const remove = i - radius;
        sum += (add < length ? src[base + add * step] : src[last]) as number;
        sum -= (remove >= 0 ? src[base + remove * step] : src[base]) as number;
      }
    }
  }
}

function premultiply(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] as number;
    if (a === 255) continue;
    const k = a / 255;
    data[i] = (data[i] as number) * k;
    data[i + 1] = (data[i + 1] as number) * k;
    data[i + 2] = (data[i + 2] as number) * k;
  }
}

function unpremultiply(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] as number;
    if (a === 255 || a === 0) continue;
    const k = 255 / a;
    data[i] = (data[i] as number) * k;
    data[i + 1] = (data[i + 1] as number) * k;
    data[i + 2] = (data[i + 2] as number) * k;
  }
}

/** Devuelve una copia desenfocada. `sigma` en píxeles. */
export function gaussianBlur(data: Uint8ClampedArray, width: number, height: number, sigma: number): Uint8ClampedArray {
  const work = new Uint8ClampedArray(data);
  if (sigma <= 0) return work;
  premultiply(work);
  const temp = new Uint8ClampedArray(work.length);
  for (const radius of boxRadii(sigma)) {
    const r = Math.round(radius);
    boxPass(work, temp, width, height, r, true);
    boxPass(temp, work, width, height, r, false);
  }
  unpremultiply(work);
  return work;
}
