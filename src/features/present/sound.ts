// Sonido en el modo presentación (Etapa 10): cada página suena lo mismo que en la vista previa y en
// el vídeo exportado (pistas de audio del diseño y vídeos con sonido), con el mismo `AudioPlayer`.
// Suena una vez desde que llega la página; al cambiar de página se corta. Se puede silenciar.
import { timelineAudioItems } from '../../core/animation/media';
import { buildTimeline } from '../../core/animation/timeline';
import { pageDuration, type NoxaraDocument } from '../../core/document/model';
import { AudioPlayer, AudioSources } from '../../animation/audio';
import { getAsset } from '../../storage/assets';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

/** Lo último que se mandó a sonar: lo leen las pruebas. */
export let lastSound: { page: number; items: number; from: number; muted: boolean; scheduled?: boolean } | null = null;

export class PageSound {
  private readonly player = new AudioPlayer(new AudioSources(loadAsset));
  private page = -1;
  private startedAt = 0;
  private muted = false;
  private token = 0;
  private disposed = false;

  constructor(private readonly doc: NoxaraDocument) {}

  /** Empieza el sonido de una página desde `from` ms (0 al llegar). Fuera de rango, silencio. */
  async play(pageIndex: number, from = 0): Promise<void> {
    const token = ++this.token;
    this.player.stop();
    this.page = pageIndex;
    this.startedAt = performance.now() - from;
    const page = this.doc.pages[pageIndex];
    if (!page || this.disposed) return;
    const items = timelineAudioItems(this.doc, buildTimeline(this.doc, [pageIndex]));
    lastSound = { page: pageIndex, items: items.length, from, muted: this.muted };
    if (this.muted || items.length === 0 || from >= pageDuration(page)) return;
    await this.player.start(items, from);
    // Si mientras se decodificaba se cambió de página, lo que empezó se corta.
    if (token !== this.token || this.disposed) {
      this.player.stop();
      return;
    }
    lastSound = { page: pageIndex, items: items.length, from, muted: false, scheduled: this.player.now() !== null };
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    if (muted) {
      this.token += 1;
      this.player.stop();
      if (lastSound) lastSound = { ...lastSound, muted: true };
      return;
    }
    // Al quitar el silencio, sigue donde iría la página.
    if (this.page >= 0) void this.play(this.page, performance.now() - this.startedAt);
  }

  /** Milisegundos de la página según el reloj del audio, o `null` si no suena nada. */
  now(): number | null {
    return this.player.now();
  }

  dispose(): void {
    this.disposed = true;
    this.token += 1;
    this.player.dispose();
  }
}
