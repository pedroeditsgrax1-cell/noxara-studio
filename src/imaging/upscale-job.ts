// Trabajos de «Mejorar y ampliar» dentro del Worker de imagen: ampliación tradicional y la
// composición del original con lo eliminado. Leen el archivo entero (sin reducir).
import { compositePatch } from '../core/retouch/patch';
import { renderPlan } from '../core/upscale/render';
import { ResampleCancelled, type ResampleHooks } from '../core/upscale/resample';
import { encodePng, readPixels } from './pixels';
import type { ComposeRequest, ImageReply, UpscaleRequest } from './protocol';

/** Sin tope: el límite de tamaño ya se comprobó antes de pedir el trabajo. */
const WHOLE = Number.POSITIVE_INFINITY;
/** Los parches se guardaron a su tamaño de trabajo: se leen tal cual. */
const PATCH_SIDE = 16_384;

export async function runUpscale(request: UpscaleRequest, hooks: ResampleHooks): Promise<Omit<ImageReply, 'type' | 'id'>> {
  const t0 = performance.now();
  const source = await readPixels({ blob: request.source }, WHOLE);
  hooks.onProgress?.(0.05);
  const t1 = performance.now();
  const image = await renderPlan(source, request.plan, request.method, {
    ...hooks,
    onProgress: (value) => hooks.onProgress?.(0.05 + value * 0.8),
  });
  const t2 = performance.now();
  if (hooks.isCancelled?.()) throw new ResampleCancelled();
  hooks.onProgress?.(0.88);
  const blob = await encodePng(image);
  hooks.onProgress?.(1);
  const t3 = performance.now();
  return { blob, width: image.width, height: image.height, timings: { decode: t1 - t0, resample: t2 - t1, encode: t3 - t2 } };
}

export async function runCompose(request: ComposeRequest): Promise<Omit<ImageReply, 'type' | 'id'>> {
  const t0 = performance.now();
  const source = await readPixels({ blob: request.source }, WHOLE);
  const patch = await readPixels({ blob: request.patch.blob }, PATCH_SIDE);
  const t1 = performance.now();
  const composed = compositePatch(source, patch, request.patch.rect, request.patch.format);
  const blob = await encodePng(composed);
  return { blob, width: composed.width, height: composed.height, timings: { decode: t1 - t0, resample: 0, encode: performance.now() - t1 } };
}
