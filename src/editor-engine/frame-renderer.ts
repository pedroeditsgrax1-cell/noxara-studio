// Dibuja una página en cualquier instante de su línea de tiempo. Un solo lienzo para todos los
// fotogramas (y todas las páginas): los objetos se crean una vez por página y en cada fotograma
// solo cambian su posición, tamaño, giro y opacidad según el evaluador de `core/animation`.
// Lo usan la vista previa del lienzo, la presentación y la exportación de vídeo y GIF.
import type { FabricObject } from 'fabric';
import { REST_POSE, pageFrame, type PageFrame, type Pose } from '../core/animation/evaluate';
import { videoMediaTime } from '../core/animation/media';
import { imageKey } from '../core/photo/keys';
import { pageDuration, pageImageUses, walkObjects, type NoxaraDocument, type Page, type VideoObject } from '../core/document/model';
import { isFrozen, speedOf } from '../core/video/clip-media';
import { NoxaraError } from '../core/errors';
import { createNode, nodeId, type ConvertContext, type VideoProvider } from './convert';
import { loadFonts } from './fonts';
import { ImageStore } from './image-store';
import { PageCanvas, drawDirectly } from './render-page';
import { VideoStore, seekVideo, type VideoBox } from './video-store';

const MAX_BITMAP_SIDE = 16384;
const EDIT_EXPORT_CAP = 6000;
/** En vivo un vídeo se corrige si se desvía más que esto del instante que le toca. */
const LIVE_DRIFT_S = 0.12;
/** Al revés o congelado se busca el fotograma cuando se aleja más de esto (unos dos fotogramas). */
const STEP_DRIFT_S = 0.03;

export interface FrameRendererOptions {
  /** Medidas del lienzo en píxeles; el documento se estira a ellas (como mucho medio píxel). */
  width: number;
  height: number;
  /**
   * `exact`: cada fotograma espera a que cada vídeo esté en su instante (exportar, arrastrar el
   * cabezal). `live`: los vídeos se reproducen solos y se corrigen si se desvían (reproducir).
   */
  mode: 'exact' | 'live';
  reducedMotion?: boolean;
  signal?: AbortSignal;
  /** Lado máximo de las imágenes: en pantalla basta con menos que al exportar. */
  maxImageSide?: number;
  /** Sin papel ni fondo de página: fotogramas transparentes (GIF con transparencia, Etapa 10). */
  bare?: boolean;
}

interface Base {
  left: number;
  top: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}

interface VideoSlot {
  node: VideoBox;
  model: VideoObject;
  element: HTMLVideoElement | null;
  /** Objeto de primer nivel que lo contiene (el que tiene tramo y pose). */
  top: string;
}

/** Ids de los videos de cada objeto de primer nivel (un grupo puede llevar varios). */
function videoOwners(page: Page): Map<string, string> {
  const owners = new Map<string, string>();
  for (const object of page.objects) walkObjects([object], (inner) => inner.type === 'video' && owners.set(inner.id, object.id));
  return owners;
}

export class FrameRenderer {
  readonly canvas: PageCanvas;
  private readonly images: ImageStore;
  private readonly videos: VideoStore;
  private readonly bases = new Map<string, { node: FabricObject; base: Base }>();
  private slots: VideoSlot[] = [];
  private current: Page | null = null;
  private disposed = false;

  constructor(
    private readonly doc: NoxaraDocument,
    private readonly loadAsset: (assetId: string) => Promise<Blob | undefined>,
    private readonly options: FrameRendererOptions,
  ) {
    const maxSide = options.maxImageSide ?? MAX_BITMAP_SIDE;
    this.images = new ImageStore(loadAsset, {
      maxSide,
      svgSide: Math.max(1, Math.round(Math.max(options.width, options.height))),
      editCap: Math.min(EDIT_EXPORT_CAP, Math.max(maxSide, 2048)),
    });
    this.videos = new VideoStore(loadAsset);
    this.canvas = new PageCanvas(document.createElement('canvas'), {
      width: Math.max(1, Math.round(options.width)),
      height: Math.max(1, Math.round(options.height)),
      enableRetinaScaling: false,
      renderOnAddRemove: false,
    });
    this.canvas.setViewportTransform([options.width / doc.width, 0, 0, options.height / doc.height, 0, 0]);
  }

  get element(): HTMLCanvasElement {
    return this.canvas.getElement();
  }

  get page(): Page | null {
    return this.current;
  }

  /** ¿Hay vídeos en la página? */
  get hasVideo(): boolean {
    return this.slots.length > 0;
  }

  private stopIfCancelled(): void {
    if (this.options.signal?.aborted || this.disposed) throw new NoxaraError('export-cancelled');
  }

  /** Prepara la página: tipografías, imágenes y vídeos listos y los objetos creados una vez. */
  async setPage(page: Page): Promise<void> {
    this.clear();
    this.current = page;
    const uses = pageImageUses(page);
    await loadFonts(page.objects, this.loadAsset);
    this.stopIfCancelled();
    const decoded = await Promise.all(uses.map((use) => this.images.getFor(use.src, use.edit)));
    this.stopIfCancelled();
    if (decoded.includes(null)) throw new NoxaraError('noxara-missing-asset');
    // Lo de otras páginas ya no se pinta: se suelta.
    this.images.retain(new Set(uses.map((use) => imageKey(use.src, use.edit))));
    const background = page.background.type === 'image' ? await this.images.getFor(page.background.src, page.background.edit) : null;
    this.canvas.look = {
      width: this.doc.width,
      height: this.doc.height,
      background: page.background,
      image: background,
      ...(this.options.bare ? { bare: true, paper: null } : {}),
    };

    const pending: Promise<void>[] = [];
    const slots: VideoSlot[] = [];
    const owners = videoOwners(page);
    const provider: VideoProvider = {
      attach: (node, model) => {
        const slot: VideoSlot = { node, model, element: null, top: owners.get(model.id) ?? model.id };
        slots.push(slot);
        pending.push(
          this.videos.element(model.src, this.options.signal).then((element) => {
            slot.element = element;
            if (element) node.preview = { source: element, width: element.videoWidth, height: element.videoHeight, close: () => undefined };
          }),
        );
      },
    };
    const context: ConvertContext = { images: this.images, readOnly: true, onImageReady: () => undefined, videos: provider };
    const nodes = page.objects.map((model) => createNode(model, context));
    nodes.forEach(drawDirectly);
    await Promise.all(uses.map((use) => this.images.getFor(use.src, use.edit)));
    await Promise.all(pending);
    this.stopIfCancelled();
    this.slots = slots;
    if (slots.some((slot) => !slot.element)) throw new NoxaraError('video-unreadable');
    for (const node of nodes) {
      const id = nodeId(node);
      if (!id) continue;
      this.bases.set(id, {
        node,
        base: { left: node.left, top: node.top, angle: node.angle, scaleX: node.scaleX, scaleY: node.scaleY, opacity: node.opacity },
      });
    }
    this.canvas.add(...nodes);
  }

  private clear(): void {
    for (const slot of this.slots) if (slot.element) this.videos.release(slot.element);
    this.slots = [];
    this.bases.clear();
    this.canvas.fx = null;
    this.canvas.clear();
    this.current = null;
  }

  private posesAt(t: number): Map<string, Pose> {
    return this.frameAt(t).poses;
  }

  /** Poses y efectos de píxeles del instante t (evaluador único; mejora, bloque 7). */
  private frameAt(t: number): PageFrame {
    const page = this.current;
    if (!page) return { poses: new Map(), looks: new Map() };
    return pageFrame(page, t, {
      pageWidth: this.doc.width,
      pageHeight: this.doc.height,
      pageDuration: pageDuration(page),
      reducedMotion: this.options.reducedMotion,
    });
  }

  /** ¿Se ve el video del hueco en t? Uno fuera de su tramo no se busca ni se reproduce. */
  private visible(slot: VideoSlot, poses: ReadonlyMap<string, Pose>): boolean {
    const pose = poses.get(slot.top);
    return !pose || pose.opacity > 0;
  }

  private applyPoses(t: number, known?: PageFrame): void {
    if (!this.current) return;
    const frame = known ?? this.frameAt(t);
    const poses = frame.poses;
    this.canvas.fx = frame.looks;
    for (const [id, { node, base }] of this.bases) {
      const pose: Pose = poses.get(id) ?? REST_POSE;
      node.set({
        left: base.left + pose.dx,
        top: base.top + pose.dy,
        angle: base.angle + pose.rotation,
        scaleX: base.scaleX * pose.scale,
        scaleY: base.scaleY * pose.scale,
        opacity: base.opacity * pose.opacity,
      });
    }
  }

  /** El fotograma exacto del instante t (ms de la página): espera a cada vídeo en su instante. */
  async renderAt(t: number): Promise<HTMLCanvasElement> {
    this.stopIfCancelled();
    const frame = this.frameAt(t);
    const poses = frame.poses;
    await Promise.all(
      this.slots.map((slot) =>
        slot.element && this.visible(slot, poses) ? seekVideo(slot.element, videoMediaTime(slot.model, t), this.options.signal) : undefined,
      ),
    );
    this.stopIfCancelled();
    this.applyPoses(t, frame);
    this.canvas.renderAll();
    return this.element;
  }

  /** Dibuja ya, con los vídeos donde estén (reproducción en vivo). */
  renderNow(t: number): HTMLCanvasElement {
    this.applyPoses(t);
    this.canvas.renderAll();
    return this.element;
  }

  /**
   * Reproducción en vivo: arranca, para o corrige cada vídeo para que vaya con el instante t. Con
   * velocidad usa `playbackRate`; al revés o congelado no se puede reproducir hacia atrás, así que
   * se busca el fotograma en cada vuelta (la vista previa puede ir a saltos; la exportación no).
   */
  syncVideos(t: number, playing: boolean): void {
    const poses = this.posesAt(t);
    for (const slot of this.slots) {
      const video = slot.element;
      if (!video) continue;
      const target = videoMediaTime(slot.model, t) / 1000;
      if (!playing || !this.visible(slot, poses)) {
        if (!video.paused) video.pause();
        continue;
      }
      const model = slot.model;
      if (model.reverse || isFrozen(model)) {
        if (!video.paused) video.pause();
        if (!video.seeking && Math.abs(video.currentTime - target) > STEP_DRIFT_S) video.currentTime = target;
        continue;
      }
      const rate = speedOf(model);
      if (video.playbackRate !== rate) video.playbackRate = rate;
      if (Math.abs(video.currentTime - target) > LIVE_DRIFT_S * Math.max(1, rate)) video.currentTime = target;
      const ended = !model.loop && target >= (model.trimEnd - 5) / 1000;
      if (ended) {
        if (!video.paused) video.pause();
      } else if (video.paused) {
        void video.play().catch(() => undefined);
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.images.dispose();
    this.videos.dispose();
    void this.canvas.dispose();
  }
}

/** Un fotograma como imagen quieta (para la transición de la página anterior). */
export async function snapshot(element: HTMLCanvasElement): Promise<ImageBitmap> {
  return createImageBitmap(element);
}
