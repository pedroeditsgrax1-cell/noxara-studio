// Contorno de sticker (versión 1.2.2): alrededor de una imagen recortada (fondo quitado o PNG
// transparente) se agrega un borde blanco y, si se pide, una línea fina por donde cortar.
// El resultado es una imagen nueva en la Biblioteca; la foto original no se toca.
import type { DocumentObject, ImageObject, NoxaraDocument } from '../../core/document/model';
import { DESIGN_DEFAULTS } from '../../core/document/defaults';
import { prepareAsset } from '../library/prepare';
import { mutate } from '../../state/data';
import { addAssets, getAsset } from '../../storage/assets';

/** Píxeles del lado mayor al dibujar la imagen para el sticker. */
const WORK_SIDE = 1600;
/** Direcciones al engrosar la silueta: más, más redondo. */
const STEPS = 48;

export type StickerBorder = 'fino' | 'medio' | 'grueso';
/** Grosor del borde blanco como fracción del lado mayor. */
export const BORDER_RATIO: Record<StickerBorder, number> = { fino: 0.025, medio: 0.045, grueso: 0.07 };

export interface StickerOptions {
  border: StickerBorder;
  /** Línea fina por fuera del borde para cortar (con tijera o con máquina). */
  cutLine: boolean;
  color: string;
  lineColor: string;
}

export const STICKER_DEFAULTS: StickerOptions = {
  border: 'medio',
  cutLine: true,
  color: DESIGN_DEFAULTS.white,
  lineColor: DESIGN_DEFAULTS.ink,
};

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

/** La imagen tal como se ve en el diseño (con su máscara y retoques), sobre fondo transparente. */
async function renderAlone(doc: NoxaraDocument, object: ImageObject): Promise<ImageBitmap> {
  const { renderPageBlob } = await import('../../editor-engine');
  const scale = WORK_SIDE / Math.max(object.width, object.height);
  const alone = { ...object, x: 0, y: 0, rotation: 0, opacity: 1, shadow: null } as DocumentObject;
  const temp: NoxaraDocument = {
    ...doc,
    width: object.width,
    height: object.height,
    pages: [{ id: 'sticker', name: 'sticker', background: { type: 'solid', color: DESIGN_DEFAULTS.white }, objects: [alone], guides: [], transition: { type: 'none', duration: 0 }, notes: '' }],
  } as NoxaraDocument;
  const blob = await renderPageBlob(temp, temp.pages[0]!, loadAsset, { scale, type: 'image/png', bare: true, paper: null });
  return createImageBitmap(blob);
}

function silhouette(source: CanvasImageSource, width: number, height: number, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  return canvas;
}

/** Engrosa una silueta `radius` píxeles dibujándola corrida en círculo (y por dentro). */
function grow(target: CanvasRenderingContext2D, shape: HTMLCanvasElement, cx: number, cy: number, radius: number): void {
  const rings = Math.max(1, Math.ceil(radius / 6));
  for (let ring = 1; ring <= rings; ring++) {
    const r = (radius * ring) / rings;
    for (let step = 0; step < STEPS; step++) {
      const angle = (step / STEPS) * Math.PI * 2;
      target.drawImage(shape, cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
  }
  target.drawImage(shape, cx, cy);
}

/** Deja los bordes semitransparentes del engrosado bien definidos (corte limpio). */
function harden(context: CanvasRenderingContext2D, width: number, height: number): void {
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  for (let index = 3; index < data.length; index += 4) data[index] = (data[index] as number) >= 96 ? 255 : 0;
  context.putImageData(image, 0, 0);
}

export interface StickerResult {
  blob: Blob;
  /** Cuánto crece la imagen por cada lado, en fracción de su ancho y alto originales. */
  growX: number;
  growY: number;
}

export async function makeStickerImage(doc: NoxaraDocument, object: ImageObject, options: StickerOptions): Promise<StickerResult> {
  const bitmap = await renderAlone(doc, object);
  const { width, height } = bitmap;
  const border = Math.max(2, Math.round(Math.max(width, height) * BORDER_RATIO[options.border]));
  const lineWidth = options.cutLine ? Math.max(2, Math.round(border * 0.12)) : 0;
  const pad = border + lineWidth + 2;
  const outWidth = width + 2 * pad;
  const outHeight = height + 2 * pad;
  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const context = canvas.getContext('2d')!;

  // 1. La silueta engrosada (borde y, si se pide, línea), con orilla limpia.
  const base = silhouette(bitmap, width, height, options.cutLine ? options.lineColor : options.color);
  grow(context, base, pad, pad, border + lineWidth);
  harden(context, outWidth, outHeight);
  if (options.cutLine) {
    const inner = document.createElement('canvas');
    inner.width = outWidth;
    inner.height = outHeight;
    const innerContext = inner.getContext('2d')!;
    grow(innerContext, silhouette(bitmap, width, height, options.color), pad, pad, border);
    harden(innerContext, outWidth, outHeight);
    context.drawImage(inner, 0, 0);
  }
  // 2. La imagen encima.
  context.drawImage(bitmap, pad, pad);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('sticker');
  return { blob, growX: pad / width, growY: pad / height };
}

/** Crea el sticker, lo guarda en la Biblioteca y devuelve cómo cambiar el objeto. */
export async function applySticker(doc: NoxaraDocument, object: ImageObject, options: StickerOptions): Promise<Partial<ImageObject>> {
  const { blob, growX, growY } = await makeStickerImage(doc, object, options);
  const name = `${object.name || 'Imagen'} (sticker)`;
  const asset = await prepareAsset(new File([blob], `${name}.png`, { type: 'image/png' }));
  await mutate(() => addAssets([asset]));
  const dx = object.width * growX;
  const dy = object.height * growY;
  return {
    src: `asset:${asset.id}`,
    edit: null,
    fit: 'contain',
    x: object.x - dx,
    y: object.y - dy,
    width: object.width + 2 * dx,
    height: object.height + 2 * dy,
    name,
  };
}
