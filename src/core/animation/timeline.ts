// Línea de tiempo del diseño entero: páginas una tras otra, transiciones entre ellas y los
// fotogramas de un vídeo o un GIF. Puro.
import { pageDuration, type NoxaraDocument, type Page, type TransitionType } from '../document/model';
import { TRANSITION_CURVE, cubicBezier } from './easing';

/** Una página dentro de lo que se exporta o se reproduce. */
export interface Segment {
  /** Índice en el documento. */
  pageIndex: number;
  /** Milisegundos desde el inicio de lo exportado. */
  start: number;
  duration: number;
  /** Transición al llegar a esta página desde la anterior exportada; `null` en la primera. */
  transition: { type: TransitionType; duration: number } | null;
}

export interface Timeline {
  segments: Segment[];
  /** Milisegundos en total. */
  total: number;
}

/** Inicio de cada página en el diseño entero (para las pistas de audio). */
export function pageOffsets(doc: Pick<NoxaraDocument, 'pages'>): number[] {
  const offsets: number[] = [];
  let at = 0;
  for (const page of doc.pages) {
    offsets.push(at);
    at += pageDuration(page);
  }
  return offsets;
}

export function documentDuration(doc: Pick<NoxaraDocument, 'pages'>): number {
  return doc.pages.reduce((sum, page) => sum + pageDuration(page), 0);
}

/** Línea de tiempo de las páginas elegidas, en su orden. */
export function buildTimeline(doc: Pick<NoxaraDocument, 'pages'>, pageIndices: readonly number[]): Timeline {
  const segments: Segment[] = [];
  let at = 0;
  for (const [position, index] of pageIndices.entries()) {
    const page = doc.pages[index];
    if (!page) continue;
    const duration = pageDuration(page);
    const transition =
      position > 0 && segments.length > 0 && page.transition.type !== 'none'
        ? { type: page.transition.type, duration: Math.min(page.transition.duration, duration) }
        : null;
    segments.push({ pageIndex: index, start: at, duration, transition });
    at += duration;
  }
  return { segments, total: at };
}

/** Número de fotogramas de una duración a unos fotogramas por segundo. */
export function frameCount(totalMs: number, fps: number): number {
  return Math.max(1, Math.ceil((totalMs * fps) / 1000 - 1e-9));
}

/** Instante (ms) del fotograma `index`. */
export function frameTime(index: number, fps: number): number {
  return (index * 1000) / fps;
}

/** Lo que hay que dibujar en un instante de la línea de tiempo. */
export interface FramePlan {
  segment: Segment;
  /** Milisegundos dentro de la página. */
  local: number;
  /** Mientras dura la transición: la página anterior (quieta en su final) y el avance de 0 a 1. */
  transition: { from: Segment; progress: number; type: TransitionType } | null;
}

export function planAt(timeline: Timeline, time: number): FramePlan | null {
  const { segments } = timeline;
  if (segments.length === 0) return null;
  let index = segments.findIndex((segment) => time < segment.start + segment.duration);
  if (index < 0) index = segments.length - 1;
  const segment = segments[index] as Segment;
  const local = Math.max(0, Math.min(segment.duration, time - segment.start));
  const previous = index > 0 ? (segments[index - 1] as Segment) : null;
  const transition =
    segment.transition && previous && local < segment.transition.duration
      ? { from: previous, progress: local / segment.transition.duration, type: segment.transition.type }
      : null;
  return { segment, local, transition };
}

/** Cómo se dibuja una capa durante una transición. Desplazamiento en fracción del ancho. */
export interface LayerLook {
  opacity: number;
  translateX: number;
  scale: number;
  /** Recorte por la izquierda y por la derecha, en fracción del ancho (barrido). */
  clipLeft: number;
  clipRight: number;
}

const STILL: LayerLook = { opacity: 1, translateX: 0, scale: 1, clipLeft: 0, clipRight: 0 };
const WIPE_CURVE = cubicBezier(0.42, 0, 0.58, 1);

/**
 * Capas de una transición al avanzar, con las mismas curvas y recorridos que la presentación
 * (`core/present/transitions.ts`). `outgoing: null` es que la página anterior se queda quieta.
 */
export function transitionLayers(type: TransitionType, progress: number): { incoming: LayerLook; outgoing: LayerLook | null } {
  const p = Math.min(1, Math.max(0, progress));
  const moving = TRANSITION_CURVE(p);
  switch (type) {
    case 'none':
      return { incoming: { ...STILL }, outgoing: null };
    case 'fade':
      return { incoming: { ...STILL, opacity: p }, outgoing: { ...STILL } };
    case 'slide':
      return { incoming: { ...STILL, translateX: 1 - moving }, outgoing: { ...STILL } };
    case 'push':
      return { incoming: { ...STILL, translateX: 1 - moving }, outgoing: { ...STILL, translateX: -moving } };
    case 'zoom':
      return {
        incoming: { ...STILL, scale: 0.82 + 0.18 * moving, opacity: moving },
        outgoing: { ...STILL, scale: 1 + 0.08 * moving, opacity: 1 - moving },
      };
    case 'wipe':
      return { incoming: { ...STILL, clipRight: 1 - WIPE_CURVE(p) }, outgoing: { ...STILL } };
  }
}

/** Formato corto de un tiempo: «1:05.3» o «4.0 s». */
export function formatTime(ms: number): string {
  const safe = Math.max(0, ms);
  const tenths = Math.floor(safe / 100) % 10;
  const seconds = Math.floor(safe / 1000);
  if (seconds < 60) return `${seconds}.${tenths} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${tenths}`;
}

/** Página de un segmento. */
export function segmentPage(doc: Pick<NoxaraDocument, 'pages'>, segment: Segment): Page {
  return doc.pages[segment.pageIndex] as Page;
}
