// Croma y ajustes de color de un clip de video (mejora, bloque 2). Puro: el motor lo aplica a cada
// fotograma (vista previa, presentación y exportación) con los mismos números que la edición de
// fotos (`core/photo/pipeline.ts`), así que se ve igual en todas partes.
import type { ChromaKey, ClipLook } from '../document/model';
import { processImage, type RGBAImage } from '../photo/pipeline';
import { hasTones, neutralAdjustments, neutralEdit } from '../photo/types';

/** Verde de fondo habitual de los telones de croma. Es contenido del video, no de la interfaz. */
export const DEFAULT_KEY_COLOR = '#00B140';

export function defaultChroma(): ChromaKey {
  return { color: DEFAULT_KEY_COLOR, similarity: 40, smoothness: 12, spill: 40 };
}

export function neutralLook(): ClipLook {
  return { adjust: neutralAdjustments(), filter: null, chroma: null };
}

export function lookIsNeutral(look: ClipLook | null | undefined): boolean {
  if (!look) return true;
  return !hasTones(look.adjust) && (look.filter === null || look.filter.amount === 0) && look.chroma === null;
}

/** Lo que de verdad se aplica: `null` si no cambia nada. */
export function effectiveLook(look: ClipLook | null | undefined): ClipLook | null {
  return look && !lookIsNeutral(look) ? look : null;
}

export function parseHexColor(color: string): [number, number, number] {
  const hex = color.length === 4 || color.length === 5 ? [...color.slice(1, 4)].map((digit) => digit + digit).join('') : color.slice(1, 7);
  const value = Number.parseInt(hex.padEnd(6, '0'), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Crominancia (Cb, Cr) de BT.601, de −0,5 a 0,5: el color sin su luz. */
function chromaOf(r: number, g: number, b: number): [number, number] {
  return [(-0.168736 * r - 0.331264 * g + 0.5 * b) / 255, (0.5 * r - 0.418688 * g - 0.081312 * b) / 255];
}

/** Distancia de crominancia que corresponde a «parecido» 100 y anchura del borde suave 100. */
export const CHROMA_RANGE = 0.35;
export const CHROMA_SOFT_RANGE = 0.25;

/** Ancho, en píxeles, del anillo junto a lo recortado donde se quita todo el reflejo del fondo. */
export const DESPILL_RING = 2;

/** Baja el canal dominante del fondo hasta el mayor de los otros dos, con la fuerza dada (0–1). */
function despill(data: Uint8ClampedArray, i: number, dominant: number, strength: number): void {
  if (strength <= 0) return;
  const a = data[i + ((dominant + 1) % 3)] as number;
  const b = data[i + ((dominant + 2) % 3)] as number;
  const limit = a > b ? a : b;
  const value = data[i + dominant] as number;
  if (value > limit) data[i + dominant] = value - (value - limit) * strength;
}

/**
 * Píxeles a `radius` o menos de uno recortado (del todo o en parte): dilatación separable de la
 * máscara, primero en horizontal y luego en vertical.
 */
function nearCut(cut: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const row = new Uint8Array(cut.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = Math.max(0, x - radius);
      const to = Math.min(width - 1, x + radius);
      for (let k = from; k <= to; k += 1) {
        if (cut[y * width + k]) {
          row[y * width + x] = 1;
          break;
        }
      }
    }
  }
  const out = new Uint8Array(cut.length);
  for (let y = 0; y < height; y += 1) {
    const from = Math.max(0, y - radius);
    const to = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x += 1) {
      for (let k = from; k <= to; k += 1) {
        if (row[k * width + x]) {
          out[y * width + x] = 1;
          break;
        }
      }
    }
  }
  return out;
}

/**
 * Croma: baja el alfa de lo que se parece al color de fondo (por crominancia, así las sombras del
 * telón también se van) con un borde suave, y quita el reflejo del fondo en lo que se queda.
 * Cambia los píxeles en su sitio.
 *
 * Borde (mejora, bloque 3): un píxel del borde es una mezcla del sujeto y del telón. Si se deja
 * su color, queda un filo verdoso alrededor de lo recortado. Por eso: (1) en lo semitransparente
 * se descuenta el color del fondo según lo que se quita (`(C − (1 − a)·K) / a`) y se quita todo el
 * reflejo; (2) con `width`, en un anillo de `DESPILL_RING` píxeles alrededor de lo recortado
 * también se quita todo el reflejo, aunque el píxel se quede entero. Lo de dentro usa la fuerza
 * elegida («Quitar reflejo»).
 */
export function applyChroma(data: Uint8ClampedArray, chroma: ChromaKey, width = 0): void {
  const key = parseHexColor(chroma.color);
  const [kcb, kcr] = chromaOf(key[0], key[1], key[2]);
  const threshold = (chroma.similarity / 100) * CHROMA_RANGE;
  const band = (chroma.smoothness / 100) * CHROMA_SOFT_RANGE;
  const spill = chroma.spill / 100;
  // Canal que domina el color de fondo (verde en un telón verde, azul en uno azul).
  const dominant = key[1] >= key[0] && key[1] >= key[2] ? 1 : key[2] >= key[0] ? 2 : 0;
  const count = data.length / 4;
  const height = width > 0 ? Math.floor(count / width) : 0;
  const ring = width > 0 && width * height === count;
  // 1: recortado del todo o en parte (o ya transparente); 0: se queda entero.
  const cut = new Uint8Array(count);
  for (let p = 0, i = 0; p < count; p += 1, i += 4) {
    const alpha = data[i + 3] as number;
    if (alpha === 0) {
      cut[p] = 1;
      continue;
    }
    const r = data[i] as number;
    const g = data[i + 1] as number;
    const b = data[i + 2] as number;
    const [cb, cr] = chromaOf(r, g, b);
    const distance = Math.hypot(cb - kcb, cr - kcr);
    const keep = distance <= threshold ? 0 : band <= 0 || distance >= threshold + band ? 1 : (distance - threshold) / band;
    if (keep >= 1) continue;
    cut[p] = 1;
    data[i + 3] = alpha * keep;
    if (keep <= 0) continue;
    // Descontar el telón de la mezcla y quitar el reflejo que quede.
    for (let c = 0; c < 3; c += 1) data[i + c] = ((data[i + c] as number) - (1 - keep) * (key[c] as number)) / keep;
    despill(data, i, dominant, 1);
  }
  const near = ring ? nearCut(cut, width, height, DESPILL_RING) : null;
  for (let p = 0, i = 0; p < count; p += 1, i += 4) {
    if (cut[p] || (data[i + 3] as number) === 0) continue;
    despill(data, i, dominant, near && near[p] ? 1 : spill);
  }
}

/** Aplica el croma y luego la luz, el color y el filtro, como en una foto. Devuelve una imagen nueva o la misma. */
export function applyLook(image: RGBAImage, look: ClipLook): RGBAImage {
  if (look.chroma) applyChroma(image.data, look.chroma, image.width);
  if (!hasTones(look.adjust) && (look.filter === null || look.filter.amount === 0)) return image;
  return processImage(image, null, { ...neutralEdit(), adjust: look.adjust, filter: look.filter });
}

export function lookKey(look: ClipLook | null): string {
  return look ? JSON.stringify(look) : '';
}
