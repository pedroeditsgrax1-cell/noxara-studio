// Vista previa de la animación sobre el lienzo del editor (Etapa 9). Usa el mismo
// `FrameRenderer` que la exportación: lo que se ve al arrastrar el cabezal es lo que sale en el
// vídeo. Al reproducir, el reloj es el del audio si suena algo (así imagen y sonido van juntos).
import { timelineAudioItems } from '../core/animation/media';
import { buildTimeline } from '../core/animation/timeline';
import { pageDuration, type NoxaraDocument, type Page } from '../core/document/model';
import type { FrameRenderer } from '../editor-engine';
import { useAnimation } from '../state/animation';
import { AudioPlayer, AudioSources, type AssetLoader } from './audio';

/** Lado máximo del lienzo de la vista previa: en pantalla no hace falta más. */
const MAX_PREVIEW_SIDE = 2048;

export class PreviewController {
  private renderer: FrameRenderer | null = null;
  private rendererKey = '';
  private page: Page | null = null;
  private pageReady: Promise<void> = Promise.resolve();
  private sequence = 0;
  private rendering = false;
  private pendingTime: number | null = null;
  private frame = 0;
  private clockStart = 0;
  private clockFrom = 0;
  private readonly sources: AudioSources;
  private readonly player: AudioPlayer;
  private disposed = false;

  constructor(
    private readonly loadAsset: AssetLoader,
    private readonly target: HTMLCanvasElement,
  ) {
    this.sources = new AudioSources(loadAsset);
    this.player = new AudioPlayer(this.sources);
  }

  /** Prepara el renderizador para el documento, la página y el tamaño en pantalla. */
  async prepare(doc: NoxaraDocument, page: Page, cssWidth: number): Promise<void> {
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min((cssWidth * density) / doc.width, MAX_PREVIEW_SIDE / Math.max(doc.width, doc.height));
    const width = Math.max(1, Math.round(doc.width * scale));
    const height = Math.max(1, Math.round(doc.height * scale));
    const key = `${doc.width}x${doc.height}@${width}x${height}`;
    // Un cambio pequeño de zoom no merece volver a decodificar todo: se estira el lienzo.
    const [, size] = this.rendererKey.split('@');
    const known = Number(size?.split('x')[0] ?? 0);
    const close = this.rendererKey.startsWith(`${doc.width}x${doc.height}@`) && known > 0 && Math.abs(known - width) / known < 0.2;
    if (!close || !this.renderer) {
      this.renderer?.dispose();
      const { FrameRenderer } = await import('../editor-engine');
      if (this.disposed) return;
      this.renderer = new FrameRenderer(doc, this.loadAsset, { width, height, mode: 'exact', maxImageSide: MAX_PREVIEW_SIDE });
      this.rendererKey = key;
      this.page = null;
    }
    if (this.page === page) return this.pageReady;
    this.page = page;
    const renderer = this.renderer;
    const token = ++this.sequence;
    this.pageReady = renderer.setPage(page).catch(() => {
      // Si falla (un vídeo ilegible), la vista previa se queda con lo que pueda dibujar.
      if (token === this.sequence) this.page = null;
    });
    return this.pageReady;
  }

  private copy(source: HTMLCanvasElement): void {
    const target = this.target;
    if (target.width !== source.width || target.height !== source.height) {
      target.width = source.width;
      target.height = source.height;
    }
    const context = target.getContext('2d');
    context?.clearRect(0, 0, target.width, target.height);
    context?.drawImage(source, 0, 0);
  }

  /** Dibuja el instante exacto (vídeos incluidos). Si llegan muchos seguidos, solo el último. */
  async show(time: number): Promise<void> {
    this.pendingTime = time;
    if (this.rendering) return;
    this.rendering = true;
    try {
      while (this.pendingTime !== null && !this.disposed) {
        const next = this.pendingTime;
        this.pendingTime = null;
        await this.pageReady;
        const renderer = this.renderer;
        if (!renderer || !this.page) break;
        try {
          this.copy(await renderer.renderAt(next));
        } catch {
          // Cancelado por un cambio de página: se dibuja el siguiente.
        }
      }
    } finally {
      this.rendering = false;
    }
  }

  // ---- Reproducir ----

  get playing(): boolean {
    return this.frame !== 0;
  }

  /** Tamaño en pantalla de la página (lo pone la capa de vista previa). */
  cssSize: () => { width: number; height: number } = () => ({ width: 800, height: 800 });

  async play(doc: NoxaraDocument, pageIndex: number, from: number): Promise<void> {
    this.stopLoop();
    const target = doc.pages[pageIndex];
    if (!target) return;
    const size = this.cssSize();
    await this.prepare(doc, target, size.width);
    await this.pageReady;
    const page = doc.pages[pageIndex];
    const renderer = this.renderer;
    if (!page || !renderer || this.disposed) return;
    const duration = pageDuration(page);
    const start = from >= duration - 1 ? 0 : from;
    // El vídeo arranca en su sitio antes de que corra el reloj.
    await renderer.renderAt(start).then((element) => this.copy(element)).catch(() => undefined);
    const timeline = buildTimeline(doc, [pageIndex]);
    await this.player.start(timelineAudioItems(doc, timeline), start);
    this.clockStart = performance.now();
    this.clockFrom = start;
    useAnimation.setState({ time: start, playing: true, previewing: true });
    const tick = () => {
      if (this.disposed) return;
      const audioNow = this.player.now();
      const now = Math.min(duration, audioNow ?? this.clockFrom + (performance.now() - this.clockStart));
      const at = Math.max(0, now);
      renderer.syncVideos(at, true);
      this.copy(renderer.renderNow(at));
      useAnimation.setState({ time: at });
      if (at >= duration) {
        this.stop();
        void this.show(duration);
        return;
      }
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Para la reproducción y deja el cabezal donde iba. */
  stop(): void {
    this.stopLoop();
    this.player.stop();
    this.renderer?.syncVideos(0, false);
    if (useAnimation.getState().playing) useAnimation.setState({ playing: false });
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.player.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
