// Imágenes de las diapositivas para el modo presentación. Se dibujan con el mismo motor que el
// PNG exportado (fuentes reales, fotos editadas, parches), a la medida de la pantalla, de una en
// una y empezando por la que se ve. Mientras tanto se muestra la vista previa SVG.
import type { NoxaraDocument, Page } from '../../core/document/model';
import { rasterPlan } from '../../core/export/plan';
import { renderPageSvg, svgDataUrl } from '../../core/preview/svg';
import { getAsset } from '../../storage/assets';

/** Más que el doble de la pantalla no se nota y gasta memoria. */
const MAX_SCALE = 2;
/** Diapositivas que se guardan dibujadas a la vez. */
const MAX_CACHED = 12;

export function screenScale(doc: Pick<NoxaraDocument, 'width' | 'height'>): number {
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const width = (typeof screen === 'undefined' ? 1920 : Math.max(screen.width, window.innerWidth)) * ratio;
  const height = (typeof screen === 'undefined' ? 1080 : Math.max(screen.height, window.innerHeight)) * ratio;
  const wanted = Math.min(MAX_SCALE, width / doc.width, height / doc.height);
  return rasterPlan(doc, wanted).scale;
}

export class SlideCache {
  private readonly urls = new Map<Page, string>();
  private readonly failed = new Set<Page>();
  private readonly placeholders = new Map<Page, string>();
  private queue: Page[] = [];
  private running = false;
  private disposed = false;
  private readonly listeners = new Set<(page: Page) => void>();

  constructor(
    private readonly doc: NoxaraDocument,
    private readonly scale: number,
  ) {}

  /** Imagen dibujada si ya está; si no, `null`. */
  ready(page: Page): string | null {
    return this.urls.get(page) ?? null;
  }

  /** Lo mejor que hay ya: la imagen dibujada o la vista previa SVG. */
  best(page: Page): string {
    const url = this.urls.get(page);
    if (url) return url;
    let placeholder = this.placeholders.get(page);
    if (!placeholder) {
      placeholder = svgDataUrl(renderPageSvg(this.doc, page, { maxSize: 1280 }));
      this.placeholders.set(page, placeholder);
    }
    return placeholder;
  }

  onReady(listener: (page: Page) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Pide estas páginas, la primera antes que las demás. */
  want(pages: readonly (Page | undefined)[]): void {
    const fresh = pages.filter((page): page is Page => page !== undefined && !this.urls.has(page) && !this.failed.has(page));
    this.queue = [...fresh, ...this.queue.filter((page) => !fresh.includes(page))];
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const { renderPageBlob } = await import('../../editor-engine');
      while (!this.disposed) {
        const page = this.queue.shift();
        if (!page) break;
        if (this.urls.has(page)) continue;
        try {
          const blob = await renderPageBlob(this.doc, page, async (id) => (await getAsset(id))?.blob, { scale: this.scale, type: 'image/png' });
          if (this.disposed) break;
          this.urls.set(page, URL.createObjectURL(blob));
          this.trim(page);
          for (const listener of this.listeners) listener(page);
        } catch {
          // Si falta una imagen o no hay memoria, se queda la vista previa.
          this.failed.add(page);
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Suelta las más antiguas para no acumular memoria en presentaciones largas. */
  private trim(keep: Page): void {
    while (this.urls.size > MAX_CACHED) {
      const [oldest] = [...this.urls.keys()].filter((page) => page !== keep);
      if (!oldest) return;
      URL.revokeObjectURL(this.urls.get(oldest) as string);
      this.urls.delete(oldest);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    this.listeners.clear();
    this.queue = [];
  }
}
