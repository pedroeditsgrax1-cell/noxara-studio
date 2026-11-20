// Aplica un plan con un método clásico: remuestrea la zona pedida y, al ajustar, la coloca
// sobre el relleno. Es la ampliación tradicional completa (sin IA).
import type { RGBAImage } from '../photo/pipeline';
import { cropPixels } from './crop';
import type { ResampleMethod } from './kernels';
import type { UpscalePlan } from './plan';
import { resample, type ResampleHooks } from './resample';

/** Pone `image` en `place` sobre un lienzo del color de relleno. */
export function composeOnFill(width: number, height: number, fill: readonly [number, number, number, number], image: RGBAImage, place: { x: number; y: number }): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  if (fill[3] !== 0 || fill[0] !== 0 || fill[1] !== 0 || fill[2] !== 0) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = fill[3];
    }
  }
  const opaqueFill = fill[3] === 255;
  for (let y = 0; y < image.height; y += 1) {
    const ty = place.y + y;
    if (ty < 0 || ty >= height) continue;
    for (let x = 0; x < image.width; x += 1) {
      const tx = place.x + x;
      if (tx < 0 || tx >= width) continue;
      const s = (y * image.width + x) * 4;
      const o = (ty * width + tx) * 4;
      const a = image.data[s + 3]!;
      if (a === 255 || !opaqueFill) {
        // Sin relleno opaco debajo se copia tal cual (la transparencia se conserva).
        data[o] = image.data[s]!;
        data[o + 1] = image.data[s + 1]!;
        data[o + 2] = image.data[s + 2]!;
        data[o + 3] = a;
        continue;
      }
      // Sobre un color opaco, una foto con transparencia se funde con él.
      const k = a / 255;
      data[o] = image.data[s]! * k + fill[0] * (1 - k);
      data[o + 1] = image.data[s + 1]! * k + fill[1] * (1 - k);
      data[o + 2] = image.data[s + 2]! * k + fill[2] * (1 - k);
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}

export async function renderPlan(original: RGBAImage, plan: UpscalePlan, method: ResampleMethod, hooks: ResampleHooks = {}): Promise<RGBAImage> {
  // El recorte va primero y es exacto: la zona recortada pasa a ser la imagen.
  const source = plan.crop ? cropPixels(original, plan.crop) : original;
  if (!plan.place) return resample(source, plan.src, plan.width, plan.height, method, hooks);
  const inner = await resample(source, plan.src, plan.place.width, plan.place.height, method, hooks);
  return composeOnFill(plan.width, plan.height, plan.fill, inner, plan.place);
}
