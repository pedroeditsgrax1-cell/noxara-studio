// Transiciones del modo presentación como fotogramas clave (Web Animations). Puro: el
// componente solo los aplica a la página que entra y, si hace falta, a la que sale.
import type { PageTransition, TransitionType } from '../document/model';

/** 1 al avanzar, -1 al retroceder: las transiciones con movimiento cambian de lado. */
export type Direction = 1 | -1;

export type Frames = Record<string, string | number>[];

export interface TransitionPlan {
  /** Lo que se aplica de verdad (con movimiento reducido puede ser otro tipo). */
  type: TransitionType;
  duration: number;
  easing: string;
  incoming: Frames;
  /** La página que sale; `null` si se queda quieta debajo. */
  outgoing: Frames | null;
}

/** Con «reducir movimiento» nada se desplaza ni crece: como mucho, un fundido corto. */
export const REDUCED_MOTION_MAX_MS = 400;
const MOVING: readonly TransitionType[] = ['slide', 'push', 'zoom', 'wipe'];

/** Tipo que se usa de verdad según la preferencia de movimiento. */
export function effectiveTransition(type: TransitionType, reducedMotion: boolean): TransitionType {
  return reducedMotion && MOVING.includes(type) ? 'fade' : type;
}

/** Plan de la transición al llegar a una página, o `null` si el cambio es instantáneo. */
export function transitionPlan(transition: PageTransition, direction: Direction, reducedMotion: boolean): TransitionPlan | null {
  const type = effectiveTransition(transition.type, reducedMotion);
  if (type === 'none') return null;
  const duration = reducedMotion ? Math.min(transition.duration, REDUCED_MOTION_MAX_MS) : transition.duration;
  const from = `${direction * 100}%`;
  const to = `${direction * -100}%`;
  const base = { type, duration, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' };
  switch (type) {
    case 'fade':
      return { ...base, easing: 'linear', incoming: [{ opacity: 0 }, { opacity: 1 }], outgoing: null };
    case 'slide':
      return { ...base, incoming: [{ transform: `translateX(${from})` }, { transform: 'translateX(0)' }], outgoing: null };
    case 'push':
      return {
        ...base,
        incoming: [{ transform: `translateX(${from})` }, { transform: 'translateX(0)' }],
        outgoing: [{ transform: 'translateX(0)' }, { transform: `translateX(${to})` }],
      };
    case 'zoom':
      return {
        ...base,
        incoming: [
          { transform: 'scale(0.82)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        outgoing: [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(1.08)', opacity: 0 },
        ],
      };
    case 'wipe': {
      const hidden = direction === 1 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)';
      return { ...base, easing: 'ease-in-out', incoming: [{ clipPath: hidden }, { clipPath: 'inset(0 0 0 0)' }], outgoing: null };
    }
  }
}
