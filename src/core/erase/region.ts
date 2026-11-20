// Borrador de imagen (mejora, bloque 1): cuentas puras de los modos automático y
// semiautomático. Trabajan sobre la foto tal como la ve el Borrador (original con lo eliminado,
// sin geometría ni luz) a la medida de su capa, y devuelven cuánto se borra en cada píxel
// (0–255). Lo que se hace con eso (sumarlo a la capa o recuperar) lo decide `combineLayer`.
import type { RGBAImage } from '../photo/pipeline';

/** Un toque del pincel, en píxeles de la capa. */
export interface Dab {
  x: number;
  y: number;
  radius: number;
}

/** Distancia máxima de color (0–100) que se puede pedir como tolerancia. */
export const MAX_TOLERANCE = 100;

/**
 * Distancia de color de 0 a 100 entre dos píxeles. RGB ponderado por el rojo medio (aproxima lo
 * que ve el ojo sin pasar a Lab) y alfa: dos píxeles transparentes son iguales aunque su color
 * guardado sea distinto, y un píxel opaco y uno transparente son muy distintos.
 */
export function colorDistance(r1: number, g1: number, b1: number, a1: number, r2: number, g2: number, b2: number, a2: number): number {
  const alpha = Math.abs(a1 - a2) / 2.55;
  const visible = Math.min(a1, a2) / 255;
  if (visible <= 0) return alpha;
  const mean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const color = Math.sqrt((2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db) / 7.65;
  return Math.max(alpha, color * visible);
}

/** Color medio de los 3 × 3 píxeles alrededor de un punto: un grano de ruido no decide. */
export function sampleColor(image: RGBAImage, x: number, y: number): [number, number, number, number] {
  const cx = Math.min(image.width - 1, Math.max(0, Math.floor(x)));
  const cy = Math.min(image.height - 1, Math.max(0, Math.floor(y)));
  const sum = [0, 0, 0, 0];
  let count = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
      const i = (py * image.width + px) * 4;
      for (let ch = 0; ch < 4; ch += 1) sum[ch] = (sum[ch] as number) + (image.data[i + ch] as number);
      count += 1;
    }
  }
  return sum.map((value) => value / count) as [number, number, number, number];
}

/**
 * Cuánto se borra (0–1) un píxel a esa distancia de color con esa tolerancia. El paso es suave
 * (un cuarto de la tolerancia, mínimo 1,5): así el borde de la zona no sale dentado.
 */
export function softAmount(distance: number, tolerance: number): number {
  const feather = Math.max(1.5, tolerance * 0.25);
  return Math.min(1, Math.max(0, (tolerance + feather / 2 - distance) / feather));
}

/**
 * Automático por color: la zona de color parecido al del punto. `contiguous` la limita a lo que
 * está unido al punto (relleno por vecinos); si no, vale en toda la foto.
 */
export function colorRegion(image: RGBAImage, x: number, y: number, tolerance: number, contiguous: boolean): Uint8Array {
  const { width, height, data } = image;
  const out = new Uint8Array(width * height);
  const [sr, sg, sb, sa] = sampleColor(image, x, y);
  const amountAt = (p: number) => {
    const i = p * 4;
    return softAmount(colorDistance(data[i] as number, data[i + 1] as number, data[i + 2] as number, data[i + 3] as number, sr, sg, sb, sa), tolerance);
  };
  if (!contiguous) {
    for (let p = 0; p < out.length; p += 1) out[p] = Math.round(amountAt(p) * 255);
    return antialias(out, width, height);
  }
  const start = Math.min(height - 1, Math.max(0, Math.floor(y))) * width + Math.min(width - 1, Math.max(0, Math.floor(x)));
  const seen = new Uint8Array(width * height);
  const stack = [start];
  seen[start] = 1;
  while (stack.length > 0) {
    const p = stack.pop() as number;
    const amount = amountAt(p);
    if (amount <= 0) continue;
    out[p] = Math.round(amount * 255);
    // Solo se sigue desde lo que está claramente dentro: el borde suave no se extiende solo.
    if (amount < 0.5) continue;
    const px = p % width;
    if (px > 0 && !seen[p - 1]) {
      seen[p - 1] = 1;
      stack.push(p - 1);
    }
    if (px < width - 1 && !seen[p + 1]) {
      seen[p + 1] = 1;
      stack.push(p + 1);
    }
    if (p >= width && !seen[p - width]) {
      seen[p - width] = 1;
      stack.push(p - width);
    }
    if (p < out.length - width && !seen[p + width]) {
      seen[p + width] = 1;
      stack.push(p + width);
    }
  }
  return antialias(out, width, height);
}

/**
 * Suaviza solo los bordes de la zona (media con sus cuatro vecinos, el centro pesa la mitad):
 * en una foto el contorno cambia de color en uno o dos píxeles y la zona saldría dentada.
 */
function antialias(values: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(values);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      const center = values[p] as number;
      const left = x > 0 ? (values[p - 1] as number) : center;
      const right = x < width - 1 ? (values[p + 1] as number) : center;
      const up = y > 0 ? (values[p - width] as number) : center;
      const down = y < height - 1 ? (values[p + width] as number) : center;
      if (left === center && right === center && up === center && down === center) continue;
      out[p] = Math.round((center * 4 + left + right + up + down) / 8);
    }
  }
  return out;
}

/** Peso del pincel a una distancia del centro: pleno hasta la dureza, luego baja a 0 en el borde. */
export function brushWeight(distance: number, radius: number, hardness: number): number {
  if (distance >= radius) return 0;
  const inner = Math.min(0.98, Math.max(0, hardness / 100)) * radius;
  return distance <= inner ? 1 : (radius - distance) / (radius - inner);
}

/**
 * Semiautomático: se pinta por encima y dentro del trazo solo se borra lo que se parece al color
 * que había bajo el centro del pincel al empezar. Mejora, bloque 4: además, solo lo que está unido
 * (por píxeles parecidos, dentro del trazo) a los centros de los toques que caen sobre ese color.
 * Así, aunque el pincel (o su centro) pise el otro lado del borde, ese lado no se borra: se borra
 * solo el lado parecido al color de donde se empezó. Después se corrige con el pincel.
 */
export function smartStroke(image: RGBAImage, dabs: readonly Dab[], hardness: number, tolerance: number): Uint8Array {
  const { width, height, data } = image;
  const out = new Uint8Array(width * height);
  const [first] = dabs;
  if (!first) return out;
  const [sr, sg, sb, sa] = sampleColor(image, first.x, first.y);
  // Caja del trazo: el resto de la foto no se mira.
  let bx0 = width;
  let by0 = height;
  let bx1 = -1;
  let by1 = -1;
  for (const dab of dabs) {
    bx0 = Math.min(bx0, Math.max(0, Math.floor(dab.x - dab.radius)));
    by0 = Math.min(by0, Math.max(0, Math.floor(dab.y - dab.radius)));
    bx1 = Math.max(bx1, Math.min(width - 1, Math.ceil(dab.x + dab.radius)));
    by1 = Math.max(by1, Math.min(height - 1, Math.ceil(dab.y + dab.radius)));
  }
  if (bx1 < bx0 || by1 < by0) return out;
  const boxWidth = bx1 - bx0 + 1;
  const boxHeight = by1 - by0 + 1;
  // Peso del pincel en cada píxel (el mayor de los toques que lo cubren).
  const weight = new Float32Array(boxWidth * boxHeight);
  for (const dab of dabs) {
    const x0 = Math.max(bx0, Math.floor(dab.x - dab.radius));
    const x1 = Math.min(bx1, Math.ceil(dab.x + dab.radius));
    const y0 = Math.max(by0, Math.floor(dab.y - dab.radius));
    const y1 = Math.min(by1, Math.ceil(dab.y + dab.radius));
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const value = brushWeight(Math.hypot(px + 0.5 - dab.x, py + 0.5 - dab.y), dab.radius, hardness);
        const b = (py - by0) * boxWidth + (px - bx0);
        if (value > (weight[b] as number)) weight[b] = value;
      }
    }
  }
  const similarAt = (px: number, py: number) => {
    const i = (py * width + px) * 4;
    return softAmount(colorDistance(data[i] as number, data[i + 1] as number, data[i + 2] as number, data[i + 3] as number, sr, sg, sb, sa), tolerance);
  };
  // Relleno desde los centros que caen sobre el color de partida, sin salir del trazo.
  const seen = new Uint8Array(boxWidth * boxHeight);
  const stack: number[] = [];
  for (const dab of dabs) {
    const px = Math.min(bx1, Math.max(bx0, Math.floor(dab.x)));
    const py = Math.min(by1, Math.max(by0, Math.floor(dab.y)));
    const b = (py - by0) * boxWidth + (px - bx0);
    if (!seen[b] && similarAt(px, py) >= 0.5) {
      seen[b] = 1;
      stack.push(b);
    }
  }
  while (stack.length > 0) {
    const b = stack.pop() as number;
    const w = weight[b] as number;
    if (w <= 0) continue;
    const px = (b % boxWidth) + bx0;
    const py = Math.floor(b / boxWidth) + by0;
    const similar = similarAt(px, py);
    if (similar <= 0) continue;
    const value = Math.round(w * similar * 255);
    const p = py * width + px;
    if (value > (out[p] as number)) out[p] = value;
    // Solo se sigue desde lo claramente parecido: el borde suave no se extiende solo.
    if (similar < 0.5) continue;
    const lx = b % boxWidth;
    if (lx > 0 && !seen[b - 1]) {
      seen[b - 1] = 1;
      stack.push(b - 1);
    }
    if (lx < boxWidth - 1 && !seen[b + 1]) {
      seen[b + 1] = 1;
      stack.push(b + 1);
    }
    if (b >= boxWidth && !seen[b - boxWidth]) {
      seen[b - boxWidth] = 1;
      stack.push(b - boxWidth);
    }
    if (b < weight.length - boxWidth && !seen[b + boxWidth]) {
      seen[b + boxWidth] = 1;
      stack.push(b + boxWidth);
    }
  }
  return out;
}

/**
 * Suma a la capa de lo borrado (255 = borrado): borrar se queda con el máximo; recuperar resta lo
 * pedido. Devuelve si algo cambió.
 */
export function combineLayer(layer: Uint8Array, amount: Uint8Array, restore: boolean): boolean {
  let changed = false;
  for (let p = 0; p < layer.length; p += 1) {
    const value = amount[p] as number;
    if (value === 0) continue;
    const current = layer[p] as number;
    const next = restore ? Math.round(current * (1 - value / 255)) : Math.max(current, value);
    if (next !== current) {
      layer[p] = next;
      changed = true;
    }
  }
  return changed;
}

/** La capa no tiene nada borrado (se guarda como `null`). */
export function isEmptyLayer(layer: Uint8Array): boolean {
  for (let p = 0; p < layer.length; p += 1) if ((layer[p] as number) > 0) return false;
  return true;
}

/** Cuánto de la capa está borrado (0–1), para avisos y pruebas. */
export function erasedShare(layer: Uint8Array): number {
  let sum = 0;
  for (let p = 0; p < layer.length; p += 1) sum += layer[p] as number;
  return layer.length === 0 ? 0 : sum / (255 * layer.length);
}
