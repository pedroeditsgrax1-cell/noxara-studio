// Animaciones de objetos y vídeos en el modo presentación (Etapa 9). Usa el mismo evaluador y el
// mismo `FrameRenderer` que la línea de tiempo y la exportación. La página se reproduce una vez
// desde que llega y se queda en su último fotograma. Con «reducir movimiento», solo fundidos.
import { pageDuration, type NoxaraDocument, type Page } from '../../core/document/model';
import type { FrameRenderer } from '../../editor-engine';
import { getAsset } from '../../storage/assets';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export class MotionPlayer {
  private renderer: FrameRenderer | null = null;
  private current: Page | null = null;
  private frame = 0;
  private token = 0;
  private disposed = false;

  constructor(
    private readonly doc: NoxaraDocument,
    private readonly scale: number,
    private readonly reducedMotion: boolean,
  ) {}

  private async ready(page: Page): Promise<FrameRenderer> {
    if (!this.renderer) {
      const { FrameRenderer } = await import('../../editor-engine');
      this.renderer = new FrameRenderer(this.doc, loadAsset, {
        width: Math.max(1, Math.round(this.doc.width * this.scale)),
        height: Math.max(1, Math.round(this.doc.height * this.scale)),
        mode: 'live',
        reducedMotion: this.reducedMotion,
        maxImageSide: 4096,
      });
    }
    if (this.current !== page) {
      await this.renderer.setPage(page);
      this.current = page;
    }
    return this.renderer;
  }

  /** Dibuja el primer fotograma en `target` y reproduce la página. Devuelve al tener el primero. */
  async start(page: Page, target: HTMLCanvasElement): Promise<boolean> {
    this.stop();
    const token = ++this.token;
    let renderer: FrameRenderer;
    try {
      renderer = await this.ready(page);
    } catch {
      return false;
    }
    if (token !== this.token || this.disposed) return false;
    const draw = (source: HTMLCanvasElement) => {
      if (target.width !== source.width || target.height !== source.height) {
        target.width = source.width;
        target.height = source.height;
      }
      target.getContext('2d')?.drawImage(source, 0, 0);
    };
    draw(await renderer.renderAt(0));
    if (token !== this.token) return false;
    const duration = pageDuration(page);
    const began = performance.now();
    const tick = () => {
      if (token !== this.token || this.disposed) return;
      const t = Math.min(duration, performance.now() - began);
      renderer.syncVideos(t, t < duration);
      draw(renderer.renderNow(t));
      if (t < duration) this.frame = requestAnimationFrame(tick);
      else this.frame = 0;
    };
    this.frame = requestAnimationFrame(tick);
    return true;
  }

  /** Para la reproducción: lo último dibujado se queda en su lienzo. */
  stop(): void {
    this.token += 1;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.renderer?.syncVideos(0, false);
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
