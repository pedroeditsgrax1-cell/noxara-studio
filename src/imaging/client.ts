// Cliente del Worker de imagen. Cada usuario (lienzo, modo foto, exportación, miniaturas)
// tiene el suyo y lo cierra al terminar: así la memoria del procesado se libera entera.
import { ProcessCancelled, type PhotoView } from '../core/photo/pipeline';
import type { GrayImage } from '../core/photo/pipeline';
import type { CropRect, PhotoEdit, RetouchFormat } from '../core/photo/types';
import type { ResampleMethod } from '../core/upscale/kernels';
import type { UpscalePlan } from '../core/upscale/plan';
import { ImagingCore } from './core';
import type { ImageReply, PatchRef, RetouchMode, WorkerRequest, WorkerResponse } from './protocol';

export type { PatchRef, RetouchMode } from './protocol';

/** Clave del Worker para el parche de objetos eliminados de un recurso. */
export function patchKey(assetId: string): string {
  return `p:${assetId}`;
}

/** Los parches se leen enteros: ya están al tamaño con el que se procesaron (el formato 2 mide el doble de alto). */
export const PATCH_SIDE = 16_384;

/** Clave del Worker para una máscara o una capa de lo borrado (grises). */
export function grayKey(assetId: string): string {
  return `m:${assetId}`;
}

/** Lado al que se leen las máscaras y las capas de lo borrado: se pintan a 2048 px como mucho. */
export const GRAY_SIDE = 2048;

export interface RetouchResult {
  blob: Blob;
  rect: CropRect;
  format: RetouchFormat;
  width: number;
  height: number;
}

export type ImageResult = Omit<ImageReply, 'type' | 'id'>;

function imageResult(reply: WorkerResponse): ImageResult {
  if (reply.type !== 'image') throw new Error('proceso');
  return { blob: reply.blob, width: reply.width, height: reply.height, timings: reply.timings };
}

export interface ProcessedImage {
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

export interface ProcessInput {
  source: string;
  mask: string | null;
  /** Capa de lo borrado ya cargada como gris (Borrador). */
  erase?: string | null;
  patch?: PatchRef | null;
  edit: PhotoEdit;
  maxSide: number;
  view?: PhotoView;
  tones?: boolean;
  overlay?: [number, number, number] | null;
}

interface Pending {
  resolve: (value: WorkerResponse) => void;
  reject: (reason: unknown) => void;
  onProgress?: (value: number) => void;
}

/** Los SVG se pintan con <img> en el hilo principal: nunca se ejecuta lo que traigan. */
async function rasterSvg(blob: Blob, side: number): Promise<ImageBitmap> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const natural = Math.max(image.naturalWidth, image.naturalHeight) || side;
    const scale = side / natural;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((image.naturalWidth || natural) * scale));
    canvas.height = Math.max(1, Math.round((image.naturalHeight || natural) * scale));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const bitmap = await createImageBitmap(canvas);
    canvas.width = 0;
    return bitmap;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canUseWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
}

export class ImagingClient {
  private worker: Worker | null = null;
  private fallback: ImagingCore | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly loads = new Map<string, Promise<{ width: number; height: number }>>();
  private disposed = false;

  private send(request: WorkerRequest, transfer: Transferable[] = []): void {
    if (this.disposed) return;
    if (canUseWorker()) {
      if (!this.worker) {
        this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => this.receive(event.data);
        this.worker.onerror = () => this.failAll(new Error('worker'));
      }
      this.worker.postMessage(request, transfer);
      return;
    }
    // Sin Worker el mismo código corre aquí, con la interfaz algo más lenta.
    this.fallback ??= new ImagingCore((message) => queueMicrotask(() => this.receive(message)));
    const core = this.fallback;
    if (request.type === 'load') void core.load(request);
    else if (request.type === 'process') core.process(request);
    else if (request.type === 'retouch') core.retouch(request);
    else if (request.type === 'upscale' || request.type === 'compose') core.upscale(request);
    else if (request.type === 'cancel') core.cancel(request.id);
    else core.release(request.keys);
  }

  private receive(message: WorkerResponse): void {
    const entry = this.pending.get(message.id);
    if (!entry) {
      if (message.type === 'done') message.bitmap.close();
      return;
    }
    if (message.type === 'progress') {
      entry.onProgress?.(message.value);
      return;
    }
    this.pending.delete(message.id);
    if (message.type === 'error') entry.reject(message.cancelled ? new ProcessCancelled() : new Error(message.message));
    else entry.resolve(message);
  }

  private failAll(reason: unknown): void {
    for (const entry of this.pending.values()) entry.reject(reason);
    this.pending.clear();
  }

  private request(build: (id: number) => { request: WorkerRequest; transfer?: Transferable[] }, onProgress?: (value: number) => void) {
    const id = this.nextId++;
    const promise = new Promise<WorkerResponse>((resolve, reject) => {
      if (this.disposed) {
        reject(new ProcessCancelled());
        return;
      }
      this.pending.set(id, { resolve, reject, onProgress });
    });
    const { request, transfer } = build(id);
    this.send(request, transfer);
    return { id, promise };
  }

  /** Carga un original o una máscara con esa clave. Repetir la misma clave no vuelve a leer. */
  load(key: string, blob: Blob, maxSide: number, gray = false): Promise<{ width: number; height: number }> {
    const known = this.loads.get(key);
    if (known) return known;
    const loading = (async () => {
      const bitmap = blob.type === 'image/svg+xml' ? await rasterSvg(blob, maxSide) : undefined;
      const { promise } = this.request((id) => ({
        request: { type: 'load', id, key, maxSide, gray, ...(bitmap ? { bitmap } : { blob }) },
        transfer: bitmap ? [bitmap] : [],
      }));
      const reply = await promise;
      if (reply.type !== 'loaded') throw new Error('carga');
      return { width: reply.width, height: reply.height };
    })();
    this.loads.set(key, loading);
    loading.catch(() => this.loads.delete(key));
    return loading;
  }

  isLoaded(key: string): boolean {
    return this.loads.has(key);
  }

  process(input: ProcessInput, onProgress?: (value: number) => void): { id: number; promise: Promise<ProcessedImage> } {
    const { id, promise } = this.request(
      (requestId) => ({
        request: {
          type: 'process',
          id: requestId,
          source: input.source,
          mask: input.mask,
          erase: input.erase ?? null,
          patch: input.patch ?? null,
          edit: input.edit,
          maxSide: input.maxSide,
          view: input.view ?? 'final',
          tones: input.tones ?? true,
          overlay: input.overlay ?? null,
        },
      }),
      onProgress,
    );
    return {
      id,
      promise: promise.then((reply) => {
        if (reply.type !== 'done') throw new Error('proceso');
        return { bitmap: reply.bitmap, width: reply.width, height: reply.height };
      }),
    };
  }

  /** Elimina lo seleccionado (relleno clásico o transparente). La selección se transfiere (deja de valer aquí). */
  retouch(input: { source: string; patch: PatchRef | null; selection: GrayImage; mode: RetouchMode }, onProgress?: (value: number) => void): { id: number; promise: Promise<RetouchResult> } {
    const { id, promise } = this.request(
      (requestId) => ({
        request: { type: 'retouch', id: requestId, source: input.source, patch: input.patch, selection: input.selection, mode: input.mode },
        transfer: [input.selection.data.buffer],
      }),
      onProgress,
    );
    return {
      id,
      promise: promise.then((reply) => {
        if (reply.type !== 'retouched') throw new Error('proceso');
        return { blob: reply.blob, rect: reply.rect, format: reply.format, width: reply.width, height: reply.height };
      }),
    };
  }

  /** Ampliación tradicional del archivo entero (Etapa 6). Devuelve el PNG con la medida exacta. */
  upscale(input: { source: Blob; plan: UpscalePlan; method: ResampleMethod }, onProgress?: (value: number) => void): { id: number; promise: Promise<ImageResult> } {
    const { id, promise } = this.request((requestId) => ({ request: { type: 'upscale', id: requestId, ...input } }), onProgress);
    return { id, promise: promise.then(imageResult) };
  }

  /** El original con lo eliminado puesto, a tamaño completo. */
  compose(input: { source: Blob; patch: { blob: Blob; rect: CropRect; format: RetouchFormat } }): { id: number; promise: Promise<ImageResult> } {
    const { id, promise } = this.request((requestId) => ({ request: { type: 'compose', id: requestId, ...input } }));
    return { id, promise: promise.then(imageResult) };
  }

  cancel(id: number): void {
    this.send({ type: 'cancel', id });
  }

  release(keys: string[]): void {
    if (keys.length === 0) return;
    for (const key of keys) this.loads.delete(key);
    this.send({ type: 'release', keys });
  }

  /** Cierra el Worker: todo lo pendiente se da por cancelado y la memoria vuelve al sistema. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    this.fallback = null;
    this.loads.clear();
    this.failAll(new ProcessCancelled());
  }
}
