// Dibujo de los clips de imagen y video (mejora, bloque 2): encuadre con recorte, fondo
// desenfocado y ajustes o croma por fotograma. Lo usan el editor, la vista previa, la
// presentación y la exportación (todos pasan por `ImageBox._render`), así que se ve igual.
import type { ClipLook } from '../core/document/model';
import { gaussianBlur } from '../core/photo/blur';
import type { CropRect } from '../core/photo/types';
import { applyLook, lookKey } from '../core/video/look';
import { imageRects, type DrawRects } from './geometry';

/** Lado mayor de la copia pequeña que se desenfoca para el fondo (barata en cada fotograma). */
const BLUR_SIDE = 72;
const BLUR_SIGMA = 2.6;
/** Lado máximo al aplicar ajustes a un fotograma: más no se notaría y cuesta. */
const LOOK_MAX_SIDE = 2560;

type Box = { width: number; height: number };

/** Qué parte del archivo va en qué parte de la caja, con el recorte del encuadre. */
export function framedRects(fit: 'cover' | 'contain', image: Box, box: Box, crop: CropRect | null): DrawRects {
  if (!crop) return imageRects(fit, image, box);
  const region = { x: crop.x * image.width, y: crop.y * image.height, width: Math.max(1, crop.width * image.width), height: Math.max(1, crop.height * image.height) };
  const rects = imageRects(fit, region, box);
  return { ...rects, sx: rects.sx + region.x, sy: rects.sy + region.y };
}

const ids = new WeakMap<object, number>();
let nextId = 1;

/** Clave del fotograma que hay ahora en una fuente (un <video> cambia con su `currentTime`). */
export function frameKey(source: CanvasImageSource): string {
  let id = ids.get(source);
  if (id === undefined) {
    id = nextId;
    nextId += 1;
    ids.set(source, id);
  }
  return typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement ? `${id}@${source.currentTime}` : String(id);
}

export interface DrawCache {
  canvas: HTMLCanvasElement | null;
  key: string;
}

export function newDrawCache(): DrawCache {
  return { canvas: null, key: '' };
}

function context2d(cache: DrawCache, width: number, height: number): CanvasRenderingContext2D | null {
  cache.canvas ??= document.createElement('canvas');
  if (cache.canvas.width !== width || cache.canvas.height !== height) {
    cache.canvas.width = width;
    cache.canvas.height = height;
  }
  return cache.canvas.getContext('2d', { willReadFrequently: true });
}

/**
 * Fondo desenfocado: el mismo fotograma, muy reducido, desenfocado y estirado hasta cubrir la caja.
 * La reducción y el desenfoque son siempre los mismos, así que no depende de la pantalla.
 */
export function drawBlurredFill(ctx: CanvasRenderingContext2D, source: CanvasImageSource, image: Box, crop: CropRect | null, box: Box, cache: DrawCache): void {
  const region = crop
    ? { x: crop.x * image.width, y: crop.y * image.height, width: crop.width * image.width, height: crop.height * image.height }
    : { x: 0, y: 0, width: image.width, height: image.height };
  const scale = BLUR_SIDE / Math.max(region.width, region.height, 1);
  const width = Math.max(1, Math.round(region.width * scale));
  const height = Math.max(1, Math.round(region.height * scale));
  const key = `${frameKey(source)}|${width}x${height}|${region.x},${region.y},${region.width},${region.height}`;
  if (cache.key !== key) {
    const small = context2d(cache, width, height);
    if (!small) return;
    small.clearRect(0, 0, width, height);
    small.imageSmoothingQuality = 'high';
    small.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, width, height);
    const pixels = small.getImageData(0, 0, width, height);
    pixels.data.set(gaussianBlur(pixels.data, width, height, BLUR_SIGMA));
    small.putImageData(pixels, 0, 0);
    cache.key = key;
  }
  if (!cache.canvas) return;
  const rects = imageRects('cover', { width, height }, box);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cache.canvas, rects.sx, rects.sy, rects.sw, rects.sh, rects.dx, rects.dy, rects.dw, rects.dh);
  ctx.restore();
}

/** Escala de la caja en píxeles reales del lienzo donde se dibuja. */
function deviceScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.max(1e-3, Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)));
}

/**
 * Dibuja la parte del archivo aplicando el croma y los ajustes del clip. Se procesa a la medida
 * en que se verá (como mucho la del archivo) y se guarda hasta que cambie el fotograma.
 */
export function drawWithLook(ctx: CanvasRenderingContext2D, source: CanvasImageSource, rects: DrawRects, look: ClipLook, cache: DrawCache): void {
  const scale = deviceScale(ctx);
  const cap = LOOK_MAX_SIDE / Math.max(rects.sw, rects.sh, 1);
  const width = Math.max(1, Math.round(Math.min(rects.sw * Math.min(1, cap), rects.dw * scale)));
  const height = Math.max(1, Math.round(Math.min(rects.sh * Math.min(1, cap), rects.dh * scale)));
  const key = `${frameKey(source)}|${lookKey(look)}|${width}x${height}|${rects.sx},${rects.sy},${rects.sw},${rects.sh}`;
  if (cache.key !== key) {
    const work = context2d(cache, width, height);
    if (!work) return;
    work.clearRect(0, 0, width, height);
    work.imageSmoothingQuality = 'high';
    work.drawImage(source, rects.sx, rects.sy, rects.sw, rects.sh, 0, 0, width, height);
    const pixels = work.getImageData(0, 0, width, height);
    const result = applyLook({ width, height, data: pixels.data }, look);
    if (result.data !== pixels.data) pixels.data.set(result.data);
    work.putImageData(pixels, 0, 0);
    cache.key = key;
  }
  if (cache.canvas) ctx.drawImage(cache.canvas, 0, 0, width, height, rects.dx, rects.dy, rects.dw, rects.dh);
}
