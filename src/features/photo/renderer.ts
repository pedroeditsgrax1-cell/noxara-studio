// Vista previa del modo foto. Pide al Worker la imagen procesada y se queda siempre con la
// última petición: mientras se arrastra un control, a resolución reducida; al soltar, completa.
import { editKey, sourceSideFor } from '../../core/photo/keys';
import { ProcessCancelled, resultSize, type GrayImage, type PhotoView } from '../../core/photo/pipeline';
import { assetIdFromRef } from '../../core/document/model';
import { eraseOf, neutralAdjustments, retouchFormat, retouchOf, type PhotoEdit } from '../../core/photo/types';
import { GRAY_SIDE, grayKey, ImagingClient, PATCH_SIDE, patchKey, type PatchRef, type ProcessedImage, type RetouchMode, type RetouchResult } from '../../imaging/client';

/** Lado máximo al que se lee el original para eliminar objetos: el parche se guarda a ese tamaño. */
export const RETOUCH_SIDE = 4096;

/** Lado de la vista previa al soltar: el mismo que usa el lienzo. */
export const FULL_SIDE = 2048;
/** Lado mientras se arrastra: lo bastante chico para ir fluido en un equipo modesto. */
export const DRAFT_SIDE = 720;
const FULL_SOURCE_CAP = 4096;
const DRAFT_SOURCE_SIDE = 1024;
const MASK_SIDE = 2048;

export interface ViewRequest {
  edit: PhotoEdit;
  view: PhotoView;
  draft: boolean;
  overlay: [number, number, number] | null;
}

interface Slot {
  image: ProcessedImage | null;
  signature: string;
  busy: boolean;
  queued: { signature: string; run: () => Promise<ProcessedImage> } | null;
}

function emptySlot(): Slot {
  return { image: null, signature: '', busy: false, queued: null };
}

export class PhotoRenderer {
  private readonly client = new ImagingClient();
  private readonly load: (assetId: string) => Promise<Blob | undefined>;
  private assetId: string | null = null;
  private blob: Blob | null = null;
  private disposed = false;
  private readonly main = emptySlot();
  private readonly compare = emptySlot();
  private loadedSources = new Set<string>();
  original: ImageBitmap | null = null;
  /** Tamaño del original leído a resolución de vista previa. */
  sourceSize: { width: number; height: number } | null = null;
  onChange: () => void = () => undefined;
  onError: () => void = () => undefined;

  constructor(load: (assetId: string) => Promise<Blob | undefined>) {
    this.load = load;
  }

  /** Lee el original. Devuelve su tamaño a resolución de vista previa. */
  async open(src: string): Promise<{ width: number; height: number }> {
    const assetId = assetIdFromRef(src);
    const blob = assetId ? await this.load(assetId) : undefined;
    if (!assetId || !blob) throw new Error('sin original');
    this.assetId = assetId;
    this.blob = blob;
    // El original se decodifica a la vez: da su tamaño real (para mostrarlo) y la vista «original».
    const [size, natural] = await Promise.all([
      this.client.load(this.sourceKey(DRAFT_SOURCE_SIDE), blob, DRAFT_SOURCE_SIDE),
      this.prepareOriginal(blob),
    ]);
    this.loadedSources.add(this.sourceKey(DRAFT_SOURCE_SIDE));
    this.sourceSize = natural ?? size;
    return this.sourceSize;
  }

  /** Prepara la vista del original y devuelve su tamaño real (los SVG no lo tienen). */
  private async prepareOriginal(blob: Blob): Promise<{ width: number; height: number } | null> {
    try {
      const full = blob.type === 'image/svg+xml' ? null : await createImageBitmap(blob);
      if (!full || this.disposed) {
        full?.close();
        return null;
      }
      const natural = { width: full.width, height: full.height };
      const scale = Math.min(1, FULL_SIDE / Math.max(full.width, full.height));
      this.original =
        scale === 1
          ? full
          : await createImageBitmap(full, {
              resizeWidth: Math.round(full.width * scale),
              resizeHeight: Math.round(full.height * scale),
              resizeQuality: 'high',
            });
      if (scale !== 1) full.close();
      if (this.disposed) this.original?.close();
      return natural;
    } catch {
      this.original = null;
      return null;
    }
  }

  private sourceKey(side: number): string {
    return `s:${this.assetId}:${side}`;
  }

  private async ensureSource(side: number): Promise<string> {
    const key = this.sourceKey(side);
    if (!this.blob) throw new Error('sin original');
    await this.client.load(key, this.blob, side);
    this.loadedSources.add(key);
    return key;
  }

  private async ensureMask(edit: PhotoEdit): Promise<string | null> {
    const maskId = edit.mask ? assetIdFromRef(edit.mask.src) : null;
    if (!maskId) return null;
    const key = `m:${maskId}`;
    if (!this.client.isLoaded(key)) {
      const blob = await this.load(maskId);
      if (!blob) throw new Error('sin máscara');
      await this.client.load(key, blob, MASK_SIDE, true);
    }
    return key;
  }

  /** Deja cargada la capa de lo borrado (Borrador). */
  private async ensureErase(edit: PhotoEdit): Promise<string | null> {
    const erased = eraseOf(edit);
    const eraseId = erased ? assetIdFromRef(erased.src) : null;
    if (!eraseId) return null;
    const key = grayKey(eraseId);
    if (!this.client.isLoaded(key)) {
      const blob = await this.load(eraseId);
      if (!blob) throw new Error('sin borrado');
      await this.client.load(key, blob, GRAY_SIDE, true);
    }
    return key;
  }

  /**
   * Píxeles de la foto tal como la ve el Borrador para buscar colores: el original con lo
   * eliminado, sin geometría ni luz, exactamente a la medida de su capa (`width` × `height`).
   */
  async sourcePixels(edit: PhotoEdit, width: number, height: number): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
    const source = await this.ensureSource(Math.min(FULL_SOURCE_CAP, Math.max(width, height)));
    const patch = await this.ensurePatch(edit);
    const result = await this.client.process({ source, mask: null, patch, edit, maxSide: Math.max(width, height), view: 'retouch', tones: false }).promise;
    try {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('sin lienzo');
      context.drawImage(result.bitmap, 0, 0, width, height);
      return { width, height, data: context.getImageData(0, 0, width, height).data };
    } finally {
      result.bitmap.close();
    }
  }

  /** Deja cargado el parche de los objetos eliminados. */
  private async ensurePatch(edit: PhotoEdit): Promise<PatchRef | null> {
    const retouch = retouchOf(edit);
    const patchId = retouch ? assetIdFromRef(retouch.src) : null;
    if (!retouch || !patchId) return null;
    const key = patchKey(patchId);
    if (!this.client.isLoaded(key)) {
      const blob = await this.load(patchId);
      if (!blob) throw new Error('sin parche');
      await this.client.load(key, blob, PATCH_SIDE);
    }
    return { key, rect: retouch.rect, format: retouchFormat(retouch) };
  }

  /** Lado de lectura del original para esa petición. */
  private sideFor(request: ViewRequest): number {
    if (request.draft) return DRAFT_SOURCE_SIDE;
    return request.view === 'final' ? sourceSideFor(request.edit, FULL_SIDE, FULL_SOURCE_CAP) : FULL_SIDE;
  }

  private schedule(slot: Slot, signature: string, run: () => Promise<ProcessedImage>): void {
    if (slot.signature === signature || slot.queued?.signature === signature) return;
    slot.queued = { signature, run };
    if (!slot.busy) void this.drain(slot);
  }

  private async drain(slot: Slot): Promise<void> {
    while (slot.queued && !this.disposed) {
      const { signature, run } = slot.queued;
      slot.queued = null;
      slot.busy = true;
      let failed = false;
      try {
        const image = await run();
        if (this.disposed) {
          image.bitmap.close();
          return;
        }
        slot.image?.bitmap.close();
        slot.image = image;
        slot.signature = signature;
      } catch {
        failed = true;
      } finally {
        slot.busy = false;
      }
      if (this.disposed) return;
      if (failed) this.onError();
      this.onChange();
    }
  }

  request(request: ViewRequest): void {
    const signature = JSON.stringify([editKey(request.edit), request.view, request.draft, request.overlay, request.edit.mask?.src, retouchOf(request.edit)?.src, eraseOf(request.edit)?.src]);
    this.schedule(this.main, signature, async () => {
      const source = await this.ensureSource(this.sideFor(request));
      const mask = await this.ensureMask(request.edit);
      const patch = await this.ensurePatch(request.edit);
      const erase = await this.ensureErase(request.edit);
      return this.client.process({
        source,
        mask,
        erase,
        patch,
        // Mejora, bloque 4: también al eliminar objetos se ve la foto con su luz, color y filtros
        // (antes se veía sin ellos y confundía). Solo la geometría queda fuera, como antes.
        tones: true,
        edit: request.edit,
        maxSide: request.draft ? DRAFT_SIDE : FULL_SIDE,
        view: request.view,
        overlay: request.overlay,
      }).promise;
    });
  }

  /** Lo mismo sin luz, color, filtro ni máscara: la mitad «original» de la vista dividida. */
  requestCompare(edit: PhotoEdit): void {
    const geometry: PhotoEdit = { ...edit, adjust: neutralAdjustments(), filter: null, mask: null };
    const signature = JSON.stringify([editKey(geometry), 'compare']);
    this.schedule(this.compare, signature, async () => {
      const source = await this.ensureSource(sourceSideFor(edit, FULL_SIDE, FULL_SOURCE_CAP));
      const patch = await this.ensurePatch(edit);
      return this.client.process({ source, mask: null, patch, edit: geometry, maxSide: FULL_SIDE, tones: false }).promise;
    });
  }

  /**
   * Elimina lo seleccionado con el relleno clásico, en el mismo Worker. Se lee el original a
   * `RETOUCH_SIDE` como máximo: el parche se guarda a ese tamaño.
   */
  retouch(edit: PhotoEdit, selection: GrayImage, onProgress: (value: number) => void, mode: RetouchMode = 'fill'): { cancel: () => void; promise: Promise<RetouchResult> } {
    let jobId: number | null = null;
    let cancelled = false;
    const promise = (async () => {
      const source = await this.ensureSource(RETOUCH_SIDE);
      const patch = await this.ensurePatch(edit);
      if (cancelled) throw new ProcessCancelled();
      const job = this.client.retouch({ source, patch, selection, mode }, onProgress);
      jobId = job.id;
      return job.promise;
    })();
    return {
      promise,
      cancel: () => {
        cancelled = true;
        if (jobId !== null) this.client.cancel(jobId);
      },
    };
  }

  private previewCount = 0;

  /**
   * Vista de la foto con un parche aún sin aceptar, igual que la vista de «Eliminar objetos»:
   * la composición la hace el mismo código que el lienzo y el PNG, así la vista previa muestra
   * también lo que queda transparente.
   */
  async previewRetouch(edit: PhotoEdit, patch: { blob: Blob; rect: PatchRef['rect']; format: PatchRef['format'] }): Promise<ProcessedImage> {
    this.previewCount += 1;
    const key = `pv:${this.previewCount}`;
    await this.client.load(key, patch.blob, PATCH_SIDE);
    try {
      const source = await this.ensureSource(FULL_SIDE);
      const mask = await this.ensureMask(edit);
      const erase = await this.ensureErase(edit);
      return await this.client.process({
        source,
        mask,
        erase,
        patch: { key, rect: patch.rect, format: patch.format },
        tones: true,
        edit,
        maxSide: FULL_SIDE,
        view: 'retouch',
        overlay: null,
      }).promise;
    } finally {
      this.client.release([key]);
    }
  }

  /** El archivo original, para el Worker de IA. */
  get originalBlob(): Blob | null {
    return this.blob;
  }

  get image(): ProcessedImage | null {
    return this.main.image;
  }

  get compareImage(): ProcessedImage | null {
    return this.compare.image;
  }

  get busy(): boolean {
    return this.main.busy || this.main.queued !== null;
  }

  /** Tamaño esperado del resultado, aunque aún no haya llegado: lo usan los controles. */
  expectedAspect(edit: PhotoEdit, view: PhotoView): number | null {
    if (!this.sourceSize) return null;
    const size = resultSize(this.sourceSize, edit, view);
    return size.width / size.height;
  }

  /** Suelta el Worker, las texturas y los mapas de bits. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.main.image?.bitmap.close();
    this.compare.image?.bitmap.close();
    this.main.image = null;
    this.compare.image = null;
    this.original?.close();
    this.original = null;
    this.client.dispose();
    this.loadedSources.clear();
  }
}
