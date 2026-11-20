// Tiempos del archivo de un clip de video (mejora, bloque 2): velocidad, al revés y fotograma
// congelado. Puro: lo usan el evaluador, el sonido, las operaciones de la línea de tiempo y la
// exportación, así que lo que se ve es lo que se exporta.
import { MAX_SPEED, MIN_SPEED, type VideoObject } from '../document/model';

/** Margen antes del final del recorte para quedarse en el último fotograma sin salirse. */
export const HOLD_MARGIN_MS = 2;
/** Lo más corto que puede quedar el recorte de un archivo. */
export const MIN_TRIM_MS = 100;

type Timing = Pick<VideoObject, 'trimStart' | 'trimEnd' | 'loop' | 'speed' | 'reverse' | 'freezeAt'>;

export function clampSpeed(speed: number | undefined): number {
  const value = speed ?? 1;
  return Number.isFinite(value) ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, value)) : 1;
}

/** Velocidad de un clip: 1 si no la tiene. */
export function speedOf(object: Pick<VideoObject, 'speed'>): number {
  return clampSpeed(object.speed);
}

export function isFrozen(object: Pick<VideoObject, 'freezeAt'>): boolean {
  return object.freezeAt !== undefined && object.freezeAt !== null;
}

/** Milisegundos del archivo que abarca el recorte. */
export function mediaSpan(object: Pick<VideoObject, 'trimStart' | 'trimEnd'>): number {
  return Math.max(1, object.trimEnd - object.trimStart);
}

/** Lo que dura el recorte en la línea de tiempo a su velocidad. */
export function playLength(object: Pick<VideoObject, 'trimStart' | 'trimEnd' | 'speed'>): number {
  return mediaSpan(object) / speedOf(object);
}

/**
 * Milisegundos del archivo que se ven `local` ms después de que empieza el clip. Hacia
 * adelante va del inicio del recorte al final; al revés, del final al inicio. Sin repetir se
 * queda en el último fotograma; congelado, siempre el mismo.
 */
export function mediaAtLocal(object: Timing, local: number): number {
  if (isFrozen(object)) return object.freezeAt as number;
  const span = mediaSpan(object);
  const advanced = Math.max(0, local) * speedOf(object);
  const position = object.loop ? advanced % span : Math.min(advanced, Math.max(0, span - HOLD_MARGIN_MS));
  if (object.reverse) return Math.max(object.trimStart, object.trimEnd - HOLD_MARGIN_MS - position);
  return object.trimStart + position;
}
