// Vistas previas de las imágenes del lienzo, reducidas para no llenar la memoria:
// una foto de 4000 px se decodifica fuera del hilo principal y se dibuja a 2048 px.
// Las fotos editadas se procesan en un Worker a partir del original, que nunca se toca.
import { assetIdFromRef } from '../core/document/model';
import { imageKey, sourceSideFor } from '../core/photo/keys';
import { effectiveEdit, eraseOf, retouchFormat, retouchOf, type PhotoEdit } from '../core/photo/types';
import { GRAY_SIDE, grayKey, ImagingClient, PATCH_SIDE, patchKey } from '../imaging/client';

const MAX_PREVIEW_SIDE = 2048;
const FALLBACK_SVG_SIDE = 1024;
/** Lado al que se lee el original de una foto editada para el lienzo. */
const EDIT_SOURCE_CAP = 4096;
/** Las máscaras se pintan a 2048 px como máximo: más no se notaría en un trazo suave. */
const MASK_SIDE = 2048;

export interface ImageStoreOptions {
  /** Lado máximo de los mapas de bits. */
  maxSide: number;
  /** Lado exacto al que se pintan los SVG. Sin él dependen de su tamaño natural. */
  svgSide?: number;
  /** Lado máximo al que se lee el original de una foto editada. */
  editCap?: number;
  /** Avance de cada foto editada, por su clave. */
  onProgress?: (key: string, value: number) => void;
}

export interface PreviewImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decodeBitmap(blob: Blob, maxSide: number): Promise<PreviewImage> {
  const full = await createImageBitmap(blob);
  const longest = Math.max(full.width, full.height);
  if (longest <= maxSide) {
    return { source: full, width: full.width, height: full.height, close: () => full.close() };
  }
  const scale = maxSide / longest;
  const resized = await createImageBitmap(full, {
    resizeWidth: Math.round(full.width * scale),
    resizeHeight: Math.round(full.height * scale),
    resizeQuality: 'high',
  });
  full.close();
  return { source: resized, width: resized.width, height: resized.height, close: () => resized.close() };
}

/** Los SVG se pintan con <img>: así nunca se ejecuta nada de lo que traigan dentro. */
async function decodeSvg(blob: Blob, { maxSide, svgSide }: ImageStoreOptions): Promise<PreviewImage> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const natural = Math.max(image.naturalWidth, image.naturalHeight) || FALLBACK_SVG_SIDE;
    const scale = (svgSide ?? Math.min(maxSide, Math.max(natural, FALLBACK_SVG_SIDE))) / natural;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((image.naturalWidth || natural) * scale));
    canvas.height = Math.max(1, Math.round((image.naturalHeight || natural) * scale));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      source: canvas,
      width: canvas.width,
      height: canvas.height,
      close: () => {
        canvas.width = 0;
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Entry = Promise<PreviewImage | null>;

/** Lo que el Worker guarda para cada foto editada: se suelta cuando nadie la usa. */
interface WorkerKeys {
  source: string;
  mask: string | null;
  patch: string | null;
  erase: string | null;
}

export class ImageStore {
  private entries = new Map<string, Entry>();
  private readonly workerKeys = new Map<string, WorkerKeys>();
  private readonly workerLoaded = new Set<string>();
  /** Trabajo del Worker de cada foto editada en curso, para poder cancelarlo. */
  private readonly jobs = new Map<string, number>();
  /** Fotos editadas que ya terminaron (bien o mal). */
  private readonly settled = new Set<string>();
  private disposed = false;
  private imaging: ImagingClient | null = null;
  private readonly load: (assetId: string) => Promise<Blob | undefined>;
  private readonly options: ImageStoreOptions;

  constructor(
    load: (assetId: string) => Promise<Blob | undefined>,
    options: ImageStoreOptions = { maxSide: MAX_PREVIEW_SIDE },
  ) {
    this.load = load;
    this.options = options;
  }

  /** Devuelve `null` si el recurso no existe o no se puede leer. */
  get(assetId: string): Entry {
    let entry = this.entries.get(assetId);
    if (!entry) {
      entry = this.fetch(assetId);
      this.entries.set(assetId, entry);
    }
    return entry;
  }

  /** La imagen tal como se pinta: el original o su versión editada. */
  getFor(src: string | null, edit: PhotoEdit | null | undefined): Entry {
    const assetId = src ? assetIdFromRef(src) : null;
    if (!src || !assetId) return Promise.resolve(null);
    const active = effectiveEdit(edit);
    if (!active) return this.get(assetId);
    const key = imageKey(src, active);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = this.fetchEdited(key, assetId, active);
      this.entries.set(key, entry);
    }
    return entry;
  }

  private async fetch(assetId: string): Promise<PreviewImage | null> {
    try {
      const blob = await this.load(assetId);
      if (!blob) return null;
      const preview = await (blob.type === 'image/svg+xml' ? decodeSvg(blob, this.options) : decodeBitmap(blob, this.options.maxSide));
      if (this.disposed) {
        preview.close();
        return null;
      }
      return preview;
    } catch {
      return null;
    }
  }

  private async fetchEdited(key: string, assetId: string, edit: PhotoEdit): Promise<PreviewImage | null> {
    // Se lee el original al lado que pide el destino, sin pasar del tope de memoria.
    const cap = this.options.editCap ?? EDIT_SOURCE_CAP;
    const target = Math.min(this.options.maxSide, cap);
    const side = sourceSideFor(edit, target, Math.max(target, cap));
    const sourceKey = `s:${assetId}:${side}`;
    const maskId = edit.mask ? assetIdFromRef(edit.mask.src) : null;
    const maskKey = maskId ? `m:${maskId}` : null;
    const retouch = retouchOf(edit);
    const patchId = retouch ? assetIdFromRef(retouch.src) : null;
    const patch = patchId && retouch ? { key: patchKey(patchId), rect: retouch.rect, format: retouchFormat(retouch) } : null;
    const erased = eraseOf(edit);
    const eraseId = erased ? assetIdFromRef(erased.src) : null;
    const eraseKey = eraseId ? grayKey(eraseId) : null;
    // Se anota antes de esperar nada: así `retain` nunca suelta un original que esta entrada necesita.
    this.workerKeys.set(key, { source: sourceKey, mask: maskKey, patch: patch?.key ?? null, erase: eraseKey });
    this.workerLoaded.add(sourceKey);
    if (maskKey) this.workerLoaded.add(maskKey);
    if (patch) this.workerLoaded.add(patch.key);
    if (eraseKey) this.workerLoaded.add(eraseKey);
    try {
      const blob = await this.load(assetId);
      if (!blob || this.disposed) return null;
      this.imaging ??= new ImagingClient();
      const client = this.imaging;
      await client.load(sourceKey, blob, blob.type === 'image/svg+xml' ? (this.options.svgSide ?? side) : side);
      if (maskId && maskKey) {
        const maskBlob = await this.load(maskId);
        // Sin su máscara la foto no se puede pintar como es: cuenta como recurso que falta.
        if (!maskBlob) return null;
        await client.load(maskKey, maskBlob, MASK_SIDE, true);
      }
      if (patch && patchId) {
        const patchBlob = await this.load(patchId);
        // Sin su parche, los objetos eliminados volverían a verse: también cuenta como recurso que falta.
        if (!patchBlob) return null;
        await client.load(patch.key, patchBlob, PATCH_SIDE);
      }
      if (eraseId && eraseKey) {
        const eraseBlob = await this.load(eraseId);
        // Sin su capa, lo borrado volvería a verse: cuenta como recurso que falta.
        if (!eraseBlob) return null;
        await client.load(eraseKey, eraseBlob, GRAY_SIDE, true);
      }
      // Si mientras tanto la edición quedó vieja, ni se pide.
      if (!this.entries.has(key)) return null;
      const { id, promise } = client.process({ source: sourceKey, mask: maskKey, erase: eraseKey, patch, edit, maxSide: this.options.maxSide }, (value) =>
        this.options.onProgress?.(key, value),
      );
      this.jobs.set(key, id);
      const result = await promise;
      if (this.disposed) {
        result.bitmap.close();
        return null;
      }
      return { source: result.bitmap, width: result.width, height: result.height, close: () => result.bitmap.close() };
    } catch {
      return null;
    } finally {
      this.jobs.delete(key);
      this.settled.add(key);
    }
  }

  /**
   * Cancela las fotos editadas que aún se procesan y ya no pinta nadie: al mover un control
   * con el teclado cada pulsación es una edición, y solo cuenta la última.
   */
  cancelExcept(keys: ReadonlySet<string>): void {
    for (const key of [...this.entries.keys()]) {
      if (keys.has(key) || !this.workerKeys.has(key) || this.settled.has(key)) continue;
      const job = this.jobs.get(key);
      if (job !== undefined) this.imaging?.cancel(job);
      this.entries.delete(key);
      this.workerKeys.delete(key);
      this.jobs.delete(key);
    }
  }

  /** Suelta lo que la página actual ya no usa. `keys` son claves de `imageKey`. */
  retain(keys: ReadonlySet<string>): void {
    for (const [key, entry] of this.entries) {
      if (keys.has(key)) continue;
      this.entries.delete(key);
      this.workerKeys.delete(key);
      this.settled.delete(key);
      void entry.then((preview) => preview?.close());
    }
    if (!this.imaging) return;
    const used = new Set<string>();
    for (const keysOf of this.workerKeys.values()) {
      used.add(keysOf.source);
      if (keysOf.mask) used.add(keysOf.mask);
      if (keysOf.patch) used.add(keysOf.patch);
      if (keysOf.erase) used.add(keysOf.erase);
    }
    const unused = [...this.workerLoaded].filter((key) => !used.has(key));
    for (const key of unused) this.workerLoaded.delete(key);
    this.imaging.release(unused);
  }

  dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) void entry.then((preview) => preview?.close());
    this.entries.clear();
    this.imaging?.dispose();
    this.imaging = null;
  }
}
