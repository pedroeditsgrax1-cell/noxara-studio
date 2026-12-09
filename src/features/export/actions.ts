// Exportar páginas (Etapas 8 y 10): PNG, JPG o WebP de una página o un ZIP de varias, SVG vectorial
// y PDF con el tamaño real de cada página. Muestra el avance por página y se puede cancelar entre
// una y otra (y durante las fotos editadas, que son lo más lento).
import { NoxaraError } from '../../core/errors';
import type { NoxaraDocument, Page } from '../../core/document/model';
import {
  DEFAULT_JPEG_PAPER,
  ESTIMATE_SIDE,
  IMAGE_EXTENSION,
  IMAGE_MIME,
  encoderQuality,
  type ImageFormat,
  type SampleSize,
} from '../../core/export/image';
import { pageFileName, pagePoints, rasterPlan, scaleForResolution, type PdfResolution } from '../../core/export/plan';
import { PdfWriter, rgbaToRgb, type PdfImage } from '../../core/pdf/write';
import { t } from '../../i18n/es-MX';
import { NOXARA_EXTENSION, noxaraFileName } from '../../project-format/format';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { downloadBlob } from '../../ui/download';
import type { BlobOptions, SvgIssue } from '../../editor-engine';

export type PdfCompression = 'jpeg' | 'lossless';

/** Medidas de cada imagen: una escala o un ancho y alto exactos. */
export type ImageSize = { scale: number } | { width: number; height: number };

export interface ImageRequest {
  format: ImageFormat;
  pages: readonly number[];
  size: ImageSize;
  /** JPG y WebP con pérdida, de 0.1 a 1. */
  quality?: number;
  /** Solo WebP. */
  lossless?: boolean;
  /** Sin el fondo de la página: transparente en PNG y WebP; en JPG, el color de `paper`. */
  transparent?: boolean;
  /** Color bajo lo transparente en JPG (que no admite transparencia). */
  paper?: string;
}

export interface PngRequest {
  format: 'png';
  pages: readonly number[];
  scale: number;
}

export interface SvgRequest {
  pages: readonly number[];
  transparent?: boolean;
}

export interface PdfRequest {
  format: 'pdf';
  pages: readonly number[];
  resolution: PdfResolution;
  compression: PdfCompression;
  /** Calidad del JPEG dentro del PDF (Etapa 10). Por omisión, `PDF_JPEG_QUALITY`. */
  quality?: number;
  /** Quién recibe el archivo (versión 1.2.2: el conector de IA). Por omisión, se descarga. */
  deliver?: (blob: Blob, fileName: string) => void;
}

/** Calidad del JPEG dentro del PDF: alta, sin artefactos visibles en texto. */
export const PDF_JPEG_QUALITY = 0.92;

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export function baseName(doc: NoxaraDocument): string {
  return noxaraFileName(doc.name).slice(0, -NOXARA_EXTENSION.length);
}

export interface Progress {
  signal: AbortSignal;
  /** Página que va (desde 1) y fracción de sus fotos editadas. */
  report: (current: number, photos: number) => void;
}

export function stopIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new NoxaraError('export-cancelled');
}

/** Ejecuta la exportación con el aviso de avance y cancelación; los errores se avisan. */
export async function tracked(total: number, work: (progress: Progress) => Promise<void>): Promise<boolean> {
  const controller = new AbortController();
  showTask(t.exporting.progress(1, total), t.exporting.cancel, () => controller.abort());
  try {
    await work({
      signal: controller.signal,
      report: (current, photos) =>
        updateTask(photos > 0 && photos < 1 ? t.exporting.progressPhoto(current, total, Math.round(photos * 100)) : t.exporting.progress(current, total)),
    });
    return true;
  } catch (error) {
    toastError(controller.signal.aborted ? new NoxaraError('export-cancelled') : error);
    return false;
  } finally {
    endTask();
  }
}

/** Opciones del dibujo de una página según el formato, el fondo y la calidad pedidos. */
export function blobOptions(request: Pick<ImageRequest, 'format' | 'quality' | 'lossless' | 'transparent' | 'paper'>): BlobOptions {
  const quality = encoderQuality(request.format, request.quality ?? 0.9, request.lossless === true);
  const base: BlobOptions = { type: IMAGE_MIME[request.format], ...(quality !== undefined ? { quality } : {}) };
  if (request.format === 'jpeg') return { ...base, paper: request.paper ?? DEFAULT_JPEG_PAPER, bare: request.transparent === true };
  return request.transparent ? { ...base, bare: true, paper: null } : base;
}

function sizeOptions(size: ImageSize): { scale?: number; width?: number; height?: number } {
  return 'scale' in size ? { scale: size.scale } : { width: size.width, height: size.height };
}

/** Empaqueta varias imágenes en un ZIP sin recomprimirlas (ya van comprimidas). */
async function zipFiles(files: readonly { name: string; blob: Blob }[], signal: AbortSignal): Promise<Blob> {
  const { zipSync } = await import('fflate');
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const file of files) entries[file.name] = [new Uint8Array(await file.blob.arrayBuffer()), { level: 0 }];
  stopIfCancelled(signal);
  return new Blob([zipSync(entries)], { type: 'application/zip' });
}

export async function exportImages(doc: NoxaraDocument, request: ImageRequest): Promise<boolean> {
  const indices = request.pages.filter((index) => doc.pages[index]);
  if (indices.length === 0) return false;
  const base = baseName(doc);
  const extension = IMAGE_EXTENSION[request.format];
  const options = { ...blobOptions(request), ...sizeOptions(request.size) };
  const files: { name: string; blob: Blob }[] = [];
  const done = await tracked(indices.length, async ({ signal, report }) => {
    const { renderPageBlob } = await import('../../editor-engine');
    for (const [position, index] of indices.entries()) {
      stopIfCancelled(signal);
      report(position + 1, 0);
      const page = doc.pages[index];
      if (!page) continue;
      const blob = await renderPageBlob(doc, page, loadAsset, { ...options, signal, onProgress: (value) => report(position + 1, value) });
      const name = doc.pages.length > 1 ? pageFileName(base, index, doc.pages.length, extension) : `${base}.${extension}`;
      files.push({ name, blob });
    }
    stopIfCancelled(signal);
    if (files.length === 1) {
      const [only] = files;
      if (only) downloadBlob(only.blob, only.name);
      return;
    }
    updateTask(t.exporting.packing);
    downloadBlob(await zipFiles(files, signal), `${base}-paginas.zip`);
  });
  if (done) toastSuccess(t.exporting.doneImages(request.format, files.length));
  return done;
}

/** «Exportar PNG» de las Etapas 8 y 9: se conserva igual. */
export function exportPng(doc: NoxaraDocument, request: PngRequest): Promise<boolean> {
  return exportImages(doc, { format: 'png', pages: request.pages, size: { scale: request.scale } });
}

const loadFont = async (assetId: string) => {
  const asset = await getAsset(assetId);
  return asset ? { blob: asset.blob, embeddable: asset.embeddable !== false } : undefined;
};

/** Última exportación a SVG: qué no se pudo llevar igual (para las pruebas y el aviso). */
export let lastSvgIssues: SvgIssue[] = [];

export async function exportSvg(doc: NoxaraDocument, request: SvgRequest): Promise<boolean> {
  const indices = request.pages.filter((index) => doc.pages[index]);
  if (indices.length === 0) return false;
  const base = baseName(doc);
  const files: { name: string; blob: Blob }[] = [];
  const issues = new Set<SvgIssue>();
  const done = await tracked(indices.length, async ({ signal, report }) => {
    const { exportPageSvg } = await (await import('../../editor-engine')).loadSvgExport();
    for (const [position, index] of indices.entries()) {
      stopIfCancelled(signal);
      report(position + 1, 0);
      const page = doc.pages[index];
      if (!page) continue;
      const result = await exportPageSvg(doc, page, loadAsset, { signal, bare: request.transparent === true, loadFont, onProgress: (value) => report(position + 1, value) });
      for (const issue of result.issues) issues.add(issue);
      const name = doc.pages.length > 1 ? pageFileName(base, index, doc.pages.length, 'svg') : `${base}.svg`;
      files.push({ name, blob: new Blob([result.svg], { type: 'image/svg+xml' }) });
    }
    stopIfCancelled(signal);
    if (files.length === 1) {
      const [only] = files;
      if (only) downloadBlob(only.blob, only.name);
      return;
    }
    updateTask(t.exporting.packing);
    downloadBlob(await zipFiles(files, signal), `${base}-paginas-svg.zip`);
  });
  lastSvgIssues = [...issues];
  if (done) {
    toastSuccess(t.exporting.doneSvg(files.length));
    // No es un fallo, pero la persona debe saberlo: el SVG no se verá igual en todas partes.
    if (issues.size > 0) toastErrorText(t.exporting.svgIssueToast);
  }
  return done;
}

/** Comprime RGB con zlib fuera del hilo principal (fflate usa un Worker). */
async function deflate(rgb: Uint8Array): Promise<Uint8Array> {
  const { zlib } = await import('fflate');
  return new Promise((resolve, reject) => {
    zlib(rgb, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data)));
  });
}

export async function exportPdf(doc: NoxaraDocument, request: PdfRequest): Promise<boolean> {
  const indices = request.pages.filter((index) => doc.pages[index]);
  if (indices.length === 0) return false;
  const plan = rasterPlan(doc, scaleForResolution(doc, request.resolution));
  const points = pagePoints(doc);
  const writer = new PdfWriter();
  const done = await tracked(indices.length, async ({ signal, report }) => {
    const { renderPageBlob, renderPagePixels } = await import('../../editor-engine');
    for (const [position, index] of indices.entries()) {
      stopIfCancelled(signal);
      report(position + 1, 0);
      const page = doc.pages[index];
      if (!page) continue;
      const options = { scale: plan.scale, signal, onProgress: (value: number) => report(position + 1, value) };
      let image: PdfImage;
      if (request.compression === 'jpeg') {
        const blob = await renderPageBlob(doc, page, loadAsset, { ...options, type: 'image/jpeg', quality: request.quality ?? PDF_JPEG_QUALITY });
        image = { kind: 'jpeg', width: plan.width, height: plan.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
      } else {
        const pixels = await renderPagePixels(doc, page, loadAsset, options);
        stopIfCancelled(signal);
        image = { kind: 'flate', width: pixels.width, height: pixels.height, bytes: await deflate(rgbaToRgb(pixels.data)) };
      }
      writer.addPage(points.width, points.height, image);
    }
    stopIfCancelled(signal);
    updateTask(t.exporting.packing);
    let chunks: Uint8Array[];
    try {
      chunks = writer.finish({ title: doc.name, producer: t.brand.name });
    } catch {
      throw new NoxaraError('pdf-failed');
    }
    (request.deliver ?? downloadBlob)(new Blob(chunks as BlobPart[], { type: 'application/pdf' }), `${baseName(doc)}.pdf`);
  });
  if (done) toastSuccess(t.exporting.donePdf(writer.pageCount));
  return done;
}

// ---- Peso estimado (Etapa 10) ----

/**
 * Muestra de una página dibujada a `ESTIMATE_SIDE` px, para estimar el peso de cada formato sin
 * exportar todo. Se dibuja una vez por página y fondo; cambiar la calidad solo recodifica.
 */
export class SampleCache {
  private readonly canvases = new Map<string, Promise<HTMLCanvasElement | null>>();

  constructor(private readonly doc: NoxaraDocument) {}

  private canvasFor(page: Page, options: BlobOptions): Promise<HTMLCanvasElement | null> {
    const key = `${page.id}|${options.bare ? 1 : 0}|${options.paper ?? ''}`;
    let entry = this.canvases.get(key);
    if (!entry) {
      entry = (async () => {
        try {
          const { renderPagePixels } = await import('../../editor-engine');
          const scale = Math.min(1, ESTIMATE_SIDE / Math.max(this.doc.width, this.doc.height));
          const pixels = await renderPagePixels(this.doc, page, loadAsset, { scale, bare: options.bare, paper: options.paper, imageSide: ESTIMATE_SIDE * 2 });
          const canvas = document.createElement('canvas');
          canvas.width = pixels.width;
          canvas.height = pixels.height;
          canvas.getContext('2d')?.putImageData(pixels, 0, 0);
          return canvas;
        } catch {
          return null;
        }
      })();
      this.canvases.set(key, entry);
    }
    return entry;
  }

  /**
   * Bytes y píxeles de la muestra codificada con estas opciones, a dos tamaños (el entero y la
   * mitad): con dos puntos se ve cómo crece el peso al ampliar. `null` si no se pudo.
   */
  async sample(page: Page, options: BlobOptions): Promise<SampleSize[] | null> {
    const canvas = await this.canvasFor(page, options);
    if (!canvas) return null;
    const type = options.type ?? 'image/png';
    const encode = (source: HTMLCanvasElement) => new Promise<Blob | null>((resolve) => source.toBlob(resolve, type, options.quality));
    const half = document.createElement('canvas');
    half.width = Math.max(1, Math.round(canvas.width / 2));
    half.height = Math.max(1, Math.round(canvas.height / 2));
    const context = half.getContext('2d');
    if (context) {
      context.imageSmoothingQuality = 'high';
      context.drawImage(canvas, 0, 0, half.width, half.height);
    }
    const [full, small] = await Promise.all([encode(canvas), encode(half)]);
    half.width = 0;
    if (!full || full.type !== type) return null;
    const out: SampleSize[] = [{ bytes: full.size, pixels: canvas.width * canvas.height }];
    if (small && small.type === type) out.push({ bytes: small.size, pixels: Math.max(1, Math.round(canvas.width / 2)) * Math.max(1, Math.round(canvas.height / 2)) });
    return out;
  }

  /** Bytes del SVG de una página (es texto: se genera entero, no hay que extrapolar). */
  async svgBytes(page: Page, bare: boolean): Promise<number | null> {
    try {
      const { exportPageSvg } = await (await import('../../editor-engine')).loadSvgExport();
      const result = await exportPageSvg(this.doc, page, loadAsset, { bare, loadFont });
      return new Blob([result.svg]).size;
    } catch {
      return null;
    }
  }

  dispose(): void {
    for (const entry of this.canvases.values()) {
      void entry.then((canvas) => {
        if (canvas) canvas.width = 0;
      });
    }
    this.canvases.clear();
  }
}
