// Vídeos del lienzo: el fotograma quieto que se ve en el editor y en el PNG/PDF, y los
// elementos <video> que se mueven en la vista previa, la presentación y la exportación.
// El navegador decodifica; aquí solo se pide el fotograma justo y se espera a que llegue.
import { assetIdFromRef, type VideoObject } from '../core/document/model';
import { NoxaraError } from '../core/errors';
import { mediaAtLocal } from '../core/video/clip-media';
import { ImageBox } from './image-object';
import type { PreviewImage } from './image-store';

/** Lado máximo del fotograma quieto del editor: más no se notaría y ocupa memoria. */
const POSTER_SIDE = 1920;
/**
 * Medio milisegundo por delante del instante pedido: el navegador muestra el fotograma que
 * contiene ese instante, y en una frontera exacta un redondeo podría darle el anterior.
 */
const SEEK_NUDGE_S = 0.0005;
const LOAD_TIMEOUT_MS = 20000;

/** Vídeo del lienzo: una imagen cuya fuente puede ser un fotograma quieto o un <video>. */
export class VideoBox extends ImageBox {
  static type = 'noxara-video';
  /** Clave del fotograma pedido (recurso e instante): uno que llegue tarde con otra clave no vale. */
  wantedFrame: string | null = null;
}

function once(target: EventTarget, events: string[], timeout: number, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => finish(() => reject(new NoxaraError('video-unreadable'))), timeout);
    const handlers = events.map((name) => {
      const handler = () => finish(() => (name === 'error' ? reject(new NoxaraError('video-unreadable')) : resolve(name)));
      target.addEventListener(name, handler);
      return [name, handler] as const;
    });
    const onAbort = () => finish(() => reject(new NoxaraError('export-cancelled')));
    signal?.addEventListener('abort', onAbort);
    function finish(done: () => void) {
      window.clearTimeout(timer);
      for (const [name, handler] of handlers) target.removeEventListener(name, handler);
      signal?.removeEventListener('abort', onAbort);
      done();
    }
  });
}

/** Espera a que el vídeo tenga el fotograma actual listo para dibujarse. */
export async function videoReady(video: HTMLVideoElement, signal?: AbortSignal): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.seeking) return;
  await once(video, ['loadeddata', 'seeked', 'error'], LOAD_TIMEOUT_MS, signal);
  if (video.seeking) await once(video, ['seeked', 'error'], LOAD_TIMEOUT_MS, signal);
}

/**
 * Lleva el vídeo exactamente al fotograma de `ms` (milisegundos del archivo) y espera a que
 * esté decodificado. Se usa `currentTime` y el evento `seeked`: el navegador decodifica desde
 * el fotograma clave anterior y entrega el fotograma exacto (ver CONSTRUCCION.md, Etapa 9).
 */
export async function seekVideo(video: HTMLVideoElement, ms: number, signal?: AbortSignal): Promise<void> {
  if (video.readyState < HTMLMediaElement.HAVE_METADATA) await once(video, ['loadedmetadata', 'error'], LOAD_TIMEOUT_MS, signal);
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const target = Math.max(0, Math.min(ms / 1000 + SEEK_NUDGE_S, duration > 0 ? duration - SEEK_NUDGE_S : Number.MAX_VALUE));
  if (Math.abs(video.currentTime - target) < 1e-6 && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  const done = once(video, ['seeked', 'error'], LOAD_TIMEOUT_MS, signal);
  video.currentTime = target;
  await done;
}

function newVideoElement(url: string): HTMLVideoElement {
  const video = document.createElement('video');
  // El sonido lo pone `AudioPlayer` (con el tono conservado, bloque 6); este video va mudo, pero
  // si algún día sonara, con `playbackRate` tampoco cambiaría de tono.
  video.muted = true;
  video.preservesPitch = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = url;
  return video;
}

/** Suelta un <video>: sin esto el navegador sigue reservando su decodificador. */
export function releaseVideo(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export class VideoStore {
  private readonly urls = new Map<string, Promise<string | null>>();
  private readonly posters = new Map<string, Promise<PreviewImage | null>>();
  private readonly elements = new Set<HTMLVideoElement>();
  private disposed = false;

  constructor(private readonly loadAsset: (assetId: string) => Promise<Blob | undefined>) {}

  /** URL temporal del archivo: una por recurso, mientras viva el almacén. */
  url(src: string): Promise<string | null> {
    const assetId = assetIdFromRef(src);
    if (!assetId) return Promise.resolve(null);
    let entry = this.urls.get(assetId);
    if (!entry) {
      entry = this.loadAsset(assetId).then((blob) => (blob && !this.disposed ? URL.createObjectURL(blob) : null));
      this.urls.set(assetId, entry);
    }
    return entry;
  }

  /** Un <video> nuevo y propio (cada objeto el suyo: dos objetos pueden ir en momentos distintos). */
  async element(src: string, signal?: AbortSignal): Promise<HTMLVideoElement | null> {
    const url = await this.url(src);
    if (!url || this.disposed) return null;
    const video = newVideoElement(url);
    this.elements.add(video);
    await videoReady(video, signal);
    return video;
  }

  /** El fotograma de un instante del archivo, como imagen quieta (editor, PNG, PDF y miniaturas). */
  posterFor(src: string, ms: number): Promise<PreviewImage | null> {
    const key = `${src}@${Math.round(ms)}`;
    let entry = this.posters.get(key);
    if (!entry) {
      entry = this.capture(src, ms).catch(() => null);
      this.posters.set(key, entry);
    }
    return entry;
  }

  private async capture(src: string, ms: number): Promise<PreviewImage | null> {
    const video = await this.element(src);
    if (!video) return null;
    try {
      await seekVideo(video, ms);
      const longest = Math.max(video.videoWidth, video.videoHeight, 1);
      const scale = Math.min(1, POSTER_SIDE / longest);
      const bitmap = await createImageBitmap(video, {
        resizeWidth: Math.max(1, Math.round(video.videoWidth * scale)),
        resizeHeight: Math.max(1, Math.round(video.videoHeight * scale)),
        resizeQuality: 'high',
      });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } finally {
      this.release(video);
    }
  }

  release(video: HTMLVideoElement): void {
    releaseVideo(video);
    this.elements.delete(video);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const video of this.elements) releaseVideo(video);
    this.elements.clear();
    for (const entry of this.posters.values()) void entry.then((poster) => poster?.close());
    this.posters.clear();
    for (const entry of this.urls.values()) void entry.then((url) => url && URL.revokeObjectURL(url));
    this.urls.clear();
  }
}

/**
 * Fotograma quieto de un vídeo del lienzo: el del primer instante que se ve (al revés, el final
 * del recorte; congelado, el fotograma congelado).
 */
export function posterTime(model: Pick<VideoObject, 'trimStart' | 'trimEnd' | 'loop' | 'speed' | 'reverse' | 'freezeAt'>): number {
  return mediaAtLocal(model, 0);
}

/** Pone a cada vídeo su fotograma quieto. `ready()` espera a todos los pedidos. */
export class PosterProvider {
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly store: VideoStore,
    private readonly onReady: () => void,
  ) {}

  attach(node: VideoBox, model: VideoObject): void {
    const time = posterTime(model);
    const key = `${model.src}@${Math.round(time)}`;
    if (node.wantedFrame === key) return;
    node.wantedFrame = key;
    const work = this.store.posterFor(model.src, time).then((poster) => {
      if (node.wantedFrame !== key || !poster) return;
      node.preview = poster;
      node.set('dirty', true);
      let parent = node.group;
      while (parent) {
        parent.set('dirty', true);
        parent = parent.group;
      }
      this.onReady();
    });
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }

  async ready(): Promise<void> {
    while (this.pending.size > 0) await Promise.all([...this.pending]);
  }
}
