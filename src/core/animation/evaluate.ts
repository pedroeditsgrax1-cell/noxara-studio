// Evaluador único del estado de una página en el tiempo t. Lo usan el lienzo (vista previa al
// arrastrar el cabezal), la presentación y la exportación de vídeo y GIF: lo que se ve es lo
// que se exporta. Puro: devuelve desplazamientos sobre el diseño, no toca el modelo.
import {
  pageDuration,
  type DocumentObject,
  type EmphasisEffect,
  type Keyframe,
  type MotionEffect,
  type ObjectAnimation,
  type Page,
} from '../document/model';
import { clipTransitionFrame, transitionLinks } from '../video/clip-transitions';
import { clipEffectsAt, isEmptyFx, mergeFx, NO_FX, type PixelFx } from '../video/effects';
import { ease } from './easing';

/** Cómo se ve un objeto en un instante, respecto a como está en el diseño. */
export interface Pose {
  /** Píxeles del documento. */
  dx: number;
  dy: number;
  /** Multiplica el tamaño alrededor del centro. */
  scale: number;
  /** Grados que se suman al giro. */
  rotation: number;
  /** Multiplica la opacidad: 0 es invisible. */
  opacity: number;
}

export const REST_POSE: Readonly<Pose> = Object.freeze({ dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1 });

export interface EvaluateContext {
  pageWidth: number;
  pageHeight: number;
  /** Milisegundos que dura la página. */
  pageDuration: number;
  /** Con «reducir movimiento» nada se desplaza, crece ni gira: solo fundidos cortos. */
  reducedMotion?: boolean;
}

/** Recorrido de «deslizar» y «caer», como fracción del lado de la página. */
export const SLIDE_FRACTION = 0.3;
/** Con movimiento reducido, un fundido no dura más que esto. */
export const REDUCED_FADE_MS = 400;

function compose(a: Pose, b: Pose): Pose {
  return { dx: a.dx + b.dx, dy: a.dy + b.dy, scale: a.scale * b.scale, rotation: a.rotation + b.rotation, opacity: a.opacity * b.opacity };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Pose de un efecto de entrada con avance `e` (0 = aún fuera, 1 = en su sitio; puede pasarse
 * de 1 con curvas de impulso). La salida usa la misma función con el avance al revés.
 */
export function motionPose(effect: MotionEffect, e: number, context: Pick<EvaluateContext, 'pageWidth' | 'pageHeight'>): Pose {
  // `+ 0` evita el −0 al llegar (da igual al dibujar, pero así una pose en su sitio es igual al reposo).
  const away = 1 - e + 0;
  const pose = motionPoseRaw(effect, e, away, context);
  return { dx: pose.dx + 0, dy: pose.dy + 0, scale: pose.scale, rotation: pose.rotation + 0, opacity: pose.opacity };
}

function motionPoseRaw(effect: MotionEffect, e: number, away: number, context: Pick<EvaluateContext, 'pageWidth' | 'pageHeight'>): Pose {
  const horizontal = effect.direction === 'left' || effect.direction === 'right';
  const sign = effect.direction === 'left' || effect.direction === 'up' ? -1 : 1;
  switch (effect.type) {
    case 'appear':
      return { ...REST_POSE };
    case 'fade':
      return { ...REST_POSE, opacity: clamp01(e) };
    case 'slide': {
      const distance = (horizontal ? context.pageWidth : context.pageHeight) * SLIDE_FRACTION * away * sign;
      return { ...REST_POSE, dx: horizontal ? distance : 0, dy: horizontal ? 0 : distance, opacity: clamp01(e * 2) };
    }
    case 'drop':
      return { ...REST_POSE, dy: -context.pageHeight * SLIDE_FRACTION * away };
    case 'zoom':
      return { ...REST_POSE, scale: Math.max(0, 0.3 + 0.7 * e), opacity: clamp01(e) };
    case 'pop':
      return { ...REST_POSE, scale: Math.max(0, e), opacity: clamp01(e * 4) };
    case 'spin':
      return { ...REST_POSE, rotation: (effect.direction === 'left' ? -180 : 180) * away, scale: Math.max(0, 0.4 + 0.6 * e), opacity: clamp01(e) };
  }
}

/** Pose del énfasis en la fase `phase` (0 a 1) de una repetición. */
export function emphasisPose(effect: EmphasisEffect, phase: number, object: { width: number; height: number }): Pose {
  const wave = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  switch (effect.type) {
    case 'pulse':
      return { ...REST_POSE, scale: 1 + 0.08 * wave };
    case 'wiggle':
      return { ...REST_POSE, rotation: 6 * Math.sin(2 * Math.PI * phase) };
    case 'flash':
      return { ...REST_POSE, opacity: 1 - 0.7 * wave };
    case 'float':
      return { ...REST_POSE, dy: -0.08 * Math.max(object.height, 1) * wave };
    case 'turn':
      return { ...REST_POSE, rotation: 360 * phase };
  }
}

/** Fotogramas clave ordenados por tiempo (estable con tiempos iguales). */
export function sortKeyframes(keyframes: readonly Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

function keyPose(frame: Keyframe): Pose {
  return { dx: frame.dx, dy: frame.dy, scale: frame.scale, rotation: frame.rotation, opacity: frame.opacity };
}

/** Pose de los fotogramas clave en t: antes del primero y después del último se mantiene el extremo. */
export function keyframePose(keyframes: readonly Keyframe[], t: number): Pose {
  if (keyframes.length === 0) return { ...REST_POSE };
  const sorted = sortKeyframes(keyframes);
  const first = sorted[0] as Keyframe;
  const last = sorted[sorted.length - 1] as Keyframe;
  if (t <= first.time) return keyPose(first);
  if (t >= last.time) return keyPose(last);
  for (let index = 1; index < sorted.length; index += 1) {
    const to = sorted[index] as Keyframe;
    const from = sorted[index - 1] as Keyframe;
    if (t > to.time) continue;
    const span = to.time - from.time;
    const k = span <= 0 ? 1 : ease(to.easing, (t - from.time) / span);
    const mix = (a: number, b: number) => a + (b - a) * k;
    return {
      dx: mix(from.dx, to.dx),
      dy: mix(from.dy, to.dy),
      scale: Math.max(0, mix(from.scale, to.scale)),
      rotation: mix(from.rotation, to.rotation),
      opacity: clamp01(mix(from.opacity, to.opacity)),
    };
  }
  return keyPose(last);
}

/** Final efectivo de un objeto animado: con salida y sin final, el final de la página. */
export function animationEnd(animation: ObjectAnimation, duration: number): number {
  if (animation.end !== null) return animation.end;
  return animation.exit ? duration : Number.POSITIVE_INFINITY;
}

/** Tramo que se ve en la línea de tiempo (siempre dentro de la página). */
export function animationSpan(animation: ObjectAnimation, duration: number): { start: number; end: number } {
  const start = Math.min(animation.start, duration);
  return { start, end: Math.max(start, Math.min(animation.end ?? duration, duration)) };
}

function reduceEffect(effect: MotionEffect | null): MotionEffect | null {
  if (!effect || effect.type === 'appear') return effect;
  return { ...effect, type: 'fade', duration: Math.min(effect.duration, REDUCED_FADE_MS), easing: 'linear' };
}

/** La animación tal como se ve con «reducir movimiento». */
export function reducedAnimation(animation: ObjectAnimation): ObjectAnimation {
  return {
    ...animation,
    enter: reduceEffect(animation.enter),
    exit: reduceEffect(animation.exit),
    emphasis: null,
    keyframes: animation.keyframes.map((frame) => ({ ...frame, dx: 0, dy: 0, scale: 1, rotation: 0 })),
  };
}

/** Pose de un objeto en el tiempo t (milisegundos desde el inicio de su página). */
export function objectPose(object: Pick<DocumentObject, 'width' | 'height' | 'animation'>, t: number, context: EvaluateContext): Pose {
  const raw = object.animation;
  if (!raw) return { ...REST_POSE };
  const animation = context.reducedMotion ? reducedAnimation(raw) : raw;
  const end = animationEnd(animation, context.pageDuration);
  if (t < animation.start || t >= end) return { ...REST_POSE, opacity: 0 };
  let pose = keyframePose(animation.keyframes, t);
  const { enter, exit, emphasis } = animation;
  const enterEnd = enter && enter.type !== 'appear' ? animation.start + enter.duration : animation.start;
  if (enter && enter.type !== 'appear' && t < enterEnd) {
    pose = compose(pose, motionPose(enter, ease(enter.easing, (t - animation.start) / enter.duration), context));
  }
  const exitStart = exit && exit.type !== 'appear' && Number.isFinite(end) ? end - exit.duration : end;
  if (exit && exit.type !== 'appear' && t >= exitStart) {
    pose = compose(pose, motionPose(exit, 1 - ease(exit.easing, (t - exitStart) / exit.duration), context));
  }
  if (emphasis) {
    const until = Math.min(exitStart, context.pageDuration);
    if (t >= enterEnd && t < until) {
      const phase = ((t - enterEnd) % emphasis.duration) / emphasis.duration;
      pose = compose(pose, emphasisPose(emphasis, phase, object));
    }
  }
  return pose;
}

export function isRestPose(pose: Pose): boolean {
  return pose.dx === 0 && pose.dy === 0 && pose.scale === 1 && pose.rotation === 0 && pose.opacity === 1;
}

/**
 * Poses de los objetos animados de una página (solo los de primer nivel con animación), con las
 * transiciones entre clips de una misma pista (mejora, bloque 2): el clip que sale se queda en
 * su último instante y los dos se mueven o funden según la transición.
 */
export function pagePoses(page: Page, t: number, context: Omit<EvaluateContext, 'pageDuration'> & { pageDuration?: number }): Map<string, Pose> {
  return pageFrame(page, t, context).poses;
}

/** Pose de un objeto con sus efectos de movimiento (sacudida, zoom de impacto; mejora, bloque 7). */
function posedWithEffects(object: DocumentObject, t: number, full: EvaluateContext, fxOut: Map<string, PixelFx>): Pose {
  const pose = objectPose(object, t, full);
  if (!object.effects || object.effects.length === 0) return pose;
  const start = object.animation?.start ?? 0;
  const end = Math.min(full.pageDuration, object.animation?.end ?? full.pageDuration);
  const { motion, fx } = clipEffectsAt(object.effects, t - start, Math.max(0, end - start), full);
  if (!isEmptyFx(fx)) fxOut.set(object.id, fx);
  return { ...pose, dx: pose.dx + motion.dx, dy: pose.dy + motion.dy, scale: pose.scale * motion.scale, rotation: pose.rotation + motion.rotation };
}

/** Lo que el evaluador da en un instante: poses y, para algunos objetos, píxeles que pintar. */
export interface PageFrame {
  poses: Map<string, Pose>;
  /** Efectos de píxeles por objeto de primer nivel (solo los que tienen algo). */
  looks: Map<string, PixelFx>;
}

/**
 * Evaluador único de una página en t (mejora, bloque 7): animaciones, fotogramas clave,
 * transiciones entre clips y efectos de video. Lo usan la vista previa, la presentación y la
 * exportación a través de `FrameRenderer`.
 */
export function pageFrame(page: Page, t: number, context: Omit<EvaluateContext, 'pageDuration'> & { pageDuration?: number }): PageFrame {
  const full: EvaluateContext = { ...context, pageDuration: context.pageDuration ?? pageDuration(page) };
  const poses = new Map<string, Pose>();
  const looks = new Map<string, PixelFx>();
  for (const object of page.objects) {
    if (!object.animation && !(object.effects && object.effects.length > 0)) continue;
    poses.set(object.id, posedWithEffects(object, t, full, looks));
  }
  for (const link of transitionLinks(page)) {
    if (t < link.start || t >= link.start + link.duration) continue;
    const incoming = page.objects.find((object) => object.id === link.to);
    const outgoing = page.objects.find((object) => object.id === link.from);
    if (!incoming || !outgoing) continue;
    const frame = clipTransitionFrame(link.type, (t - link.start) / link.duration, full.pageWidth, full.pageHeight, full.reducedMotion);
    poses.set(incoming.id, compose(posedWithEffects(incoming, t, full, looks), frame.incoming));
    poses.set(outgoing.id, compose(posedWithEffects(outgoing, link.start - 1, full, looks), frame.outgoing));
    if (frame.incomingFx) looks.set(incoming.id, mergeFx(looks.get(incoming.id) ?? { ...NO_FX }, frame.incomingFx));
    if (frame.outgoingFx) looks.set(outgoing.id, mergeFx(looks.get(outgoing.id) ?? { ...NO_FX }, frame.outgoingFx));
  }
  return { poses, looks };
}

/** ¿Cambia la página con el tiempo? (objetos animados o vídeos). */
export function pageIsAnimated(page: Page): boolean {
  return page.objects.some((object) => Boolean(object.animation) || Boolean(object.effects?.length) || object.type === 'video' || (object.type === 'group' && groupHasVideo(object.children)));
}

function groupHasVideo(objects: readonly DocumentObject[]): boolean {
  return objects.some((object) => object.type === 'video' || (object.type === 'group' && groupHasVideo(object.children)));
}
