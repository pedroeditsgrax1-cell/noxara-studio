// Transiciones entre clips de una misma pista (mejora, bloque 2). Puro. El clip que entra se
// compone sobre el que sale, que se queda quieto en su último instante mientras dura (como las
// transiciones de página de la Etapa 9).
import { pageDuration, type ClipTransitionType, type Page } from '../document/model';
import type { Pose } from '../animation/evaluate';
import { transitionLayers } from '../animation/timeline';
import { clipEnd, clipStart, isOpenEnded, resolveTracks } from './tracks';

export interface TransitionLink {
  /** Clip que sale. */
  from: string;
  /** Clip que entra (el que lleva la transición). */
  to: string;
  start: number;
  duration: number;
  type: ClipTransitionType;
}

const REST: Pose = { dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1 };

/** Cómo se ven los dos clips con un avance de 0 a 1. */
export function clipTransitionPoses(type: ClipTransitionType, progress: number, pageWidth: number, reducedMotion = false): { incoming: Pose; outgoing: Pose } {
  const p = Math.min(1, Math.max(0, progress));
  const kind = reducedMotion && type !== 'dip' ? 'fade' : type;
  if (kind === 'dip') {
    return { incoming: { ...REST, opacity: Math.max(0, 2 * p - 1) }, outgoing: { ...REST, opacity: Math.max(0, 1 - 2 * p) } };
  }
  const layers = transitionLayers(kind, p);
  const toPose = (look: { opacity: number; translateX: number; scale: number }): Pose => ({ ...REST, dx: look.translateX * pageWidth + 0, opacity: look.opacity, scale: look.scale });
  return { incoming: toPose(layers.incoming), outgoing: layers.outgoing ? toPose(layers.outgoing) : { ...REST } };
}

const cache = new WeakMap<Page, TransitionLink[]>();

/** Transiciones que se ven en la página: un clip con transición pegado al anterior de su pista. */
export function transitionLinks(page: Page): TransitionLink[] {
  const known = cache.get(page);
  if (known) return known;
  const duration = pageDuration(page);
  const links: TransitionLink[] = [];
  for (const track of resolveTracks(page)) {
    for (let index = 1; index < track.clips.length; index += 1) {
      const incoming = track.clips[index];
      const outgoing = track.clips[index - 1];
      if (!incoming?.transition || !outgoing || isOpenEnded(outgoing)) continue;
      const start = clipStart(incoming);
      const outEnd = clipEnd(outgoing, duration);
      if (Math.abs(outEnd - start) > 1) continue;
      const length = Math.min(incoming.transition.duration, clipEnd(incoming, duration) - start, outEnd - clipStart(outgoing));
      if (length <= 0) continue;
      links.push({ from: outgoing.id, to: incoming.id, start, duration: length, type: incoming.transition.type });
    }
  }
  cache.set(page, links);
  return links;
}
