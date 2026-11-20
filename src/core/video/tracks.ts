// Pistas de la línea de tiempo de una página (mejora, bloque 2) y las ediciones por pistas:
// cortar, recortar, mover, duplicar, borrar, velocidad y congelar. Puro.
//
// Un clip es un objeto de primer nivel: su tramo es `animation.start`–`animation.end` (sin
// animación, la página entera). Su pista sale de `object.track`. Lo que no tiene pista (o tiene
// una que no existe, o se pisa con otro clip de su pista) va en una pista propia «implícita», así
// que cualquier documento se ve bien aunque lo haya creado otra parte de la app. Las operaciones
// empiezan con `normalizeTracks`, que guarda esas pistas y ordena las capas por pistas.
import {
  MAX_PAGE_MS,
  MIN_PAGE_MS,
  pageDuration,
  type ClipTransition,
  type DocumentObject,
  type ObjectAnimation,
  type Page,
  type Track,
  type TrackKind,
  type VideoObject,
} from '../document/model';
import { withNewIds } from '../document/tree';
import { MIN_TRIM_MS, clampSpeed, isFrozen, mediaAtLocal, mediaSpan, speedOf } from './clip-media';

/** El clip más corto que se puede dejar en la línea de tiempo. */
export const MIN_CLIP_MS = 100;

export function kindFor(object: Pick<DocumentObject, 'type'>): TrackKind {
  if (object.type === 'video') return 'video';
  if (object.type === 'image') return 'image';
  if (object.type === 'text') return 'text';
  return 'elements';
}

export function clipStart(object: Pick<DocumentObject, 'animation'>): number {
  return object.animation?.start ?? 0;
}

/** Final del clip; `null` en la animación es el final de la página. */
export function clipEnd(object: Pick<DocumentObject, 'animation'>, duration: number): number {
  return object.animation?.end ?? duration;
}

/** ¿Llega hasta el final de la página, sea cual sea? */
export function isOpenEnded(object: Pick<DocumentObject, 'animation'>): boolean {
  return !object.animation || object.animation.end === null;
}

export interface ResolvedTrack {
  track: Track;
  /** No estaba guardada: se creó para un objeto sin pista. */
  implicit: boolean;
  /** Clips de la pista, por orden de inicio. */
  clips: DocumentObject[];
}

/** Id estable de la pista propia de un objeto sin pista. */
function implicitId(objectId: string, taken: Set<string>): string {
  let id = `t-${objectId}`.slice(0, 64);
  let n = 2;
  while (taken.has(id)) {
    id = `t${n}-${objectId}`.slice(0, 64);
    n += 1;
  }
  return id;
}

/** Pistas de la página de abajo hacia arriba, con sus clips. No cambia nada. */
export function resolveTracks(page: Pick<Page, 'objects' | 'tracks' | 'duration'>): ResolvedTrack[] {
  const duration = pageDuration(page);
  const explicit = page.tracks ?? [];
  const byId = new Map<string, { track: Track; order: number; clips: { object: DocumentObject; index: number }[] }>();
  explicit.forEach((track, order) => {
    if (!byId.has(track.id)) byId.set(track.id, { track, order, clips: [] });
  });
  const taken = new Set(byId.keys());
  const implicit: { track: Track; index: number; object: DocumentObject }[] = [];
  page.objects.forEach((object, index) => {
    const entry = object.track ? byId.get(object.track) : undefined;
    const start = clipStart(object);
    const end = clipEnd(object, duration);
    const overlaps = entry?.clips.some(({ object: other }) => start < clipEnd(other, duration) && clipStart(other) < end);
    if (entry && !overlaps) {
      entry.clips.push({ object, index });
      return;
    }
    const id = implicitId(object.id, taken);
    taken.add(id);
    implicit.push({ track: { id, kind: kindFor(object), name: '' }, index, object });
  });
  // Cada pista va donde está su capa más alta; una pista vacía se queda tras la anterior.
  const ranked: { rank: number; tie: number; resolved: ResolvedTrack }[] = [];
  let previous = -1;
  let empties = 0;
  for (const { track, order, clips } of byId.values()) {
    let rank: number;
    if (clips.length > 0) {
      rank = Math.max(...clips.map((clip) => clip.index));
      previous = rank;
      empties = 0;
    } else {
      empties += 1;
      rank = previous + empties * 0.001;
    }
    const sorted = clips.map((clip) => clip.object).sort((a, b) => clipStart(a) - clipStart(b));
    ranked.push({ rank, tie: order, resolved: { track, implicit: false, clips: sorted } });
  }
  for (const entry of implicit) {
    ranked.push({ rank: entry.index, tie: explicit.length + entry.index, resolved: { track: entry.track, implicit: true, clips: [entry.object] } });
  }
  ranked.sort((a, b) => a.rank - b.rank || a.tie - b.tie);
  return ranked.map((entry) => entry.resolved);
}

function sameTracks(a: readonly Track[] | undefined, b: readonly Track[]): boolean {
  if (!a || a.length !== b.length) return false;
  return a.every((track, index) => track === b[index]);
}

/**
 * Guarda las pistas implícitas, pone a cada clip su pista y ordena las capas por pistas (las de
 * abajo primero; dentro de una pista, por inicio). Devuelve la misma página si ya estaba así.
 */
export function normalizeTracks(page: Page): Page {
  const resolved = resolveTracks(page);
  const tracks = resolved.map((entry) => entry.track);
  const objects: DocumentObject[] = [];
  let changed = !sameTracks(page.tracks, tracks);
  for (const entry of resolved) {
    for (const clip of entry.clips) {
      if (clip.track === entry.track.id) {
        objects.push(clip);
      } else {
        changed = true;
        objects.push({ ...clip, track: entry.track.id });
      }
    }
  }
  if (!changed && objects.every((object, index) => object === page.objects[index])) return page;
  return { ...page, tracks, objects };
}

export function findTrackOf(page: Page, objectId: string): ResolvedTrack | null {
  return resolveTracks(page).find((entry) => entry.clips.some((clip) => clip.id === objectId)) ?? null;
}

// ---- Duración de la página ----

/** Final del último clip con final propio (los «hasta el final» no cuentan). */
export function contentEnd(page: Pick<Page, 'objects'>): number {
  let end = 0;
  for (const object of page.objects) {
    const value = object.animation?.end;
    if (value !== null && value !== undefined && value > end) end = value;
  }
  return end;
}

/** Nada queda fuera de la página: los «hasta el final» y los fotogramas clave se recogen. */
function fitObjects(objects: readonly DocumentObject[], duration: number): DocumentObject[] {
  return objects.map((object) => {
    const animation = object.animation;
    if (!animation) return object;
    const start = animation.end === null ? Math.min(animation.start, Math.max(0, duration - MIN_CLIP_MS)) : animation.start;
    const keyframes = animation.keyframes.map((frame) => (frame.time > duration ? { ...frame, time: duration } : frame));
    const same = start === animation.start && keyframes.every((frame, index) => frame === animation.keyframes[index]);
    return same ? object : { ...object, animation: { ...animation, start, keyframes } };
  });
}

/**
 * La página sigue a su contenido: crece si un clip pasa del final y, si estaba justo al final del
 * último clip, se acorta o alarga con él. Si la persona eligió otra duración, se respeta.
 */
export function fitDuration(before: Page, after: Page): Page {
  const duration = pageDuration(before);
  const oldEnd = contentEnd(before);
  const newEnd = contentEnd(after);
  let next = pageDuration(after);
  if (newEnd > next) next = newEnd;
  else if (oldEnd > 0 && newEnd > 0 && Math.abs(duration - oldEnd) <= 1) next = newEnd;
  next = Math.round(Math.min(MAX_PAGE_MS, Math.max(MIN_PAGE_MS, next)));
  if (next === pageDuration(after)) return after;
  return { ...after, duration: next, objects: fitObjects(after.objects, next) };
}

/** Termina una edición: pistas al día y duración de la página según el contenido. */
export function finishEdit(before: Page, after: Page): Page {
  if (after === before) return before;
  return fitDuration(before, normalizeTracks(after));
}

// ---- Ayudas ----

function animationOf(object: DocumentObject): ObjectAnimation {
  return object.animation ?? { start: 0, end: null, enter: null, exit: null, emphasis: null, keyframes: [] };
}

/** El objeto con su tramo en [start, end) (siempre con final propio). */
export function withSpan(object: DocumentObject, start: number, end: number): DocumentObject {
  return { ...object, animation: { ...animationOf(object), start: Math.round(start), end: Math.round(end) } } as DocumentObject;
}

/** Mueve el clip entero `delta` ms, con sus fotogramas clave. */
export function shiftClip(object: DocumentObject, delta: number, duration: number): DocumentObject {
  if (delta === 0) return object;
  const animation = animationOf(object);
  const start = Math.max(0, animation.start + delta);
  const end = clipEnd(object, duration) + delta;
  return {
    ...object,
    animation: {
      ...animation,
      start: Math.round(start),
      end: Math.round(end),
      keyframes: animation.keyframes.map((frame) => ({ ...frame, time: Math.max(0, Math.round(frame.time + delta)) })),
    },
  } as DocumentObject;
}

function replace(objects: readonly DocumentObject[], next: ReadonlyMap<string, DocumentObject>): DocumentObject[] {
  return objects.map((object) => next.get(object.id) ?? object);
}

/** Corre `delta` ms los clips de la pista que empiezan en `from` o después (menos `except`). */
function ripple(track: ResolvedTrack, from: number, delta: number, except: string | null, duration: number): Map<string, DocumentObject> {
  const moved = new Map<string, DocumentObject>();
  if (delta === 0) return moved;
  for (const clip of track.clips) {
    if (clip.id === except || clipStart(clip) < from) continue;
    moved.set(clip.id, shiftClip(clip, delta, duration));
  }
  return moved;
}

/** Un clip «hasta el final» que deja de ser el último de su pista pasa a tener final propio. */
function concretize(object: DocumentObject, duration: number): DocumentObject {
  return isOpenEnded(object) ? withSpan(object, clipStart(object), duration) : object;
}

/** El inicio libre más cercano a `desired` para un clip de `length` en una pista. */
export function freeStart(clips: readonly { start: number; end: number }[], desired: number, length: number): number {
  const fits = (at: number) => at >= 0 && clips.every((clip) => at + length <= clip.start || at >= clip.end);
  const wanted = Math.max(0, Math.round(desired));
  if (fits(wanted)) return wanted;
  const candidates = clips.flatMap((clip) => [clip.end, clip.start - length]).filter(fits);
  if (candidates.length === 0) return Math.max(0, ...clips.map((clip) => clip.end));
  return candidates.reduce((best, at) => (Math.abs(at - wanted) < Math.abs(best - wanted) ? at : best));
}

function spansOf(track: ResolvedTrack, duration: number, except: string | null): { start: number; end: number }[] {
  return track.clips.filter((clip) => clip.id !== except).map((clip) => ({ start: clipStart(clip), end: clipEnd(clip, duration) }));
}

interface Located {
  base: Page;
  tracks: ResolvedTrack[];
  track: ResolvedTrack;
  object: DocumentObject;
  duration: number;
}

/** La página con sus pistas guardadas y dónde está el clip. */
function locate(page: Page, id: string): Located | null {
  const base = normalizeTracks(page);
  const tracks = resolveTracks(base);
  for (const track of tracks) {
    const object = track.clips.find((clip) => clip.id === id);
    if (object) return { base, tracks, track, object, duration: pageDuration(base) };
  }
  return null;
}

// ---- Cortar ----

/** Parte el clip en `at` (ms de la página). El trozo de la derecha recibe ids nuevos. */
export function splitClip(page: Page, id: string, at: number): { page: Page; id: string } | null {
  const found = locate(page, id);
  if (!found) return null;
  const { base, object, duration } = found;
  const start = clipStart(object);
  const end = clipEnd(object, duration);
  const cut = Math.round(at);
  if (cut < start + MIN_CLIP_MS || cut > end - MIN_CLIP_MS) return null;
  const animation = animationOf(object);
  let left = { ...object, animation: { ...animation, end: cut, exit: null } } as DocumentObject;
  let right = { ...withNewIds(object), animation: { ...animation, start: cut, enter: null }, transition: null } as DocumentObject;
  if (object.type === 'video' && left.type === 'video' && right.type === 'video' && !isFrozen(object) && !object.loop) {
    const media = Math.round(mediaAtLocal(object, cut - start));
    if (object.reverse) {
      const edge = Math.min(object.trimEnd - MIN_TRIM_MS, Math.max(object.trimStart + MIN_TRIM_MS, media));
      left = { ...left, trimStart: edge };
      right = { ...right, trimEnd: edge };
    } else {
      const edge = Math.min(object.trimEnd - MIN_TRIM_MS, Math.max(object.trimStart + MIN_TRIM_MS, media));
      left = { ...left, trimEnd: edge };
      right = { ...right, trimStart: edge };
    }
  }
  const objects: DocumentObject[] = [];
  for (const item of base.objects) {
    if (item.id !== id) objects.push(item);
    else objects.push(left, right);
  }
  return { page: finishEdit(page, { ...base, objects }), id: right.id };
}

// ---- Recortar los bordes ----

/**
 * Lleva un borde del clip a `target` (ms de la página), sin pisar a sus vecinos de pista ni
 * salirse del archivo. En un video, el recorte del archivo se mueve con el borde.
 */
export function trimClip(page: Page, id: string, edge: 'start' | 'end', target: number): Page {
  const found = locate(page, id);
  if (!found) return page;
  const { base, object, track, duration } = found;
  const start = clipStart(object);
  const end = clipEnd(object, duration);
  const others = spansOf(track, duration, id);
  const video = object.type === 'video' && !isFrozen(object) ? object : null;
  const speed = video ? speedOf(video) : 1;
  if (edge === 'start') {
    let low = Math.max(0, ...others.filter((clip) => clip.end <= start).map((clip) => clip.end));
    if (video) {
      const room = video.reverse ? video.sourceDuration - video.trimEnd : video.trimStart;
      low = Math.max(low, start - room / speed);
    }
    const next = Math.round(Math.min(end - MIN_CLIP_MS, Math.max(low, target)));
    if (next === start) return page;
    let changed = { ...object, animation: { ...animationOf(object), start: next } } as DocumentObject;
    if (video && changed.type === 'video') {
      const shift = (next - start) * speed;
      changed = video.reverse
        ? { ...changed, trimEnd: Math.round(Math.min(video.sourceDuration, Math.max(video.trimStart + MIN_TRIM_MS, video.trimEnd - shift))) }
        : { ...changed, trimStart: Math.round(Math.max(0, Math.min(video.trimEnd - MIN_TRIM_MS, video.trimStart + shift))) };
    }
    return finishEdit(page, { ...base, objects: replace(base.objects, new Map([[id, changed]])) });
  }
  const following = others.filter((clip) => clip.start >= end).map((clip) => clip.start);
  let high = following.length > 0 ? Math.min(...following) : MAX_PAGE_MS;
  if (video && !video.loop) {
    const room = video.reverse ? video.trimEnd : video.sourceDuration - video.trimStart;
    high = Math.min(high, start + room / speed);
  }
  const next = Math.round(Math.max(start + MIN_CLIP_MS, Math.min(high, target)));
  if (next === end && !isOpenEnded(object)) return page;
  let changed = withSpan(object, start, next);
  if (video && !video.loop && changed.type === 'video') {
    const span = (next - start) * speed;
    changed = video.reverse
      ? { ...changed, trimStart: Math.round(Math.max(0, video.trimEnd - span)) }
      : { ...changed, trimEnd: Math.round(Math.min(video.sourceDuration, video.trimStart + span)) };
    if (changed.trimEnd - changed.trimStart < MIN_TRIM_MS) return page;
  }
  return finishEdit(page, { ...base, objects: replace(base.objects, new Map([[id, changed]])) });
}

// ---- Mover ----

/**
 * Mueve el clip para que empiece en `start` (ms de la página) y, si se da, a otra pista. Si
 * ahí se pisaría con otro clip, va al hueco libre más cercano. Sus fotogramas clave van con él.
 */
export function moveClip(page: Page, id: string, start: number, trackId?: string): Page {
  const found = locate(page, id);
  if (!found) return page;
  const { base, object, tracks, duration } = found;
  const target = (trackId ? tracks.find((entry) => entry.track.id === trackId) : null) ?? found.track;
  const sameTrack = target === found.track;
  const from = clipStart(object);
  const open = isOpenEnded(object);
  const length = clipEnd(object, duration) - from;
  // Un clip «hasta el final» que se queda en su pista no puede pasar del final de la página.
  const wanted = open && sameTrack ? Math.min(Math.max(0, start), Math.max(0, duration - length)) : start;
  const at = Math.round(Math.min(freeStart(spansOf(target, duration, id), wanted, length), MAX_PAGE_MS - length));
  if (at === from && sameTrack) return page;
  const changes = new Map<string, DocumentObject>();
  let moved = shiftClip(object, at - from, duration);
  // Si sigue tocando el final, sigue siendo «hasta el final».
  if (open && sameTrack && at + length >= duration) moved = { ...moved, animation: { ...animationOf(moved), end: null } } as DocumentObject;
  if (!sameTrack) moved = { ...moved, track: target.track.id } as DocumentObject;
  changes.set(id, moved);
  for (const clip of target.clips) {
    if (clip.id !== id && isOpenEnded(clip) && clipStart(clip) <= at) changes.set(clip.id, concretize(clip, duration));
  }
  return finishEdit(page, { ...base, objects: replace(base.objects, changes) });
}

// ---- Duplicar ----

/** Copia el clip justo detrás de él en su pista; lo que venía después se corre. */
export function duplicateClip(page: Page, id: string): { page: Page; id: string } | null {
  const found = locate(page, id);
  if (!found) return null;
  const { base, object, track, duration } = found;
  const original = concretize(object, duration);
  const start = clipStart(original);
  const end = clipEnd(original, duration);
  const length = end - start;
  if (end + length > MAX_PAGE_MS) return null;
  const changes = ripple(track, end, length, id, duration);
  changes.set(id, original);
  const copy = { ...shiftClip(withNewIds(original), length, duration), transition: null } as DocumentObject;
  const objects: DocumentObject[] = [];
  for (const item of base.objects) {
    objects.push(changes.get(item.id) ?? item);
    if (item.id === id) objects.push(copy);
  }
  return { page: finishEdit(page, { ...base, objects }), id: copy.id };
}

// ---- Borrar ----

/** Quita el clip. Con `closeGap`, lo que venía después en su pista se corre para cerrar el hueco. */
export function deleteClip(page: Page, id: string, closeGap: boolean): Page {
  const found = locate(page, id);
  if (!found) return page;
  const { base, object, track, duration } = found;
  const start = clipStart(object);
  const end = clipEnd(object, duration);
  const changes = closeGap ? ripple(track, end, -(end - start), id, duration) : new Map<string, DocumentObject>();
  const objects = replace(base.objects.filter((item) => item.id !== id), changes);
  return finishEdit(page, { ...base, objects });
}

// ---- Velocidad ----

/**
 * Cambia la velocidad de un video. Su duración cambia con ella: lo que viene detrás se corre si
 * no cabe, y si el clip acorta y el siguiente estaba pegado, se acerca.
 */
export function setClipSpeed(page: Page, id: string, speed: number): Page {
  const found = locate(page, id);
  if (!found || found.object.type !== 'video') return page;
  const { base, track, duration } = found;
  const video: VideoObject = found.object;
  const next = Math.round(clampSpeed(speed) * 100) / 100;
  if (next === speedOf(video)) return page;
  const start = clipStart(video);
  let changed: DocumentObject = { ...video, speed: next };
  let changes = new Map<string, DocumentObject>();
  if (!isOpenEnded(video) && !video.loop && !isFrozen(video)) {
    const oldEnd = clipEnd(video, duration);
    const newEnd = Math.round(start + mediaSpan(video) / next);
    const touching = track.clips.some((clip) => clip.id !== id && Math.abs(clipStart(clip) - oldEnd) <= 1);
    if (newEnd > oldEnd || touching) changes = ripple(track, oldEnd, newEnd - oldEnd, id, duration);
    changed = withSpan(changed, start, newEnd);
  }
  changes.set(video.id, changed);
  return finishEdit(page, { ...base, objects: replace(base.objects, changes) });
}

// ---- Congelar ----

/**
 * Congela el fotograma del cabezal: parte el video ahí y mete un clip quieto de `hold` ms con ese
 * fotograma (sin sonido); lo que viene detrás en la pista se corre.
 */
export function freezeClip(page: Page, id: string, at: number, hold: number, name: string): { page: Page; id: string } | null {
  const found = locate(page, id);
  if (!found || found.object.type !== 'video') return null;
  const { duration } = found;
  const video = found.object;
  const start = clipStart(video);
  const end = clipEnd(video, duration);
  const cut = Math.round(Math.min(end, Math.max(start, at)));
  const length = Math.round(Math.max(MIN_CLIP_MS, hold));
  if (end + length > MAX_PAGE_MS) return null;
  const frame = Math.round(mediaAtLocal(video, cut - start));
  let working = found.base;
  const splitting = cut > start + MIN_CLIP_MS && cut < end - MIN_CLIP_MS;
  if (splitting) {
    const split = splitClip(working, id, cut);
    if (!split) return null;
    working = split.page;
  }
  const before = !splitting && cut <= start + MIN_CLIP_MS;
  const insertAt = before ? start : splitting ? cut : end;
  const track = findTrackOf(working, id);
  if (!track) return null;
  const workingDuration = pageDuration(working);
  const changes = ripple(track, insertAt, length, null, workingDuration);
  const still = {
    ...withNewIds(video),
    name,
    track: track.track.id,
    freezeAt: Math.min(video.sourceDuration, Math.max(0, frame)),
    muted: true,
    loop: false,
    transition: null,
    animation: { start: insertAt, end: insertAt + length, enter: null, exit: null, emphasis: null, keyframes: [] },
  } as VideoObject;
  const objects: DocumentObject[] = [];
  for (const item of working.objects) {
    if (before && item.id === id) objects.push(still);
    objects.push(changes.get(item.id) ?? (item.id === id ? concretize(item, workingDuration) : item));
    if (!before && item.id === id) objects.push(still);
  }
  return { page: finishEdit(page, { ...working, objects }), id: still.id };
}

// ---- Poner un clip nuevo ----

/**
 * Pone un objeto nuevo como clip de `length` ms desde `at`: en la pista pedida, o en la primera
 * de su tipo con sitio, o en una pista nueva arriba (con id `newTrackId`).
 */
export function placeClip(
  page: Page,
  object: DocumentObject,
  at: number,
  length: number,
  options: { trackId?: string | null; newTrackId: string; subtitles?: boolean; append?: boolean },
): Page {
  const base = normalizeTracks(page);
  const duration = pageDuration(base);
  const tracks = resolveTracks(base);
  const kind = kindFor(object);
  const span = Math.max(MIN_CLIP_MS, Math.round(length));
  // Mejora, bloque 4: «al final de su pista» pega el clip detrás del último de la pista de su tipo.
  const appendTo = options.append && !options.trackId ? appendTarget(tracks, kind, Boolean(options.subtitles), duration) : null;
  const wanted = appendTo ? appendTo.start : Math.max(0, Math.round(at));
  const free = (track: ResolvedTrack) => freeStart(spansOf(track, duration, null), wanted, span) === wanted;
  let target =
    (options.trackId ? tracks.find((entry) => entry.track.id === options.trackId) : undefined) ??
    appendTo?.track ??
    tracks.find((entry) => entry.track.kind === kind && Boolean(entry.track.subtitles) === Boolean(options.subtitles) && free(entry));
  let pageTracks = base.tracks ?? [];
  if (!target) {
    const track: Track = { id: options.newTrackId, kind, name: '', ...(options.subtitles ? { subtitles: true } : {}) };
    pageTracks = [...pageTracks, track];
    target = { track, implicit: false, clips: [] };
  }
  const targetId = target.track.id;
  const start = Math.round(Math.min(freeStart(spansOf(target, duration, null), wanted, span), MAX_PAGE_MS - span));
  const clip = { ...withSpan(object, start, start + span), track: targetId } as DocumentObject;
  const objects = base.objects.map((item) => (item.track === targetId && isOpenEnded(item) && clipStart(item) <= start ? concretize(item, duration) : item));
  return finishEdit(page, { ...base, tracks: pageTracks, objects: [...objects, clip] });
}

/**
 * La pista donde va un clip nuevo «al final de su pista»: la primera (la de más abajo) de su tipo
 * que no esté bloqueada, y el instante en que acaba su último clip (0 si está vacía). Sin pista de
 * ese tipo, `null` (se crea una).
 */
export function appendTarget(tracks: readonly ResolvedTrack[], kind: TrackKind, subtitles: boolean, duration: number): { track: ResolvedTrack; start: number } | null {
  const track = tracks.find(
    (entry) => entry.track.kind === kind && Boolean(entry.track.subtitles) === subtitles && !(entry.clips.length > 0 && entry.clips.every((clip) => clip.locked)),
  );
  if (!track) return null;
  const start = track.clips.reduce((end, clip) => Math.max(end, clipEnd(clip, duration)), 0);
  return { track, start: Math.round(start) };
}

/** Pistas visuales vacías de la página (se pueden quitar con un toque). */
export function emptyTracks(page: Page): string[] {
  return resolveTracks(page)
    .filter((entry) => entry.clips.length === 0)
    .map((entry) => entry.track.id);
}

// ---- Pistas ----

export function addTrack(page: Page, track: Track): Page {
  const base = normalizeTracks(page);
  return { ...base, tracks: [...(base.tracks ?? []), track] };
}

/** Quita la pista con todos sus clips. */
export function removeTrack(page: Page, trackId: string): Page {
  const base = normalizeTracks(page);
  if (!(base.tracks ?? []).some((track) => track.id === trackId)) return page;
  const objects = base.objects.filter((object) => object.track !== trackId);
  return finishEdit(page, { ...base, tracks: (base.tracks ?? []).filter((track) => track.id !== trackId), objects });
}

/** Sube (1) o baja (−1) una pista: sus clips pasan por encima o por debajo de los de la vecina. */
export function moveTrack(page: Page, trackId: string, direction: 1 | -1): Page {
  const base = normalizeTracks(page);
  const tracks = [...(base.tracks ?? [])];
  const index = tracks.findIndex((track) => track.id === trackId);
  const other = index + direction;
  if (index < 0 || other < 0 || other >= tracks.length) return page;
  [tracks[index], tracks[other]] = [tracks[other] as Track, tracks[index] as Track];
  const order = new Map(tracks.map((track, position) => [track.id, position]));
  const objects = base.objects
    .map((object, position) => ({ object, position }))
    .sort((a, b) => (order.get(a.object.track ?? '') ?? 0) - (order.get(b.object.track ?? '') ?? 0) || a.position - b.position)
    .map((entry) => entry.object);
  return { ...base, tracks, objects };
}

export function patchTrack(page: Page, trackId: string, patch: Partial<Pick<Track, 'name' | 'kind' | 'subtitles'>>): Page {
  const base = normalizeTracks(page);
  return { ...base, tracks: (base.tracks ?? []).map((track) => (track.id === trackId ? { ...track, ...patch } : track)) };
}

/** Oculta o bloquea todos los clips de una pista. */
export function setTrackClips(page: Page, trackId: string, patch: { visible?: boolean; locked?: boolean }): Page {
  const base = normalizeTracks(page);
  let changed = false;
  const objects = base.objects.map((object) => {
    if (object.track !== trackId) return object;
    const next = { ...object, ...patch };
    if (next.visible === object.visible && next.locked === object.locked) return object;
    changed = true;
    return next;
  });
  return changed ? { ...base, objects } : page;
}

/** Transición desde el clip anterior (`null` la quita). */
export function setClipTransition(page: Page, id: string, transition: ClipTransition | null): Page {
  const base = normalizeTracks(page);
  let changed = false;
  const objects = base.objects.map((object) => {
    if (object.id !== id) return object;
    changed = true;
    return { ...object, transition } as DocumentObject;
  });
  return changed ? { ...base, objects } : page;
}

/** El clip de la pista justo antes de este (pegado a él), si lo hay. */
export function previousClip(page: Page, id: string): DocumentObject | null {
  const tracks = resolveTracks(page);
  const duration = pageDuration(page);
  for (const track of tracks) {
    const object = track.clips.find((clip) => clip.id === id);
    if (!object) continue;
    const start = clipStart(object);
    return track.clips.find((clip) => clip.id !== id && !isOpenEnded(clip) && Math.abs(clipEnd(clip, duration) - start) <= 1) ?? null;
  }
  return null;
}

/** Clip de una pista en el instante `t`. */
export function clipAt(track: ResolvedTrack, t: number, duration: number): DocumentObject | null {
  return track.clips.find((clip) => t >= clipStart(clip) && t < clipEnd(clip, duration)) ?? null;
}
