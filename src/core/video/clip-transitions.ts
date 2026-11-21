// Transiciones entre clips de una misma pista (mejora, bloque 2). Puro. El clip que entra se
// compone sobre el que sale, que se queda quieto en su último instante mientras dura (como las
// transiciones de página de la Etapa 9).
import { LEGACY_CLIP_TRANSITIONS, pageDuration, type ClipTransitionType, type Page } from '../document/model';
import type { Pose } from '../animation/evaluate';
import { ease, TRANSITION_CURVE } from '../animation/easing';
import { transitionLayers } from '../animation/timeline';
import type { PixelFx } from './effects';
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
  const frame = clipTransitionFrame(type, progress, pageWidth, pageWidth, reducedMotion);
  return { incoming: frame.incoming, outgoing: frame.outgoing };
}

export interface TransitionFrame {
  incoming: Pose;
  outgoing: Pose;
  /** Píxeles de cada clip (barridos, desenfoque, destello); `null` si no hace falta. */
  incomingFx: Partial<PixelFx> | null;
  outgoingFx: Partial<PixelFx> | null;
}

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Pose y píxeles de los dos clips con un avance de 0 a 1 (mejora, bloque 7: barridos en cuatro
 * direcciones, giro, desenfoque, destello, zoom rápido y deslizar con rebote). Con «reducir
 * movimiento», todo lo que se mueve pasa a fundido.
 */
export function clipTransitionFrame(type: ClipTransitionType, progress: number, pageWidth: number, pageHeight: number, reducedMotion = false): TransitionFrame {
  const p = Math.min(1, Math.max(0, progress));
  const kind = reducedMotion && type !== 'dip' ? 'fade' : type;
  if (!LEGACY_CLIP_TRANSITIONS.includes(kind)) return newTransition(kind, p, pageWidth, pageHeight);
  return { ...legacyPoses(kind, p, pageWidth), incomingFx: null, outgoingFx: null };
}

function newTransition(kind: ClipTransitionType, p: number, pageWidth: number, pageHeight: number): TransitionFrame {
  const m = TRANSITION_CURVE(p);
  const side = Math.min(pageWidth, pageHeight);
  const still: TransitionFrame = { incoming: { ...REST }, outgoing: { ...REST }, incomingFx: null, outgoingFx: null };
  switch (kind) {
    case 'wipe-left':
      return { ...still, incomingFx: { clip: { left: 1 - m, top: 0, right: 1, bottom: 1 } } };
    case 'wipe-right':
      return { ...still, incomingFx: { clip: { left: 0, top: 0, right: m, bottom: 1 } } };
    case 'wipe-up':
      return { ...still, incomingFx: { clip: { left: 0, top: 1 - m, right: 1, bottom: 1 } } };
    case 'wipe-down':
      return { ...still, incomingFx: { clip: { left: 0, top: 0, right: 1, bottom: m } } };
    case 'spin':
      return {
        ...still,
        incoming: { ...REST, rotation: -120 * (1 - m) + 0, scale: 0.35 + 0.65 * m, opacity: smooth(0, 0.45, p) },
        outgoing: { ...REST, rotation: 120 * m, scale: 1 - 0.65 * m, opacity: 1 - smooth(0.4, 1, p) },
      };
    case 'blur': {
      const radius = side * 0.035;
      return {
        incoming: { ...REST, opacity: smooth(0.25, 0.75, p) },
        outgoing: { ...REST },
        incomingFx: { blur: radius * Math.min(1, 2 * (1 - p)) },
        outgoingFx: { blur: radius * Math.min(1, 2 * p) },
      };
    }
    case 'flash':
      return {
        incoming: { ...REST, opacity: p >= 0.5 ? 1 : 0 },
        outgoing: { ...REST, opacity: p < 0.5 ? 1 : 0 },
        incomingFx: { flash: p >= 0.5 ? Math.min(1, 2 * (1 - p)) : 1 },
        outgoingFx: { flash: Math.min(1, 2 * p) },
      };
    case 'zoom-in': {
      const radius = side * 0.025;
      return {
        incoming: { ...REST, scale: 1.35 - 0.35 * m, opacity: smooth(0.3, 0.6, p) },
        outgoing: { ...REST, scale: 1 + 0.9 * m, opacity: 1 - smooth(0.45, 0.75, p) },
        incomingFx: { blur: radius * (1 - m) },
        outgoingFx: { blur: radius * m },
      };
    }
    case 'bounce':
      return { ...still, incoming: { ...REST, dx: pageWidth * (1 - ease('back', p)) + 0 } };
    default:
      return still;
  }
}

function legacyPoses(kind: ClipTransitionType, p: number, pageWidth: number): { incoming: Pose; outgoing: Pose } {
  if (kind === 'dip') {
    return { incoming: { ...REST, opacity: Math.max(0, 2 * p - 1) }, outgoing: { ...REST, opacity: Math.max(0, 1 - 2 * p) } };
  }
  const layers = transitionLayers(kind as 'fade' | 'slide' | 'push' | 'zoom', p);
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
