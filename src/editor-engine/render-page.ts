// Dibuja una página a su tamaño real, fuera de la pantalla, y la entrega como PNG.
// No copia el lienzo del editor: ese depende del zoom y usa imágenes reducidas.
// Las fotos editadas se procesan desde el original, en un Worker, con avance y cancelación.
import { Group, StaticCanvas, type FabricObject } from 'fabric';
import { pageImageUses, type NoxaraDocument, type Page } from '../core/document/model';
import { NoxaraError } from '../core/errors';
import { imageKey } from '../core/photo/keys';
import { effectiveEdit } from '../core/photo/types';
import { createNode, type ConvertContext } from './convert';
import { loadFonts } from './fonts';
import { ImageStore } from './image-store';
import { paintPage, type PageLook } from './stage-canvas';
import { PosterProvider, VideoBox, VideoStore } from './video-store';

/** Lado máximo que un navegador admite en un lienzo. */
const MAX_BITMAP_SIDE = 16384;
/** Lado máximo al que se procesa una foto editada: cuida la memoria de equipos modestos. */
const EDIT_EXPORT_CAP = 6000;

export class PageCanvas extends StaticCanvas {
  look: PageLook | null = null;

  override _renderBackground(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    // A otra escala (PDF, presentación, PNG 2x) el fondo se dibuja con la misma transformación.
    ctx.save();
    ctx.transform(...this.viewportTransform);
    paintPage(ctx, this.look, this.getZoom());
    ctx.restore();
  }
}

/** La caché de Fabric reduce los objetos grandes: al exportar se dibuja todo directo. */
export function drawDirectly(node: FabricObject): void {
  node.objectCaching = false;
  if (node instanceof Group) node.getObjects().forEach(drawDirectly);
}

/** Vídeos de un nodo y sus grupos que se quedaron sin imagen. */
export function videoNodes(node: FabricObject): VideoBox[] {
  if (node instanceof VideoBox) return [node];
  if (node instanceof Group) return node.getObjects().flatMap(videoNodes);
  return [];
}

export type BlobType = 'image/png' | 'image/jpeg' | 'image/webp';

export function canvasToBlob(element: HTMLCanvasElement, type: BlobType, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    element.toBlob((blob) => (blob && blob.type === type ? resolve(blob) : reject(new NoxaraError('export-failed'))), type, quality);
  });
}

export interface RenderOptions {
  /** De 0 a 1, según avanzan las fotos editadas. */
  onProgress?: (value: number) => void;
  signal?: AbortSignal;
  /**
   * Escala sobre el tamaño en píxeles del documento (Etapa 8): PDF a otros ppp, PNG 2x o la
   * presentación a la medida de la pantalla. Por omisión, 1 (tamaño real).
   */
  scale?: number;
  /** Medidas exactas en píxeles (Etapa 10): mandan sobre `scale` y pueden estirar el diseño. */
  width?: number;
  height?: number;
  /** Sin el fondo de la página (Etapa 10): transparente, o el color de `paper`. */
  bare?: boolean;
  /** Papel bajo la página: por omisión blanco; `null`, nada. El JPG lo usa para lo transparente. */
  paper?: string | null;
  /** Lado máximo de las fotos (la muestra para estimar el peso no necesita más). */
  imageSide?: number;
}

export interface BlobOptions extends RenderOptions {
  type?: BlobType;
  /** JPEG y WebP, de 0 a 1 (en WebP, 1 es sin pérdida). */
  quality?: number;
}

/** ¿Hay fotos editadas? Entonces exportar tarda y merece mostrar el avance. */
export function pageHasEdits(page: Page): boolean {
  return pageImageUses(page).some((use) => effectiveEdit(use.edit) !== null);
}

export function renderPagePng(
  doc: NoxaraDocument,
  page: Page,
  loadAsset: (assetId: string) => Promise<Blob | undefined>,
  options: RenderOptions = {},
): Promise<Blob> {
  return withRenderedPage(doc, page, loadAsset, options, (element) => canvasToBlob(element, 'image/png'));
}

/** La página como PNG o JPEG, a la escala pedida. */
export function renderPageBlob(
  doc: NoxaraDocument,
  page: Page,
  loadAsset: (assetId: string) => Promise<Blob | undefined>,
  options: BlobOptions = {},
): Promise<Blob> {
  return withRenderedPage(doc, page, loadAsset, options, (element) => canvasToBlob(element, options.type ?? 'image/png', options.quality));
}

/** Los píxeles RGBA de la página, a la escala pedida (para el PDF sin pérdida). */
export function renderPagePixels(
  doc: NoxaraDocument,
  page: Page,
  loadAsset: (assetId: string) => Promise<Blob | undefined>,
  options: RenderOptions = {},
): Promise<ImageData> {
  return withRenderedPage(doc, page, loadAsset, options, async (element) => {
    const context = element.getContext('2d', { willReadFrequently: true });
    if (!context) throw new NoxaraError('export-failed');
    return context.getImageData(0, 0, element.width, element.height);
  });
}

async function withRenderedPage<Result>(
  doc: NoxaraDocument,
  page: Page,
  loadAsset: (assetId: string) => Promise<Blob | undefined>,
  options: RenderOptions,
  consume: (element: HTMLCanvasElement) => Promise<Result>,
): Promise<Result> {
  const outWidth = Math.max(1, Math.round(options.width ?? doc.width * (options.scale ?? 1)));
  const outHeight = Math.max(1, Math.round(options.height ?? doc.height * (options.scale ?? 1)));
  const scaleX = outWidth / doc.width;
  const scaleY = outHeight / doc.height;
  const scale = Math.max(scaleX, scaleY);
  const uses = pageImageUses(page);
  const edited = new Set(uses.filter((use) => effectiveEdit(use.edit)).map((use) => imageKey(use.src, use.edit)));
  const progress = new Map<string, number>();
  const report = () => {
    if (edited.size === 0) return;
    let sum = 0;
    for (const value of progress.values()) sum += value;
    options.onProgress?.(sum / edited.size);
  };
  const images = new ImageStore(loadAsset, {
    maxSide: Math.min(MAX_BITMAP_SIDE, options.imageSide ?? MAX_BITMAP_SIDE),
    svgSide: Math.max(1, Math.round(Math.max(doc.width, doc.height) * scale)),
    editCap: Math.min(EDIT_EXPORT_CAP, Math.max(512, options.imageSide ?? EDIT_EXPORT_CAP)),
    onProgress: (key, value) => {
      progress.set(key, value);
      report();
    },
  });
  // Los vídeos van con el fotograma del primer instante que se ve (Etapa 9).
  const videos = new VideoStore(loadAsset);
  const posters = new PosterProvider(videos, () => undefined);
  const cancel = () => {
    images.dispose();
    videos.dispose();
  };
  options.signal?.addEventListener('abort', cancel);
  const canvas = new PageCanvas(document.createElement('canvas'), {
    width: outWidth,
    height: outHeight,
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  if (scaleX === scaleY) {
    if (scaleX !== 1) canvas.setZoom(scaleX);
  } else {
    canvas.setViewportTransform([scaleX, 0, 0, scaleY, 0, 0]);
  }
  const stopIfCancelled = () => {
    if (options.signal?.aborted) throw new NoxaraError('export-cancelled');
  };
  try {
    await loadFonts(page.objects, loadAsset);
    stopIfCancelled();
    const decoded = await Promise.all(uses.map((use) => images.getFor(use.src, use.edit)));
    stopIfCancelled();
    if (decoded.includes(null)) throw new NoxaraError('noxara-missing-asset');
    const background = page.background.type === 'image' ? await images.getFor(page.background.src, page.background.edit) : null;
    canvas.look = {
      width: doc.width,
      height: doc.height,
      background: page.background,
      image: background,
      ...(options.bare ? { bare: true } : {}),
      ...(options.paper !== undefined ? { paper: options.paper } : {}),
    };

    const context: ConvertContext = { images, readOnly: true, onImageReady: () => undefined, videos: posters };
    const nodes = page.objects.map((model) => createNode(model, context));
    nodes.forEach(drawDirectly);
    // Las imágenes ya están listas y llegan a sus nodos en esta espera.
    await Promise.all(uses.map((use) => images.getFor(use.src, use.edit)));
    await posters.ready();
    stopIfCancelled();
    if (nodes.flatMap(videoNodes).some((node) => !node.preview)) throw new NoxaraError('video-unreadable');

    canvas.add(...nodes);
    canvas.renderAll();
    return await consume(canvas.getElement());
  } finally {
    options.signal?.removeEventListener('abort', cancel);
    images.dispose();
    videos.dispose();
    await canvas.dispose();
  }
}
