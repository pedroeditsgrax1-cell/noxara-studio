// Pistas de audio del diseño (mejora, bloque 2): varias pistas de música, con clips uno tras otro,
// y sus ediciones (cortar, mover, duplicar, borrar, velocidad, separar el audio de un video).
// Puro. Los tiempos de un `AudioClip` son del diseño entero (página tras página).
import { MAX_AUDIO_CLIPS, MAX_AUDIO_TRACKS, type AudioClip, type AudioTrack, type NoxaraDocument, type VideoObject } from '../document/model';
import { cleanClip, MIN_CLIP_MS } from '../animation/audio-edit';
import { clampSpeed, isFrozen, mediaSpan, speedOf } from './clip-media';
import { freeStart } from './tracks';

export interface ResolvedAudioTrack {
  track: AudioTrack;
  implicit: boolean;
  /** Por orden de inicio. */
  clips: AudioClip[];
}

const clipEndOf = (clip: AudioClip) => clip.start + clip.length;

/** Pistas de audio de arriba hacia abajo. Un clip sin pista (o que se pisa) va en una propia. */
export function resolveAudioTracks(doc: Pick<NoxaraDocument, 'audio' | 'audioTracks'>): ResolvedAudioTrack[] {
  const result: ResolvedAudioTrack[] = [];
  const byId = new Map<string, ResolvedAudioTrack>();
  for (const track of doc.audioTracks ?? []) {
    if (byId.has(track.id)) continue;
    const entry: ResolvedAudioTrack = { track, implicit: false, clips: [] };
    byId.set(track.id, entry);
    result.push(entry);
  }
  const taken = new Set(byId.keys());
  for (const clip of doc.audio ?? []) {
    const entry = clip.track ? byId.get(clip.track) : undefined;
    if (entry && !entry.clips.some((other) => clip.start < clipEndOf(other) && other.start < clipEndOf(clip))) {
      entry.clips.push(clip);
      continue;
    }
    let id = `a-${clip.id}`.slice(0, 64);
    for (let n = 2; taken.has(id); n += 1) id = `a${n}-${clip.id}`.slice(0, 64);
    taken.add(id);
    result.push({ track: { id, name: '', muted: false, locked: false }, implicit: true, clips: [clip] });
  }
  for (const entry of result) entry.clips.sort((a, b) => a.start - b.start);
  return result;
}

/** Guarda las pistas implícitas y pone a cada clip la suya. */
export function normalizeAudio(doc: NoxaraDocument): NoxaraDocument {
  const resolved = resolveAudioTracks(doc);
  const audioTracks = resolved.map((entry) => entry.track);
  const trackOf = new Map<string, string>();
  for (const entry of resolved) for (const clip of entry.clips) trackOf.set(clip.id, entry.track.id);
  let changed = (doc.audioTracks ?? []).length !== audioTracks.length || audioTracks.some((track, index) => track !== doc.audioTracks?.[index]);
  const audio = (doc.audio ?? []).map((clip) => {
    const track = trackOf.get(clip.id);
    if (!track || clip.track === track) return clip;
    changed = true;
    return { ...clip, track };
  });
  return changed ? { ...doc, audio, audioTracks } : doc;
}

function locate(doc: NoxaraDocument, id: string): { base: NoxaraDocument; tracks: ResolvedAudioTrack[]; track: ResolvedAudioTrack; clip: AudioClip } | null {
  const base = normalizeAudio(doc);
  const tracks = resolveAudioTracks(base);
  for (const track of tracks) {
    const clip = track.clips.find((item) => item.id === id);
    if (clip) return { base, tracks, track, clip };
  }
  return null;
}

function withAudio(doc: NoxaraDocument, changes: ReadonlyMap<string, AudioClip>, removed: string | null = null, added: AudioClip[] = []): NoxaraDocument {
  const audio = (doc.audio ?? []).filter((clip) => clip.id !== removed).map((clip) => changes.get(clip.id) ?? clip);
  return { ...doc, audio: [...audio, ...added] };
}

function rippleAudio(track: ResolvedAudioTrack, from: number, delta: number, except: string | null): Map<string, AudioClip> {
  const changes = new Map<string, AudioClip>();
  if (delta === 0) return changes;
  for (const clip of track.clips) if (clip.id !== except && clip.start >= from) changes.set(clip.id, { ...clip, start: Math.max(0, Math.round(clip.start + delta)) });
  return changes;
}

/** Parte el clip en `at` (ms del diseño). Cada mitad conserva su fundido del lado de fuera. */
export function splitAudio(doc: NoxaraDocument, id: string, at: number, newId: string): NoxaraDocument | null {
  const found = locate(doc, id);
  if (!found || (found.base.audio ?? []).length >= MAX_AUDIO_CLIPS) return null;
  const { clip } = found;
  const cut = Math.round(at - clip.start);
  if (cut < MIN_CLIP_MS || cut > clip.length - MIN_CLIP_MS) return null;
  const speed = speedOf(clip);
  const rest = clip.length - cut;
  const left: AudioClip = clip.reverse
    ? { ...clip, length: cut, trimStart: Math.round(clip.trimStart + rest * speed), fadeOut: 0 }
    : { ...clip, length: cut, fadeOut: 0 };
  const right: AudioClip = clip.reverse
    ? { ...clip, id: newId, start: clip.start + cut, length: rest, fadeIn: 0 }
    : { ...clip, id: newId, start: clip.start + cut, length: rest, trimStart: Math.round(clip.trimStart + cut * speed), fadeIn: 0 };
  return withAudio(found.base, new Map([[id, cleanClip(left)]]), null, [cleanClip(right)]);
}

/** Mueve el clip a `start` (ms del diseño) y, si se da, a otra pista, al hueco libre más cercano. */
export function moveAudio(doc: NoxaraDocument, id: string, start: number, trackId?: string): NoxaraDocument {
  const found = locate(doc, id);
  if (!found) return doc;
  const target = (trackId ? found.tracks.find((entry) => entry.track.id === trackId) : null) ?? found.track;
  const spans = target.clips.filter((item) => item.id !== id).map((item) => ({ start: item.start, end: clipEndOf(item) }));
  const at = freeStart(spans, start, found.clip.length);
  if (at === found.clip.start && target === found.track) return doc;
  return withAudio(found.base, new Map([[id, { ...found.clip, start: at, track: target.track.id }]]));
}

/** Lleva un borde del clip a `target` (ms del diseño) sin pisar a sus vecinos ni salirse del archivo. */
export function trimAudio(doc: NoxaraDocument, id: string, edge: 'start' | 'end', target: number): NoxaraDocument {
  const found = locate(doc, id);
  if (!found) return doc;
  const { clip, track } = found;
  const speed = speedOf(clip);
  const others = track.clips.filter((item) => item.id !== id);
  const end = clipEndOf(clip);
  if (edge === 'start') {
    const previous = Math.max(0, ...others.filter((item) => clipEndOf(item) <= clip.start).map(clipEndOf));
    const room = clip.reverse ? clip.sourceDuration - (clip.trimStart + clip.length * speed) : clip.trimStart;
    const next = Math.round(Math.min(end - MIN_CLIP_MS, Math.max(previous, clip.start - room / speed, target)));
    if (next === clip.start) return doc;
    const shift = next - clip.start;
    const changed = clip.reverse
      ? { ...clip, start: next, length: clip.length - shift }
      : { ...clip, start: next, length: clip.length - shift, trimStart: Math.round(clip.trimStart + shift * speed) };
    return withAudio(found.base, new Map([[id, cleanClip(changed)]]));
  }
  const following = others.filter((item) => item.start >= end).map((item) => item.start);
  const room = clip.reverse ? clip.trimStart + clip.length * speed : clip.sourceDuration - clip.trimStart;
  const high = Math.min(following.length > 0 ? Math.min(...following) : Number.POSITIVE_INFINITY, clip.start + room / speed);
  const next = Math.round(Math.max(clip.start + MIN_CLIP_MS, Math.min(high, target)));
  if (next === end) return doc;
  const length = next - clip.start;
  const changed = clip.reverse
    ? { ...clip, length, trimStart: Math.round(Math.max(0, clip.trimStart + clip.length * speed - length * speed)) }
    : { ...clip, length };
  return withAudio(found.base, new Map([[id, cleanClip(changed)]]));
}

/** Copia el clip justo detrás en su pista; lo que venía después se corre. */
export function duplicateAudio(doc: NoxaraDocument, id: string, newId: string): NoxaraDocument | null {
  const found = locate(doc, id);
  if (!found || (found.base.audio ?? []).length >= MAX_AUDIO_CLIPS) return null;
  const { clip, track } = found;
  const changes = rippleAudio(track, clipEndOf(clip), clip.length, id);
  return withAudio(found.base, changes, null, [{ ...clip, id: newId, start: clipEndOf(clip) }]);
}

export function deleteAudio(doc: NoxaraDocument, id: string, closeGap: boolean): NoxaraDocument {
  const found = locate(doc, id);
  if (!found) return doc;
  const changes = closeGap ? rippleAudio(found.track, clipEndOf(found.clip), -found.clip.length, id) : new Map<string, AudioClip>();
  return withAudio(found.base, changes, id);
}

/** Velocidad de un clip de audio (cambia también el tono). Su duración cambia con ella. */
export function setAudioSpeed(doc: NoxaraDocument, id: string, speed: number): NoxaraDocument {
  const found = locate(doc, id);
  if (!found) return doc;
  const { clip, track } = found;
  const next = Math.round(clampSpeed(speed) * 100) / 100;
  if (next === speedOf(clip)) return doc;
  const fileSpan = clip.length * speedOf(clip);
  const length = Math.max(MIN_CLIP_MS, Math.round(fileSpan / next));
  const touching = track.clips.some((item) => item.id !== id && Math.abs(item.start - clipEndOf(clip)) <= 1);
  const changes = length > clip.length || touching ? rippleAudio(track, clipEndOf(clip), length - clip.length, id) : new Map<string, AudioClip>();
  changes.set(id, cleanClip({ ...clip, speed: next, length }));
  return withAudio(found.base, changes);
}

export function patchAudioClip(doc: NoxaraDocument, id: string, patch: Partial<Pick<AudioClip, 'muted' | 'reverse' | 'volume' | 'fadeIn' | 'fadeOut' | 'name'>>): NoxaraDocument {
  const base = normalizeAudio(doc);
  let changed = false;
  const audio = (base.audio ?? []).map((clip) => {
    if (clip.id !== id) return clip;
    changed = true;
    return cleanClip({ ...clip, ...patch });
  });
  return changed ? { ...base, audio } : doc;
}

/** «Conservar el tono» de un clip de audio (bloque 6): activado no se guarda (es lo normal). */
export function setAudioKeepPitch(doc: NoxaraDocument, id: string, keep: boolean): NoxaraDocument {
  const base = normalizeAudio(doc);
  let changed = false;
  const audio = (base.audio ?? []).map((clip) => {
    if (clip.id !== id || (clip.keepPitch !== false) === keep) return clip;
    changed = true;
    return withKeepPitch(clip, keep);
  });
  return changed ? { ...base, audio } : doc;
}

/** El clip con «Conservar el tono» activado (sin el campo) o desactivado (`keepPitch: false`). */
export function withKeepPitch<T extends { keepPitch?: boolean }>(clip: T, keep: boolean): T {
  const { keepPitch: _old, ...rest } = clip;
  return (keep ? rest : { ...rest, keepPitch: false }) as T;
}

// ---- Pistas ----

export function addAudioTrack(doc: NoxaraDocument, track: AudioTrack): NoxaraDocument | null {
  const base = normalizeAudio(doc);
  if ((base.audioTracks ?? []).length >= MAX_AUDIO_TRACKS) return null;
  return { ...base, audioTracks: [...(base.audioTracks ?? []), track] };
}

export function removeAudioTrack(doc: NoxaraDocument, trackId: string): NoxaraDocument {
  const base = normalizeAudio(doc);
  if (!(base.audioTracks ?? []).some((track) => track.id === trackId)) return doc;
  return {
    ...base,
    audioTracks: (base.audioTracks ?? []).filter((track) => track.id !== trackId),
    audio: (base.audio ?? []).filter((clip) => clip.track !== trackId),
  };
}

/** Sube (−1) o baja (1) una pista de audio en la lista. */
export function moveAudioTrack(doc: NoxaraDocument, trackId: string, direction: 1 | -1): NoxaraDocument {
  const base = normalizeAudio(doc);
  const tracks = [...(base.audioTracks ?? [])];
  const index = tracks.findIndex((track) => track.id === trackId);
  const other = index + direction;
  if (index < 0 || other < 0 || other >= tracks.length) return doc;
  [tracks[index], tracks[other]] = [tracks[other] as AudioTrack, tracks[index] as AudioTrack];
  return { ...base, audioTracks: tracks };
}

export function patchAudioTrack(doc: NoxaraDocument, trackId: string, patch: Partial<Omit<AudioTrack, 'id'>>): NoxaraDocument {
  const base = normalizeAudio(doc);
  return { ...base, audioTracks: (base.audioTracks ?? []).map((track) => (track.id === trackId ? { ...track, ...patch } : track)) };
}

/** Pistas silenciadas (sus clips no suenan). */
export function mutedAudioTracks(doc: Pick<NoxaraDocument, 'audio' | 'audioTracks'>): Set<string> {
  return new Set((doc.audioTracks ?? []).filter((track) => track.muted).map((track) => track.id));
}

/**
 * Separa el sonido de un clip de video: un clip de audio con el mismo archivo, recorte, velocidad
 * y sentido, en una pista de audio con sitio (o una nueva), y el video queda sin sonido.
 * `pageOffset` es dónde empieza la página del video en el diseño.
 */
export function separateAudio(
  doc: NoxaraDocument,
  video: VideoObject,
  span: { start: number; end: number },
  pageOffset: number,
  ids: { clip: string; track: string },
): { doc: NoxaraDocument; clipId: string } | null {
  if (isFrozen(video) || video.muted) return null;
  const base = normalizeAudio(doc);
  if ((base.audio ?? []).length >= MAX_AUDIO_CLIPS) return null;
  const speed = speedOf(video);
  const once = mediaSpan(video) / speed;
  const length = Math.max(MIN_CLIP_MS, Math.round(Math.min(span.end - span.start, video.loop ? span.end - span.start : once)));
  const fileLength = Math.min(mediaSpan(video), length * speed);
  const start = Math.round(pageOffset + span.start);
  const trimStart = video.reverse ? Math.max(0, video.trimEnd - fileLength) : video.trimStart;
  const tracks = resolveAudioTracks(base);
  const free = tracks.find((entry) => !entry.track.locked && entry.clips.every((clip) => start + length <= clip.start || start >= clipEndOf(clip)));
  let audioTracks = base.audioTracks ?? [];
  let trackId = free?.track.id;
  if (!trackId) {
    if (audioTracks.length >= MAX_AUDIO_TRACKS) return null;
    trackId = ids.track;
    audioTracks = [...audioTracks, { id: trackId, name: '', muted: false, locked: false }];
  }
  const clip = cleanClip({
    id: ids.clip,
    name: video.name,
    src: video.src,
    start,
    trimStart,
    length: video.loop ? Math.min(length, Math.round(mediaSpan(video) / speed)) : length,
    sourceDuration: video.sourceDuration,
    volume: video.volume,
    fadeIn: 0,
    fadeOut: 0,
    track: trackId,
    ...(speed !== 1 ? { speed } : {}),
    ...(video.reverse ? { reverse: true } : {}),
    ...(video.keepPitch === false ? { keepPitch: false } : {}),
  });
  return { doc: { ...base, audioTracks, audio: [...(base.audio ?? []), clip] }, clipId: clip.id };
}
