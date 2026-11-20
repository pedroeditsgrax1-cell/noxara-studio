// Cambios puros sobre las pistas de audio del diseño, siempre dentro de los límites del archivo.
import { MAX_AUDIO_CLIPS, MAX_SPEED, MIN_SPEED, type AudioClip, type NoxaraDocument } from '../document/model';

/** Lo más corto que puede sonar una pista. */
export const MIN_CLIP_MS = 100;

function speedOf(clip: Pick<AudioClip, 'speed'>): number {
  const value = clip.speed ?? 1;
  return Number.isFinite(value) ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, value)) : 1;
}

/**
 * Pone la pista dentro de su archivo: recorte, duración, fundidos y volumen válidos. Con otra
 * velocidad, lo que suena del archivo es `length × speed` (esquema 10).
 */
export function cleanClip(clip: AudioClip): AudioClip {
  const speed = speedOf(clip);
  const sourceDuration = Math.max(MIN_CLIP_MS, Math.round(clip.sourceDuration));
  const trimStart = Math.round(Math.min(Math.max(0, clip.trimStart), sourceDuration - MIN_CLIP_MS));
  const length = Math.round(Math.min(Math.max(MIN_CLIP_MS, clip.length), (sourceDuration - trimStart) / speed));
  const half = Math.floor(length / 2);
  return {
    ...clip,
    sourceDuration,
    start: Math.round(Math.max(0, clip.start)),
    trimStart,
    length: Math.max(1, length),
    volume: Math.min(1, Math.max(0, clip.volume)),
    fadeIn: Math.round(Math.min(half, Math.max(0, clip.fadeIn))),
    fadeOut: Math.round(Math.min(half, Math.max(0, clip.fadeOut))),
    ...(clip.speed === undefined ? {} : { speed }),
  };
}

export function newClip(input: { id: string; name: string; src: string; start: number; sourceDuration: number; track?: string }): AudioClip {
  return cleanClip({ ...input, trimStart: 0, length: input.sourceDuration, volume: 1, fadeIn: 0, fadeOut: 0 });
}

/** Añade una pista; `null` si ya hay el máximo. */
export function addClip(doc: NoxaraDocument, clip: AudioClip): NoxaraDocument | null {
  const audio = doc.audio ?? [];
  if (audio.length >= MAX_AUDIO_CLIPS) return null;
  return { ...doc, audio: [...audio, cleanClip(clip)] };
}

export function patchClip(doc: NoxaraDocument, id: string, patch: Partial<Omit<AudioClip, 'id' | 'src' | 'sourceDuration'>>): NoxaraDocument {
  const audio = doc.audio ?? [];
  let changed = false;
  const next = audio.map((clip) => {
    if (clip.id !== id) return clip;
    const cleaned = cleanClip({ ...clip, ...patch });
    if (JSON.stringify(cleaned) === JSON.stringify(clip)) return clip;
    changed = true;
    return cleaned;
  });
  return changed ? { ...doc, audio: next } : doc;
}

/** Recorta por la izquierda: el final se queda donde estaba, en el diseño y en el archivo. */
export function trimClipStart(clip: AudioClip, delta: number): Partial<AudioClip> {
  const speed = speedOf(clip);
  const shift = Math.round(Math.min(Math.max(delta, -clip.trimStart / speed, -clip.start), clip.length - MIN_CLIP_MS));
  return { start: clip.start + shift, trimStart: Math.round(clip.trimStart + shift * speed), length: clip.length - shift };
}

export function removeClip(doc: NoxaraDocument, id: string): NoxaraDocument {
  const audio = doc.audio ?? [];
  const next = audio.filter((clip) => clip.id !== id);
  return next.length === audio.length ? doc : { ...doc, audio: next };
}
