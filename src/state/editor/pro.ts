// Verbos del video profesional (mejora, bloque 7): sonidos propios a la línea de tiempo, golpes,
// ducking, movimientos listos con fotogramas clave y el borrador de los momentos recomendados.
// Cada cambio del documento es un paso de deshacer y viaja en el .noxara.
import { detectBeats } from '../../core/audio/beats';
import type { RenderedAudio } from '../../core/audio/music';
import { pageOffsets } from '../../core/animation/timeline';
import { DEFAULT_DUCK_LEVEL, MAX_BEATS, MIN_DUCK_LEVEL, assetIdFromRef, defaultTransition, pageDuration, type AudioClip, type DocumentObject, type Keyframe, type NoxaraDocument, type Page, type TextObject, type VideoObject } from '../../core/document/model';
import { insertPagesAfter } from '../../core/document/pages';
import { newId } from '../../core/ids';
import { clipEnd, clipStart, resolveTracks } from '../../core/video/tracks';
import type { Moment } from '../../core/video/moments';
import { speedOf } from '../../core/video/clip-media';
import type { StepKey } from '../../editor-engine/history';
import { t } from '../../i18n/es-MX';
import { importFiles } from '../../features/library/actions';
import { wavFile } from '../../animation/sounds';
import { getAsset } from '../../storage/assets';
import { useAnimation } from '../animation';
import { toastError, toastSuccess } from '../toasts';
import { updateAnimation } from './animation';
import { applyDocument, getEngine } from './session';
import { currentPage, useEditor } from './store';
import { addAudioAt, currentOffset } from './video';

function fresh(): { doc: NoxaraDocument; page: Page } | null {
  getEngine()?.finishTextEditing();
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return null;
  return { doc: state.doc, page };
}

// ---- Música y efectos de sonido ----

export interface InsertSoundOptions {
  /** En el cabezal; si no, al final de la primera pista de audio libre. */
  atPlayhead: boolean;
  duck?: boolean;
  fadeIn?: number;
  fadeOut?: number;
  volume?: number;
}

/**
 * Guarda un sonido propio como WAV en la biblioteca y lo pone en una pista de audio con sus golpes
 * (la música) y el ducking si se pidió. Devuelve el id del clip.
 */
export async function insertGeneratedAudio(audio: RenderedAudio, name: string, options: InsertSoundOptions): Promise<string | null> {
  if (!fresh()) return null;
  const [asset] = await importFiles([wavFile(audio, name)]);
  if (!asset) return null;
  const offset = currentOffset();
  const start = options.atPlayhead ? offset + useAnimation.getState().time : offset;
  return addAudioAt(asset, start, null, !options.atPlayhead, {
    ...(audio.beats.length > 0 ? { beats: audio.beats.slice(0, MAX_BEATS) } : {}),
    ...(options.duck ? { duck: true } : {}),
    ...(options.fadeIn ? { fadeIn: options.fadeIn } : {}),
    ...(options.fadeOut ? { fadeOut: options.fadeOut } : {}),
    ...(options.volume !== undefined ? { volume: options.volume } : {}),
  });
}

// ---- Golpes y ducking ----

/** Cambia un clip de audio del diseño (un paso de deshacer). */
function changeClip(id: string, change: (clip: AudioClip) => AudioClip): void {
  const current = fresh();
  if (!current) return;
  let changed = false;
  const audio = (current.doc.audio ?? []).map((clip) => {
    if (clip.id !== id) return clip;
    const next = change(clip);
    changed = next !== clip;
    return next;
  });
  if (changed) applyDocument({ ...current.doc, audio });
}

export function setAudioBeats(id: string, beats: number[] | null): void {
  changeClip(id, (clip) => {
    const { beats: _old, ...rest } = clip;
    return beats && beats.length > 0 ? { ...rest, beats: beats.slice(0, MAX_BEATS) } : rest;
  });
}

export function setAudioDuck(id: string, duck: boolean): void {
  changeClip(id, (clip) => {
    if (Boolean(clip.duck) === duck) return clip;
    const { duck: _old, ...rest } = clip;
    return duck ? { ...rest, duck: true } : rest;
  });
}

export function setDuckLevel(level: number, key?: StepKey): void {
  const current = fresh();
  if (!current) return;
  const value = Math.round(Math.min(1, Math.max(MIN_DUCK_LEVEL, level)) * 100) / 100;
  if ((current.doc.duckLevel ?? DEFAULT_DUCK_LEVEL) === value) return;
  applyDocument({ ...current.doc, duckLevel: value }, key ? { key } : {});
}

/** Detecta los golpes de un audio importado (en el hilo principal: unos cientos de ms por minuto). */
export async function detectClipBeats(id: string): Promise<number | null> {
  const state = useEditor.getState();
  const clip = (state.doc?.audio ?? []).find((item) => item.id === id);
  const assetId = clip ? assetIdFromRef(clip.src) : null;
  if (!clip || !assetId) return null;
  try {
    const blob = (await getAsset(assetId))?.blob;
    if (!blob) return null;
    const context = new OfflineAudioContext(1, 1, 22050);
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
    const beats = detectBeats(channels, buffer.sampleRate);
    setAudioBeats(id, beats);
    return beats.length;
  } catch (error) {
    toastError(error);
    return null;
  }
}

// ---- Movimientos listos (fotogramas clave) ----

export const KEY_PRESETS = ['zoom-in', 'zoom-out', 'pan-right', 'pan-left', 'tilt', 'fade-in'] as const;
export type KeyPreset = (typeof KEY_PRESETS)[number];

/** Fotogramas de un movimiento listo entre `start` y `end` (ms de la página). Puro. */
export function presetKeyframes(preset: KeyPreset, start: number, end: number, pageWidth: number, ids: () => string): Keyframe[] {
  const frame = (time: number, patch: Partial<Keyframe>): Keyframe => ({ id: ids(), time: Math.round(time), dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear', ...patch });
  const pan = Math.round(pageWidth * 0.06);
  switch (preset) {
    case 'zoom-in':
      return [frame(start, {}), frame(end, { scale: 1.25 })];
    case 'zoom-out':
      return [frame(start, { scale: 1.25 }), frame(end, {})];
    case 'pan-right':
      return [frame(start, { dx: -pan, scale: 1.18 }), frame(end, { dx: pan, scale: 1.18 })];
    case 'pan-left':
      return [frame(start, { dx: pan, scale: 1.18 }), frame(end, { dx: -pan, scale: 1.18 })];
    case 'tilt':
      return [frame(start, { rotation: -3, scale: 1.1 }), frame(end, { rotation: 3, scale: 1.1, easing: 'ease-in-out' })];
    case 'fade-in':
      return [frame(start, { opacity: 0 }), frame(Math.min(end, start + 1000), { easing: 'ease-out' })];
  }
}

export function applyKeyPreset(objectId: string, preset: KeyPreset): void {
  const current = fresh();
  if (!current) return;
  const object = current.page.objects.find((item) => item.id === objectId);
  if (!object) return;
  const duration = pageDuration(current.page);
  const start = clipStart(object);
  const end = Math.max(start + 200, clipEnd(object, duration));
  updateAnimation(objectId, (animation) => ({ ...animation, keyframes: presetKeyframes(preset, start, end, current.doc.width, newId) }));
  toastSuccess(t.pro.presetApplied(t.pro.presets[preset]));
}

// ---- Momentos recomendados ----

/** Videos de la página (de primer nivel) para analizar, el más largo primero. */
export function pageVideos(page: Page): VideoObject[] {
  return page.objects.filter((object): object is VideoObject => object.type === 'video').sort((a, b) => b.trimEnd - b.trimStart - (a.trimEnd - a.trimStart));
}

/**
 * Página nueva (tras la actual) con los tramos elegidos uno tras otro, en una pista de video, y los
 * subtítulos que caen dentro de ellos. Puro.
 */
export function momentsPage(page: Page, video: VideoObject, moments: readonly Moment[], name: string, ids: () => string): Page {
  const rate = speedOf(video);
  const videoTrack = ids();
  const subtitleTrack = ids();
  const objects: DocumentObject[] = [];
  const subtitleSource = resolveTracks(page).find((entry) => entry.track.subtitles);
  const videoStartInPage = clipStart(video);
  let at = 0;
  for (const moment of moments) {
    const length = Math.round((moment.end - moment.start) / rate);
    if (length < 100) continue;
    objects.push({
      ...video,
      id: ids(),
      name: video.name,
      trimStart: Math.round(moment.start),
      trimEnd: Math.round(moment.end),
      loop: false,
      reverse: false,
      freezeAt: null,
      track: videoTrack,
      transition: null,
      animation: { start: at, end: at + length, enter: null, exit: null, emphasis: null, keyframes: [] },
    } as VideoObject);
    // Subtítulos del tramo (en tiempo de la página original → del archivo → del borrador).
    for (const clip of subtitleSource?.clips ?? []) {
      if (clip.type !== 'text') continue;
      const fileStart = video.trimStart + (clipStart(clip) - videoStartInPage) * rate;
      const fileEnd = video.trimStart + (clipEnd(clip, pageDuration(page)) - videoStartInPage) * rate;
      if (fileEnd <= moment.start || fileStart >= moment.end) continue;
      const from = at + Math.max(0, (fileStart - moment.start) / rate);
      const to = at + Math.min(length, (fileEnd - moment.start) / rate);
      if (to - from < 100) continue;
      const text: TextObject = { ...clip, id: ids(), track: subtitleTrack, transition: null, animation: { ...(clip.animation ?? { enter: null, exit: null, emphasis: null, keyframes: [] }), start: Math.round(from), end: Math.round(to), keyframes: [] } };
      objects.push(text);
    }
    at += length;
  }
  const hasSubtitles = objects.some((object) => object.type === 'text');
  return {
    id: ids(),
    name,
    background: page.background,
    objects,
    guides: [],
    transition: defaultTransition(),
    notes: '',
    duration: Math.max(500, at),
    tracks: [{ id: videoTrack, kind: 'video', name: '' }, ...(hasSubtitles ? [{ id: subtitleTrack, kind: 'text' as const, name: '', subtitles: true }] : [])],
  };
}

export function createMomentsDraft(videoId: string, moments: readonly Moment[], target: number): void {
  const current = fresh();
  if (!current) return;
  const video = current.page.objects.find((object): object is VideoObject => object.id === videoId && object.type === 'video');
  if (!video || moments.length === 0) return;
  const name = t.pro.draftName(target);
  const page = momentsPage(current.page, video, moments, name, newId);
  applyDocument(insertPagesAfter(current.doc, current.page.id, [page]), { pageId: page.id, selection: [] });
  useAnimation.setState({ time: 0, open: true });
  toastSuccess(t.pro.draftCreated(name));
}

/** Ms del diseño donde empieza la página actual (para quien lo necesite fuera de aquí). */
export function pageOffset(doc: NoxaraDocument, pageId: string): number {
  return pageOffsets(doc)[doc.pages.findIndex((page) => page.id === pageId)] ?? 0;
}
