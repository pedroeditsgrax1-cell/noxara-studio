// Verbos de la edición de video por pistas (mejora, bloque 2). Calculan el cambio con las
// funciones puras de `core/video` y lo aplican por `applyDocument`: cada uno es un paso de
// deshacer, se guarda en IndexedDB y viaja en el .noxara.
import { pageOffsets } from '../../core/animation/timeline';
import { cleanClip } from '../../core/animation/audio-edit';
import { cleanEffect } from '../../core/video/effects';
import {
  MAX_AUDIO_CLIPS,
  MAX_CLIP_EFFECTS,
  MAX_PAGE_MS,
  MIN_PAGE_MS,
  assetRef,
  pageDuration,
  type AudioClip,
  type BaseObject,
  type ClipFraming,
  type ClipEffect,
  type ClipLook,
  type ClipTransition,
  type DocumentObject,
  type FramingMode,
  type ImageObject,
  type NoxaraDocument,
  type Page,
  type TextObject,
  type TrackKind,
  type VideoObject,
} from '../../core/document/model';
import { newId } from '../../core/ids';
import { longestWordIndex } from '../../core/document/text-style';
import type { CropRect } from '../../core/photo/types';
import {
  addAudioTrack,
  deleteAudio,
  duplicateAudio,
  moveAudio,
  moveAudioTrack,
  normalizeAudio,
  patchAudioClip,
  patchAudioTrack,
  removeAudioTrack,
  resolveAudioTracks,
  separateAudio,
  setAudioKeepPitch,
  withKeepPitch,
  setAudioSpeed,
  splitAudio,
  trimAudio,
} from '../../core/video/audio-tracks';
import { isFrozen } from '../../core/video/clip-media';
import { applyFraming, changeFormat, cleanCrop, defaultFraming, framingFit, type VideoFormatId } from '../../core/video/format';
import { effectiveLook } from '../../core/video/look';
import { subtitleBox, subtitleFontSize, subtitleText, type Cue } from '../../core/video/subtitles';
import { safeZone } from '../../core/video/safe-zone';
import { subtitleStylePatch, type SubtitleStyleId } from '../../core/video/text-presets';
import {
  addTrack,
  clipEnd,
  clipStart,
  deleteClip,
  duplicateClip,
  findTrackOf,
  finishEdit,
  freezeClip,
  moveClip,
  moveTrack,
  normalizeTracks,
  patchTrack,
  placeClip,
  removeTrack,
  resolveTracks,
  setClipSpeed,
  setClipTransition,
  setTrackClips,
  splitClip,
  trimClip,
} from '../../core/video/tracks';
import type { StepKey } from '../../editor-engine/history';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';
import { useAnimation } from '../animation';
import { toastErrorText, toastSuccess } from '../toasts';
import { applyDocument, getEngine } from './session';
import { currentPage, useEditor } from './store';

/** La palabra más larga del texto, como lista (vacía si no hay palabras). */
function longestWord(text: string): number[] {
  const index = longestWordIndex(text);
  return index === null ? [] : [index];
}

/** Lo que dura un clip nuevo de imagen, texto o elemento. */
export const STILL_CLIP_MS = 3000;
export const SUBTITLE_MS = 2000;
export const FREEZE_MS = 2000;

function fresh(): { doc: NoxaraDocument; page: Page } | null {
  getEngine()?.finishTextEditing();
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return null;
  return { doc: state.doc, page };
}

function withPage(doc: NoxaraDocument, page: Page): NoxaraDocument {
  return { ...doc, pages: doc.pages.map((item) => (item.id === page.id ? page : item)) };
}

/** Aplica una página nueva si cambió. */
function commitPage(change: (page: Page, doc: NoxaraDocument) => Page, key?: StepKey, selection?: string[]): boolean {
  const current = fresh();
  if (!current) return false;
  const page = change(current.page, current.doc);
  if (page === current.page) return false;
  applyDocument(withPage(current.doc, page), { ...(key ? { key } : {}), ...(selection ? { selection } : {}) });
  return true;
}

function commitDoc(change: (doc: NoxaraDocument) => NoxaraDocument | null, key?: StepKey): boolean {
  const current = fresh();
  if (!current) return false;
  const doc = change(current.doc);
  if (!doc || doc === current.doc) return false;
  applyDocument(doc, key ? { key } : {});
  return true;
}

/** Inicio de la página actual en el diseño entero (los audios van en tiempo del diseño). */
export function currentOffset(): number {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return 0;
  return pageOffsets(state.doc)[state.doc.pages.findIndex((item) => item.id === page.id)] ?? 0;
}

function playhead(): number {
  return useAnimation.getState().time;
}

function objectOf(id: string): DocumentObject | undefined {
  return currentPage(useEditor.getState())?.objects.find((object) => object.id === id);
}

// ---- Clips de la página ----

export function moveClipTo(id: string, start: number, trackId?: string, key?: StepKey): void {
  commitPage((page) => moveClip(page, id, start, trackId), key);
}

export function trimClipTo(id: string, edge: 'start' | 'end', target: number, key?: StepKey): void {
  commitPage((page) => trimClip(page, id, edge, target), key);
}

/** Corta el clip en el cabezal (o el elegido en la línea de tiempo si es de audio). */
export function splitClipAt(id: string, at = playhead()): boolean {
  let created = '';
  const done = commitPage((page) => {
    const result = splitClip(page, id, at);
    created = result?.id ?? '';
    return result?.page ?? page;
  });
  if (done) useEditor.setState({ selection: [created] });
  else toastErrorText(t.video.cannotSplit);
  return done;
}

export function duplicateClipById(id: string): void {
  let created = '';
  const done = commitPage((page) => {
    const result = duplicateClip(page, id);
    created = result?.id ?? '';
    return result?.page ?? page;
  });
  if (done) useEditor.setState({ selection: [created] });
}

export function deleteClipById(id: string, closeGap: boolean): void {
  if (commitPage((page) => deleteClip(page, id, closeGap))) useEditor.setState({ selection: [] });
}

export function setSpeed(id: string, speed: number): void {
  commitPage((page) => setClipSpeed(page, id, speed), { id: `velocidad:${id}` });
}

export function setReverse(id: string, reverse: boolean): void {
  commitPage((page) => finishEdit(page, { ...page, objects: page.objects.map((object) => (object.id === id && object.type === 'video' ? { ...object, reverse } : object)) }));
}

/** «Conservar el tono» de un clip de video (bloque 6). Un paso de deshacer. */
export function setKeepPitch(id: string, keep: boolean): void {
  commitPage((page) => ({ ...page, objects: page.objects.map((object) => (object.id === id && object.type === 'video' ? withKeepPitch(object, keep) : object)) }));
}

/** «Conservar el tono» de un clip de audio del diseño (bloque 6). Un paso de deshacer. */
export function setAudioClipKeepPitch(id: string, keep: boolean): void {
  commitDoc((doc) => setAudioKeepPitch(doc, id, keep));
}

export function setClipMuted(id: string, muted: boolean): void {
  commitPage((page) => ({ ...page, objects: page.objects.map((object) => (object.id === id && object.type === 'video' ? { ...object, muted } : object)) }));
}

export function freezeAtPlayhead(id: string): void {
  let created = '';
  const done = commitPage((page) => {
    const result = freezeClip(page, id, playhead(), FREEZE_MS, t.video.frozenName(objectOf(id)?.name ?? ''));
    created = result?.id ?? '';
    return result?.page ?? page;
  });
  if (done) {
    useEditor.setState({ selection: [created] });
    toastSuccess(t.video.frozen);
  }
}

export function setTransition(id: string, transition: ClipTransition | null): void {
  commitPage((page) => setClipTransition(page, id, transition), { id: `transicion:${id}` });
}

/** Encuadre de un clip de imagen o video: su caja pasa a ser la página (o vuelve a la que tenía). */
export function setFraming(id: string, mode: FramingMode | null): void {
  const doc = useEditor.getState().doc;
  if (!doc) return;
  commitPage((page) => ({
    ...page,
    objects: page.objects.map((object) => {
      if (object.id !== id || (object.type !== 'image' && object.type !== 'video')) return object;
      if (mode === null) return { ...object, framing: null };
      const framing: ClipFraming = { ...(object.framing ?? defaultFraming(mode)), mode };
      return applyFraming({ ...object, framing, fit: framingFit(mode) } as ImageObject | VideoObject, doc);
    }),
  }));
}

export function setFramingCrop(id: string, crop: CropRect): void {
  commitPage(
    (page) => ({
      ...page,
      objects: page.objects.map((object) =>
        object.id === id && (object.type === 'image' || object.type === 'video') && object.framing ? { ...object, framing: { ...object.framing, crop: cleanCrop(crop) } } : object,
      ),
    }),
    { id: `recorte-clip:${id}` },
  );
}

/** Ajustes, filtro y croma de un video. `key` junta los cambios seguidos de un mismo control. */
export function setLook(id: string, look: ClipLook | null, key?: string): void {
  commitPage(
    (page) => ({
      ...page,
      objects: page.objects.map((object) => (object.id === id && object.type === 'video' ? { ...object, look: effectiveLook(look) ? look : null } : object)),
    }),
    key ? { id: `aspecto:${key}:${id}` } : undefined,
  );
}

export function separateAudioOf(id: string): void {
  const current = fresh();
  if (!current) return;
  const object = current.page.objects.find((item) => item.id === id);
  if (!object || object.type !== 'video') return;
  const duration = pageDuration(current.page);
  const result = separateAudio(current.doc, object, { start: clipStart(object), end: clipEnd(object, duration) }, currentOffset(), { clip: newId(), track: newId() });
  if (!result) {
    toastErrorText(isFrozen(object) ? t.video.frozenNoSound : object.muted ? t.video.alreadyMuted : t.errors['audio-limit']);
    return;
  }
  const page = { ...current.page, objects: current.page.objects.map((item) => (item.id === id ? { ...object, muted: true } : item)) };
  applyDocument(withPage(result.doc, page));
  useAnimation.setState({ audioClip: result.clipId });
  toastSuccess(t.video.audioSeparated);
}

// ---- Pistas de la página ----

export function addVisualTrack(kind: TrackKind, subtitles = false): string {
  const id = newId();
  commitPage((page) => addTrack(page, { id, kind, name: '', ...(subtitles ? { subtitles: true } : {}) }));
  return id;
}

export function removeVisualTrack(trackId: string): void {
  commitPage((page) => removeTrack(page, trackId), undefined, []);
}

export function moveVisualTrack(trackId: string, direction: 1 | -1): void {
  commitPage((page) => moveTrack(page, trackId, direction));
}

export function renameVisualTrack(trackId: string, name: string): void {
  commitPage((page) => patchTrack(page, trackId, { name: name.trim().slice(0, 200) }));
}

export function setVisualTrackHidden(trackId: string, hidden: boolean): void {
  commitPage((page) => setTrackClips(page, trackId, { visible: !hidden }));
  if (hidden) {
    const page = currentPage(useEditor.getState());
    const inTrack = new Set(page?.objects.filter((object) => object.track === trackId).map((object) => object.id));
    useEditor.setState((state) => ({ selection: state.selection.filter((id) => !inTrack.has(id)) }));
  }
}

export function setVisualTrackLocked(trackId: string, locked: boolean): void {
  commitPage((page) => setTrackClips(page, trackId, { locked }));
}

// ---- Audio ----

export function moveAudioTo(id: string, start: number, trackId?: string, key?: StepKey): void {
  commitDoc((doc) => moveAudio(doc, id, start, trackId), key);
}

export function trimAudioTo(id: string, edge: 'start' | 'end', target: number, key?: StepKey): void {
  commitDoc((doc) => trimAudio(doc, id, edge, target), key);
}

export function splitAudioAt(id: string, at = currentOffset() + playhead()): boolean {
  const created = newId();
  const done = commitDoc((doc) => splitAudio(doc, id, at, created));
  if (done) useAnimation.setState({ audioClip: created });
  else toastErrorText(t.video.cannotSplit);
  return done;
}

export function duplicateAudioById(id: string): void {
  const created = newId();
  if (commitDoc((doc) => duplicateAudio(doc, id, created))) useAnimation.setState({ audioClip: created });
  else toastErrorText(t.errors['audio-limit']);
}

export function deleteAudioById(id: string, closeGap: boolean): void {
  if (commitDoc((doc) => deleteAudio(doc, id, closeGap)) && useAnimation.getState().audioClip === id) useAnimation.setState({ audioClip: null });
}

export function setAudioClipSpeed(id: string, speed: number): void {
  commitDoc((doc) => setAudioSpeed(doc, id, speed), { id: `velocidad-audio:${id}` });
}

export function patchAudio(id: string, patch: Parameters<typeof patchAudioClip>[2], key?: string): void {
  commitDoc((doc) => patchAudioClip(doc, id, patch), key ? { id: `audio:${key}:${id}` } : undefined);
}

export function addMusicTrack(): string | null {
  const id = newId();
  const done = commitDoc((doc) => addAudioTrack(doc, { id, name: '', muted: false, locked: false }));
  if (!done) toastErrorText(t.errors['audio-limit']);
  return done ? id : null;
}

export function removeMusicTrack(trackId: string): void {
  commitDoc((doc) => removeAudioTrack(doc, trackId));
}

export function moveMusicTrack(trackId: string, direction: 1 | -1): void {
  commitDoc((doc) => moveAudioTrack(doc, trackId, direction));
}

export function setMusicTrack(trackId: string, patch: { muted?: boolean; locked?: boolean; name?: string }): void {
  commitDoc((doc) => patchAudioTrack(doc, trackId, patch));
}

// ---- Formato ----

export function setVideoFormat(id: VideoFormatId): void {
  const current = fresh();
  if (!current) return;
  const next = changeFormat(current.doc, id);
  if (next === current.doc) return;
  applyDocument(next);
  getEngine()?.fit();
  toastSuccess(t.video.formatChanged(id, next.width, next.height));
}

// ---- Clips nuevos ----

function baseObject(name: string): Omit<BaseObject, 'x' | 'y' | 'width' | 'height'> {
  return { id: newId(), name, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };
}

/** Dónde va un clip nuevo: al final de la pista de su tipo (por omisión) o en el cabezal. */
export type ClipPlacement = 'end' | 'playhead';

/**
 * Pone un video, una imagen o un audio de la biblioteca en la línea de tiempo. Mejora, bloque 4:
 * por omisión va al final de la pista de su tipo, pegado al anterior; con `playhead`, en el cabezal
 * (en una pista con sitio, o una nueva).
 */
export function addMediaClip(asset: AssetRecord, trackId?: string | null, placement: ClipPlacement = 'end'): void {
  const current = fresh();
  if (!current) return;
  const at = playhead();
  const doc = current.doc;
  if (asset.type.startsWith('audio/')) {
    addAudioAt(asset, placement === 'end' && !trackId ? audioAppendStart(doc) : currentOffset() + at, trackId ?? null, placement === 'end');
    return;
  }
  const full = { x: 0, y: 0, width: doc.width, height: doc.height };
  let object: DocumentObject;
  let length = STILL_CLIP_MS;
  if (asset.type.startsWith('video/')) {
    const duration = Math.max(1, Math.round(asset.duration ?? 1000));
    length = duration;
    object = {
      ...baseObject(asset.name),
      ...full,
      type: 'video',
      src: assetRef(asset.id),
      fit: 'contain',
      trimStart: 0,
      trimEnd: duration,
      sourceDuration: duration,
      muted: false,
      volume: 1,
      loop: false,
      framing: defaultFraming('fit'),
    } satisfies VideoObject;
  } else {
    object = { ...baseObject(asset.name), ...full, type: 'image', src: assetRef(asset.id), fit: 'contain', framing: defaultFraming('fit') } satisfies ImageObject;
  }
  let page = placeClip(current.page, object, at, length, { trackId: trackId ?? null, newTrackId: newId(), append: placement === 'end' });
  // En una página vacía, la página dura lo que el primer clip.
  if (current.page.objects.length === 0) {
    const placed = page.objects.find((item) => item.id === object.id);
    page = { ...page, duration: Math.max(MIN_PAGE_MS, Math.min(MAX_PAGE_MS, Math.round((placed ? clipStart(placed) : at) + length))) };
  }
  applyDocument(withPage(doc, page), { selection: [object.id] });
  useAnimation.setState({ open: true });
}

/** Final del último clip de la primera pista de audio (en ms del diseño): ahí va un audio nuevo. */
function audioAppendStart(doc: NoxaraDocument): number {
  const track = resolveAudioTracks(normalizeAudio(doc)).find((entry) => !entry.track.locked);
  return track ? track.clips.reduce((end, clip) => Math.max(end, clip.start + clip.length), 0) : 0;
}

/** Un audio en el diseño en `start` (ms del diseño), en la primera pista de audio con sitio. */
export function addAudioAt(asset: AssetRecord, start: number, trackId: string | null, append = false, extra: Partial<Pick<AudioClip, 'beats' | 'duck' | 'fadeIn' | 'fadeOut' | 'volume'>> = {}): string | null {
  const current = fresh();
  if (!current) return null;
  if ((current.doc.audio ?? []).length >= MAX_AUDIO_CLIPS) {
    toastErrorText(t.errors['audio-limit']);
    return null;
  }
  const base = normalizeAudio(current.doc);
  const sourceDuration = Math.max(100, Math.round(asset.duration ?? 1000));
  const length = sourceDuration;
  const tracks = resolveAudioTracks(base);
  const fits = (clips: AudioClip[]) => clips.every((clip) => start + length <= clip.start || start >= clip.start + clip.length);
  const target =
    (trackId ? tracks.find((entry) => entry.track.id === trackId) : undefined) ??
    (append ? tracks.find((entry) => !entry.track.locked) : undefined) ??
    tracks.find((entry) => !entry.track.locked && fits(entry.clips));
  let audioTracks = base.audioTracks ?? [];
  let targetId = target?.track.id;
  if (!targetId) {
    targetId = newId();
    audioTracks = [...audioTracks, { id: targetId, name: '', muted: false, locked: false }];
  }
  const clip = cleanClip({ id: newId(), name: asset.name, src: assetRef(asset.id), start: Math.round(start), trimStart: 0, length, sourceDuration, volume: 1, fadeIn: 0, fadeOut: 0, track: targetId, ...extra });
  let next: NoxaraDocument = { ...base, audioTracks, audio: [...(base.audio ?? []), clip] };
  // Si cae encima de otro clip de esa pista, va al hueco libre más cercano.
  next = moveAudio(next, clip.id, clip.start, targetId);
  applyDocument(next);
  useAnimation.setState({ audioClip: clip.id, open: true });
  useEditor.setState({ selection: [] });
  toastSuccess(t.animation.audioAdded(asset.name));
  return clip.id;
}

function textAt(text: string, page: { width: number; height: number }): TextObject {
  const fontSize = Math.max(12, Math.round(Math.min(page.width, page.height) / 12));
  const box = subtitleBox(page, fontSize, 1);
  return {
    ...subtitleText(baseObject(t.video.textClipName), text, page),
    fontSize,
    strokeWidth: Math.max(1, Math.round(fontSize * 0.1)),
    x: box.x,
    y: Math.round((page.height - box.height) / 2),
    width: box.width,
    height: box.height,
  };
}

/** Texto nuevo en el cabezal, en una pista de texto (3 s). */
export function addTextClip(): void {
  const current = fresh();
  if (!current) return;
  const object = textAt(t.video.textClipPlaceholder, current.doc);
  const page = placeClip(current.page, object, playhead(), STILL_CLIP_MS, { newTrackId: newId() });
  applyDocument(withPage(current.doc, page), { selection: [object.id] });
}

/** La pista de subtítulos de la página (la crea si no hay). */
function subtitleTrackId(page: Page): string | null {
  return resolveTracks(page).find((entry) => entry.track.subtitles)?.track.id ?? null;
}

/** Mide un texto con el motor (alto real según sus líneas); sin motor, la estimación. */
function measured(object: TextObject): TextObject {
  const engine = getEngine();
  if (!engine) return object;
  const height = engine.measureText(object).height;
  const bottom = object.y + object.height;
  return { ...object, height, y: Math.round(bottom - height) };
}

/**
 * Subtítulo nuevo en el cabezal (2 s), en la pista de subtítulos. Mejora, bloque 4: empieza vacío
 * (el campo muestra una ayuda gris) y un subtítulo vacío no sale en el video.
 */
export function addSubtitle(text = ''): string | null {
  const current = fresh();
  if (!current) return null;
  const object = measured(subtitleText(baseObject(t.video.subtitleName), text, current.doc));
  const trackId = subtitleTrackId(current.page);
  const page = placeClip(current.page, object, playhead(), SUBTITLE_MS, { trackId, newTrackId: newId(), subtitles: true });
  applyDocument(withPage(current.doc, page), { selection: [object.id] });
  // La ventana de subtítulos lleva el foco a su campo para escribirlo ya.
  useAnimation.setState({ subtitles: true, focusCue: object.id });
  return object.id;
}

/** Subtítulos de la página, por orden. */
export function subtitleCues(page: Page): { id: string; start: number; end: number; text: string }[] {
  const duration = pageDuration(page);
  const track = resolveTracks(page).find((entry) => entry.track.subtitles);
  if (!track) return [];
  return track.clips.filter((clip): clip is TextObject => clip.type === 'text').map((clip) => ({ id: clip.id, start: clipStart(clip), end: clipEnd(clip, duration), text: clip.text }));
}

/** Los subtítulos con texto (los vacíos no salen en el video ni en el .srt). */
export function writtenCues(page: Page): { id: string; start: number; end: number; text: string }[] {
  return subtitleCues(page).filter((cue) => cue.text.trim() !== '');
}

/** Cambia el texto o los tiempos de un subtítulo. */
export function patchSubtitle(id: string, patch: { text?: string; start?: number; end?: number }): void {
  const object = objectOf(id);
  if (!object || object.type !== 'text') return;
  if (patch.text !== undefined && patch.text !== object.text) {
    const next = measured({ ...object, text: patch.text.trim() === '' ? '' : patch.text.slice(0, 2000) });
    commitPage((page) => ({ ...page, objects: page.objects.map((item) => (item.id === id ? next : item)) }), { id: `subtitulo-texto:${id}` });
  }
  if (patch.start !== undefined) trimClipTo(id, 'start', patch.start);
  if (patch.end !== undefined) trimClipTo(id, 'end', patch.end);
}

/** Pone los subtítulos de un .srt en la pista de subtítulos (los que ya hay se conservan). */
export function importCues(cues: readonly Cue[]): number {
  const current = fresh();
  if (!current || cues.length === 0) return 0;
  let page = normalizeTracks(current.page);
  let trackId = subtitleTrackId(page);
  if (!trackId) {
    trackId = newId();
    page = addTrack(page, { id: trackId, kind: 'text', name: '', subtitles: true });
  }
  const fontSize = subtitleFontSize(current.doc);
  let added = 0;
  for (const cue of cues) {
    const object = measured({ ...subtitleText(baseObject(t.video.subtitleName), cue.text, current.doc), fontSize });
    const before = page;
    page = placeClip(page, object, cue.start, cue.end - cue.start, { trackId, newTrackId: newId(), subtitles: true });
    if (page !== before) added += 1;
  }
  applyDocument(withPage(current.doc, page));
  return added;
}

/**
 * Estilo de subtítulo listo (mejora, bloque 5). Va a todos los subtítulos de la página; si no hay,
 * al texto elegido; si tampoco, crea un subtítulo nuevo con ese estilo. Un paso de deshacer. Cada
 * texto conserva su línea de abajo y vuelve a medirse con su tipografía nueva.
 */
export async function applySubtitlePreset(id: SubtitleStyleId): Promise<'subtitles' | 'selection' | 'new' | null> {
  const current = fresh();
  if (!current) return null;
  const cues = new Set(subtitleCues(current.page).map((cue) => cue.id));
  const selected = new Set(useEditor.getState().selection);
  let mode: 'subtitles' | 'selection' | 'new' = cues.size > 0 ? 'subtitles' : 'selection';
  let targets = current.page.objects.filter((object): object is TextObject => object.type === 'text' && (mode === 'subtitles' ? cues.has(object.id) : selected.has(object.id)));
  if (targets.length === 0) {
    const created = addSubtitle(t.redes.subtitleSample);
    if (!created) return null;
    mode = 'new';
    const page = currentPage(useEditor.getState());
    targets = (page?.objects ?? []).filter((object): object is TextObject => object.type === 'text' && object.id === created);
  }
  const doc = useEditor.getState().doc ?? current.doc;
  // Antes de medir, la tipografía nueva tiene que estar cargada.
  const patches = new Map(targets.map((object) => [object.id, subtitleStylePatch(id, object, doc)]));
  await getEngine()?.prepareFonts(targets.map((object) => ({ ...object, ...patches.get(object.id) }) as TextObject));
  const zone = safeZone(doc);
  commitPage((page) => ({
    ...page,
    objects: page.objects.map((object) => {
      const patch = patches.get(object.id);
      if (!patch || object.type !== 'text') return object;
      const next = measured({ ...object, ...patch } as TextObject);
      const bottom = object.y + object.height;
      // En verticales, la línea de abajo no sale de la zona segura aunque el texto crezca.
      const y = Math.round(bottom - next.height);
      return { ...next, y: zone ? Math.max(zone.top, y) : y };
    }),
  }));
  toastSuccess(t.redes.subtitleStyleApplied(t.redes.subtitleStyles[id], mode === 'subtitles' ? targets.length : 1));
  return mode;
}

/** Aplica el estilo (tamaño, colores, posición) de un subtítulo a todos los de su pista. */
export function applySubtitleStyle(id: string): void {
  const source = objectOf(id);
  if (!source || source.type !== 'text') return;
  const track = findTrackOf(currentPage(useEditor.getState()) as Page, id);
  if (!track) return;
  const style: Partial<TextObject> = {
    fontFamily: source.fontFamily,
    fontSize: source.fontSize,
    fontWeight: source.fontWeight,
    italic: source.italic,
    color: source.color,
    stroke: source.stroke,
    strokeWidth: source.strokeWidth,
    align: source.align,
    x: source.x,
    width: source.width,
    gradient: source.gradient,
    // Mejora, bloque 5: también la caja de fondo, la sombra y el color resaltado (las palabras no:
    // cada subtítulo tiene su texto).
    box: source.box ?? null,
    shadow: source.shadow,
    lineHeight: source.lineHeight,
    letterSpacing: source.letterSpacing,
  };
  const highlightColor = source.highlight?.color ?? null;
  const bottom = source.y + source.height;
  commitPage((page) => ({
    ...page,
    objects: page.objects.map((object) => {
      if (object.type !== 'text' || object.track !== track.track.id || object.id === id) return object;
      const highlight = highlightColor ? { color: highlightColor, words: object.highlight?.words ?? longestWord(object.text) } : null;
      const next = measured({ ...object, ...style, highlight } as TextObject);
      return { ...next, y: Math.round(bottom - next.height) };
    }),
  }));
  toastSuccess(t.video.styleApplied);
}

// ---- Mejora, bloque 7: efectos por clip y subtítulos automáticos ----

/** Cambia los efectos de video de un clip (un paso de deshacer; `key` junta los de un deslizador). */
export function setClipEffects(id: string, effects: readonly ClipEffect[], key?: StepKey): void {
  commitPage(
    (page) => ({
      ...page,
      objects: page.objects.map((object) => {
        if (object.id !== id) return object;
        const { effects: _old, ...rest } = object;
        return (effects.length > 0 ? { ...rest, effects: effects.slice(0, MAX_CLIP_EFFECTS).map(cleanEffect) } : rest) as DocumentObject;
      }),
    }),
    key,
  );
}

/** Un subtítulo listo para poner: tiempos de la página y, si se resalta, qué palabra. */
export interface CaptionCue {
  start: number;
  end: number;
  text: string;
  /** Palabra resaltada (estilo «palabra resaltada»). */
  word?: number;
}

/**
 * Pone subtítulos automáticos en la pista de subtítulos (un paso de deshacer). Con `replace` se
 * quitan antes los que había. Con palabras resaltadas, todos llevan el estilo «palabra resaltada»
 * y cada uno marca la palabra que se dice.
 */
export function addCaptions(cues: readonly CaptionCue[], replace: boolean): number {
  const current = fresh();
  if (!current || cues.length === 0) return 0;
  let page = normalizeTracks(current.page);
  if (replace) {
    const old = new Set(subtitleCues(page).map((cue) => cue.id));
    page = { ...page, objects: page.objects.filter((object) => !old.has(object.id)) };
  }
  let trackId = subtitleTrackId(page);
  if (!trackId) {
    trackId = newId();
    page = addTrack(page, { id: trackId, kind: 'text', name: '', subtitles: true });
  }
  const fontSize = subtitleFontSize(current.doc);
  const highlighted = cues.some((cue) => cue.word !== undefined);
  let added = 0;
  for (const cue of cues) {
    let object: TextObject = { ...subtitleText(baseObject(t.video.subtitleName), cue.text, current.doc), fontSize };
    if (highlighted) {
      // Estilo «palabra resaltada» (su color sale del estilo listo) con la palabra que se dice.
      const patch = subtitleStylePatch('resaltada', object, current.doc);
      const highlight = patch.highlight ? { ...patch.highlight, words: cue.word === undefined ? [] : [cue.word] } : null;
      object = { ...object, ...patch, highlight } as TextObject;
    }
    object = measured(object);
    const zone = safeZone(current.doc);
    if (zone) object = { ...object, y: Math.max(zone.top, Math.min(object.y, zone.bottom - object.height)) };
    const before = page;
    page = placeClip(page, object, cue.start, Math.max(100, cue.end - cue.start), { trackId, newTrackId: newId(), subtitles: true });
    if (page !== before) added += 1;
  }
  applyDocument(withPage(current.doc, page));
  return added;
}
