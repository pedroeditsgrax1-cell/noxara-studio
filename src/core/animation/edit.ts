// Cambios puros sobre la animación de un objeto: efectos, tramo y fotogramas clave.
import {
  MAX_EFFECT_MS,
  MAX_KEYFRAMES,
  MAX_KEY_SCALE,
  MIN_EFFECT_MS,
  MIN_KEY_SCALE,
  type Easing,
  type EmphasisEffect,
  type EmphasisType,
  type Keyframe,
  type MotionEffect,
  type MotionType,
  type ObjectAnimation,
} from '../document/model';
import { keyframePose, sortKeyframes, type Pose } from './evaluate';

/** Tramo más corto que se puede dejar en la línea de tiempo. */
export const MIN_SPAN_MS = 100;

export function emptyAnimation(): ObjectAnimation {
  return { start: 0, end: null, enter: null, exit: null, emphasis: null, keyframes: [] };
}

/** Curva que mejor le va a cada efecto al elegirlo. */
export const DEFAULT_EASING: Record<MotionType, Easing> = {
  appear: 'linear',
  fade: 'ease-out',
  slide: 'ease-out',
  zoom: 'ease-out',
  pop: 'back',
  spin: 'ease-out',
  drop: 'bounce',
};

export function motionEffect(type: MotionType, previous: MotionEffect | null = null): MotionEffect {
  return {
    type,
    direction: previous?.direction ?? 'left',
    duration: previous?.duration ?? (type === 'drop' ? 900 : 600),
    easing: previous && previous.type === type ? previous.easing : DEFAULT_EASING[type],
  };
}

export function emphasisEffect(type: EmphasisType, previous: EmphasisEffect | null = null): EmphasisEffect {
  return { type, duration: previous?.duration ?? (type === 'turn' ? 2000 : 1200) };
}

export const clampEffectMs = (ms: number) => Math.round(Math.min(MAX_EFFECT_MS, Math.max(MIN_EFFECT_MS, ms)));

/** Lleva el tramo [start, end] dentro de la página, con un mínimo de duración. */
export function clampSpan(start: number, end: number | null, duration: number): { start: number; end: number | null } {
  const safeStart = Math.round(Math.min(Math.max(0, start), Math.max(0, duration - MIN_SPAN_MS)));
  if (end === null) return { start: safeStart, end: null };
  const safeEnd = Math.round(Math.min(duration, Math.max(safeStart + MIN_SPAN_MS, end)));
  // Llegar al final de la página es lo mismo que «hasta el final».
  return { start: safeStart, end: safeEnd >= duration ? null : safeEnd };
}

/** Mueve el tramo entero sin cambiar su duración. */
export function moveSpan(animation: ObjectAnimation, delta: number, duration: number): ObjectAnimation {
  const end = animation.end ?? duration;
  const length = end - animation.start;
  const start = Math.round(Math.min(Math.max(0, animation.start + delta), Math.max(0, duration - length)));
  const nextEnd = start + length;
  return { ...animation, start, end: nextEnd >= duration ? null : nextEnd };
}

const clampTime = (time: number, duration: number) => Math.round(Math.min(duration, Math.max(0, time)));

function cleanKeyframe(frame: Keyframe, duration: number): Keyframe {
  return {
    ...frame,
    time: clampTime(frame.time, duration),
    scale: Math.min(MAX_KEY_SCALE, Math.max(MIN_KEY_SCALE, frame.scale)),
    opacity: Math.min(1, Math.max(0, frame.opacity)),
  };
}

/**
 * Añade un fotograma clave en `time` con la pose que ya tiene el objeto ahí (no salta). Si ya
 * hay uno en ese instante, no se duplica: se devuelve el mismo.
 */
export function addKeyframe(animation: ObjectAnimation, time: number, id: string, duration: number): { animation: ObjectAnimation; id: string } {
  const at = clampTime(time, duration);
  const existing = animation.keyframes.find((frame) => frame.time === at);
  if (existing) return { animation, id: existing.id };
  if (animation.keyframes.length >= MAX_KEYFRAMES) return { animation, id: '' };
  const pose: Pose = keyframePose(animation.keyframes, at);
  const frame: Keyframe = { id, time: at, ...pose, easing: 'ease-in-out' };
  return { animation: { ...animation, keyframes: sortKeyframes([...animation.keyframes, cleanKeyframe(frame, duration)]) }, id };
}

export function patchKeyframe(animation: ObjectAnimation, id: string, patch: Partial<Omit<Keyframe, 'id'>>, duration: number): ObjectAnimation {
  let changed = false;
  const keyframes = animation.keyframes.map((frame) => {
    if (frame.id !== id) return frame;
    changed = true;
    return cleanKeyframe({ ...frame, ...patch }, duration);
  });
  return changed ? { ...animation, keyframes: sortKeyframes(keyframes) } : animation;
}

export function removeKeyframe(animation: ObjectAnimation, id: string): ObjectAnimation {
  const keyframes = animation.keyframes.filter((frame) => frame.id !== id);
  return keyframes.length === animation.keyframes.length ? animation : { ...animation, keyframes };
}

/** Al acortar la página, nada queda fuera de ella. */
export function fitAnimationToPage(animation: ObjectAnimation, duration: number): ObjectAnimation {
  const span = clampSpan(animation.start, animation.end, duration);
  const keyframes = animation.keyframes.map((frame) => (frame.time > duration ? { ...frame, time: duration } : frame));
  const same = span.start === animation.start && span.end === animation.end && keyframes.every((frame, index) => frame === animation.keyframes[index]);
  return same ? animation : { ...animation, ...span, keyframes };
}

/** ¿Hace algo esta animación? Sin efectos, sin fotogramas y entera en la página, es como no tenerla. */
export function isEmptyAnimation(animation: ObjectAnimation): boolean {
  return animation.start === 0 && animation.end === null && !animation.enter && !animation.exit && !animation.emphasis && animation.keyframes.length === 0;
}
