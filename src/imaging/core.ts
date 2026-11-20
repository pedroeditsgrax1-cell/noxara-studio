// Núcleo del procesado: guarda los píxeles de origen y atiende peticiones de una en una.
// Corre dentro del Worker; si el navegador no tiene Workers, en el hilo principal.
import { processImageAsync, ProcessCancelled, type GrayImage, type RGBAImage } from '../core/photo/pipeline';
import { classicEngine } from '../core/retouch/classic';
import { runErase, runRetouch, RetouchCancelled } from '../core/retouch/job';
import { compositePatch } from '../core/retouch/patch';
import { ResampleCancelled } from '../core/upscale/resample';
import { encodePng, readPixels } from './pixels';
import type { ComposeRequest, LoadRequest, PatchRef, ProcessRequest, RetouchRequest, UpscaleRequest, WorkerResponse } from './protocol';
import { runCompose, runUpscale } from './upscale-job';

type Post = (message: WorkerResponse, transfer?: Transferable[]) => void;

function toGray(image: RGBAImage): GrayImage {
  const data = new Uint8Array(image.width * image.height);
  for (let i = 0; i < data.length; i += 1) data[i] = image.data[i * 4] as number;
  return { width: image.width, height: image.height, data };
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Composiciones del original con su parche que se guardan a la vez (cada una ocupa una foto). */
const MAX_COMPOSITES = 2;

export class ImagingCore {
  private readonly images = new Map<string, RGBAImage>();
  private readonly masks = new Map<string, GrayImage>();
  /** Original con su parche puesto, por «origen|parche». */
  private readonly composites = new Map<string, RGBAImage>();
  private readonly cancelled = new Set<number>();
  private queue: Promise<void> = Promise.resolve();
  private readonly post: Post;

  constructor(post: Post) {
    this.post = post;
  }

  async load(request: LoadRequest): Promise<void> {
    try {
      const pixels = await readPixels(request, request.maxSide);
      if (request.gray) this.masks.set(request.key, toGray(pixels));
      else this.images.set(request.key, pixels);
      this.post({ type: 'loaded', id: request.id, width: pixels.width, height: pixels.height });
    } catch (error) {
      this.post({ type: 'error', id: request.id, cancelled: false, message: String(error) });
    }
  }

  /** Las peticiones esperan su turno: así no se juntan varias copias grandes en memoria. */
  process(request: ProcessRequest): void {
    this.queue = this.queue.then(() => this.run(request));
  }

  retouch(request: RetouchRequest): void {
    this.queue = this.queue.then(() => this.runRetouch(request));
  }

  /** Ampliación tradicional y composición con lo eliminado: también esperan su turno. */
  upscale(request: UpscaleRequest | ComposeRequest): void {
    this.queue = this.queue.then(() => this.runImageJob(request));
  }

  private async runImageJob(request: UpscaleRequest | ComposeRequest): Promise<void> {
    const { id } = request;
    try {
      if (this.cancelled.delete(id)) throw new ResampleCancelled();
      const reply =
        request.type === 'compose'
          ? await runCompose(request)
          : await runUpscale(request, {
              onProgress: (value) => this.post({ type: 'progress', id, value }),
              isCancelled: () => this.cancelled.has(id),
              pause,
            });
      this.post({ type: 'image', id, ...reply });
    } catch (error) {
      this.post({ type: 'error', id, cancelled: error instanceof ResampleCancelled, message: error instanceof Error ? `${error.name}: ${error.message}` : String(error) });
    } finally {
      this.cancelled.delete(id);
    }
  }

  /** El original con los objetos eliminados: se calcula una vez y se reutiliza. */
  private withPatch(sourceKey: string, source: RGBAImage, patch: PatchRef | null): RGBAImage {
    if (!patch) return source;
    const image = this.images.get(patch.key);
    if (!image) throw new Error('parche sin cargar');
    const key = `${sourceKey}|${patch.key}|${JSON.stringify(patch.rect)}|${patch.format}`;
    const known = this.composites.get(key);
    if (known) return known;
    const composed = compositePatch(source, image, patch.rect, patch.format);
    this.composites.set(key, composed);
    while (this.composites.size > MAX_COMPOSITES) {
      const oldest = this.composites.keys().next().value;
      if (oldest === undefined) break;
      this.composites.delete(oldest);
    }
    return composed;
  }

  private async run(request: ProcessRequest): Promise<void> {
    const { id } = request;
    try {
      if (this.cancelled.delete(id)) throw new ProcessCancelled();
      const original = this.images.get(request.source);
      if (!original) throw new Error('origen sin cargar');
      const source = this.withPatch(request.source, original, request.patch);
      const mask = request.mask ? (this.masks.get(request.mask) ?? null) : null;
      const eraseMap = request.erase ? (this.masks.get(request.erase) ?? null) : null;
      // Sin su capa, lo borrado volvería a verse: igual que una máscara que falta.
      if (request.erase && !eraseMap) throw new Error('borrado sin cargar');
      const result = await processImageAsync(
        source,
        mask,
        request.edit,
        { maxSide: request.maxSide, view: request.view, tones: request.tones, overlay: request.overlay, eraseMap },
        {
          onProgress: (value) => this.post({ type: 'progress', id, value }),
          isCancelled: () => this.cancelled.has(id),
          pause,
        },
      );
      const bitmap = await createImageBitmap(new ImageData(result.data as Uint8ClampedArray<ArrayBuffer>, result.width, result.height));
      this.post({ type: 'done', id, bitmap, width: result.width, height: result.height }, [bitmap]);
    } catch (error) {
      this.post({ type: 'error', id, cancelled: error instanceof ProcessCancelled, message: String(error) });
    } finally {
      this.cancelled.delete(id);
    }
  }

  private async runRetouch(request: RetouchRequest): Promise<void> {
    const { id } = request;
    try {
      if (this.cancelled.delete(id)) throw new RetouchCancelled();
      const original = this.images.get(request.source);
      if (!original) throw new Error('origen sin cargar');
      const previousImage = request.patch ? this.images.get(request.patch.key) : null;
      if (request.patch && !previousImage) throw new Error('parche sin cargar');
      const input = {
        original,
        previous: request.patch && previousImage ? { patch: previousImage, rect: request.patch.rect, format: request.patch.format } : null,
        selection: request.selection,
      };
      const hooks = {
        onProgress: (value: number) => this.post({ type: 'progress', id, value }),
        isCancelled: () => this.cancelled.has(id),
        pause,
      };
      const output = request.mode === 'erase' ? await runErase(input, hooks) : await runRetouch(input, classicEngine, hooks);
      const blob = await encodePng(output.patch);
      this.post({ type: 'retouched', id, blob, rect: output.rect, format: output.format, width: output.patch.width, height: output.patch.height });
    } catch (error) {
      const cancelled = error instanceof RetouchCancelled;
      this.post({ type: 'error', id, cancelled, message: error instanceof Error ? error.name : String(error) });
    } finally {
      this.cancelled.delete(id);
    }
  }

  cancel(id: number): void {
    this.cancelled.add(id);
  }

  release(keys: readonly string[]): void {
    for (const key of keys) {
      this.images.delete(key);
      this.masks.delete(key);
    }
    for (const composite of [...this.composites.keys()]) {
      const [source, patch] = composite.split('|');
      if (keys.includes(source as string) || keys.includes(patch as string)) this.composites.delete(composite);
    }
  }
}
