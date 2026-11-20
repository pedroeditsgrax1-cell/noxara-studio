// Tiempos de vídeo y de audio, y mezcla del sonido. Puro: el navegador solo decodifica los
// archivos y reproduce o codifica lo que sale de aquí.
import { pageDuration, type AudioClip, type DocumentObject, type NoxaraDocument, type VideoObject } from '../document/model';
import { isFrozen, mediaAtLocal, mediaSpan, speedOf } from '../video/clip-media';
import { pageOffsets, type Timeline } from './timeline';

export { HOLD_MARGIN_MS } from '../video/clip-media';

/** Momento de la página en que empieza a reproducirse un vídeo. */
export function videoStart(object: Pick<VideoObject, 'animation'>): number {
  return object.animation?.start ?? 0;
}

export function trimLength(object: Pick<VideoObject, 'trimStart' | 'trimEnd'>): number {
  return mediaSpan(object);
}

/**
 * Milisegundos del archivo que se ven en el tiempo t de la página: con su velocidad, al revés o
 * congelado (mejora, bloque 2).
 */
export function videoMediaTime(
  object: Pick<VideoObject, 'animation' | 'trimStart' | 'trimEnd' | 'loop' | 'speed' | 'reverse' | 'freezeAt'>,
  t: number,
): number {
  return mediaAtLocal(object, t - videoStart(object));
}

/** Un trozo de sonido en una línea de tiempo. */
export interface PlayItem {
  src: string;
  /** Milisegundos en la línea de tiempo en que empieza. */
  start: number;
  /**
   * Milisegundos del archivo donde empieza el tramo que suena. El tramo mide `length × rate`;
   * hacia adelante suena desde aquí, al revés suena desde su final hacia aquí.
   */
  trimStart: number;
  length: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Si es un trozo recortado de una pista más larga: dónde empieza dentro de ella y cuánto dura la pista. Los fundidos son de la pista entera. */
  clipOffset: number;
  clipLength: number;
  /** Velocidad (también cambia el tono). Sin el campo, 1. */
  rate?: number;
  reverse?: boolean;
}

/** Volumen de un trozo a `t` ms de su inicio, con los fundidos de su pista. */
export function gainAt(item: PlayItem, t: number): number {
  const inClip = item.clipOffset + t;
  if (t < 0 || t > item.length) return 0;
  let gain = item.volume;
  if (item.fadeIn > 0) gain *= Math.min(1, inClip / item.fadeIn);
  if (item.fadeOut > 0) gain *= Math.min(1, (item.clipLength - inClip) / item.fadeOut);
  return Math.max(0, gain);
}

/** Milisegundos del archivo que suenan `t` ms después de que empieza el trozo. */
export function itemSourceTime(item: PlayItem, t: number): number {
  const rate = item.rate ?? 1;
  return item.reverse ? item.trimStart + (item.length - t) * rate : item.trimStart + t * rate;
}

function clipItem(clip: AudioClip): PlayItem {
  const rate = speedOf(clip);
  return {
    src: clip.src,
    start: clip.start,
    trimStart: clip.trimStart,
    length: clip.length,
    volume: clip.volume,
    fadeIn: clip.fadeIn,
    fadeOut: clip.fadeOut,
    clipOffset: 0,
    clipLength: clip.length,
    ...(rate !== 1 ? { rate } : {}),
    ...(clip.reverse ? { reverse: true } : {}),
  };
}

function walkVideos(objects: readonly DocumentObject[], visit: (video: VideoObject) => void): void {
  for (const object of objects) {
    if (object.type === 'video') visit(object);
    if (object.type === 'group') walkVideos(object.children, visit);
  }
}

/** Sonido de los vídeos de una página, en milisegundos de la página (con sus repeticiones). */
export function pageVideoItems(page: { objects: readonly DocumentObject[]; duration?: number }): PlayItem[] {
  const duration = pageDuration(page);
  const items: PlayItem[] = [];
  walkVideos(page.objects, (video) => {
    if (video.muted || video.volume <= 0 || !video.visible || isFrozen(video)) return;
    const rate = speedOf(video);
    const length = mediaSpan(video) / rate;
    const begin = videoStart(video);
    const end = Math.min(duration, video.animation?.end ?? duration);
    let at = begin;
    while (at < end) {
      const piece = Math.min(length, end - at);
      const trimStart = video.reverse ? video.trimEnd - piece * rate : video.trimStart;
      items.push({
        src: video.src,
        start: at,
        trimStart,
        length: piece,
        volume: video.volume,
        fadeIn: 0,
        fadeOut: 0,
        clipOffset: 0,
        clipLength: piece,
        ...(rate !== 1 ? { rate } : {}),
        ...(video.reverse ? { reverse: true } : {}),
      });
      if (!video.loop) break;
      at += length;
    }
  });
  return items;
}

/** Todo lo que suena en el diseño entero, en milisegundos del diseño. */
export function documentAudioItems(doc: Pick<NoxaraDocument, 'pages' | 'audio' | 'audioTracks'>): PlayItem[] {
  const offsets = pageOffsets(doc);
  const muted = new Set((doc.audioTracks ?? []).filter((track) => track.muted).map((track) => track.id));
  const items = (doc.audio ?? []).filter((clip) => !clip.muted && !(clip.track && muted.has(clip.track))).map(clipItem);
  doc.pages.forEach((page, index) => {
    const offset = offsets[index] ?? 0;
    for (const item of pageVideoItems(page)) items.push({ ...item, start: item.start + offset });
  });
  return items;
}

/**
 * Lo que suena en una línea de tiempo de páginas elegidas (exportar un rango o reproducir una
 * página): cada página se lleva el sonido que tiene en el diseño entero durante su tramo.
 */
export function timelineAudioItems(doc: Pick<NoxaraDocument, 'pages' | 'audio' | 'audioTracks'>, timeline: Timeline): PlayItem[] {
  const offsets = pageOffsets(doc);
  const all = documentAudioItems(doc);
  const out: PlayItem[] = [];
  for (const segment of timeline.segments) {
    const from = offsets[segment.pageIndex] ?? 0;
    const to = from + segment.duration;
    for (const item of all) {
      const begin = Math.max(item.start, from);
      const end = Math.min(item.start + item.length, to);
      if (end <= begin) continue;
      const cut = begin - item.start;
      const tail = item.start + item.length - end;
      const rate = item.rate ?? 1;
      out.push({
        ...item,
        start: segment.start + (begin - from),
        // Al revés, lo que se corta del principio es el final del tramo del archivo.
        trimStart: item.trimStart + (item.reverse ? tail : cut) * rate,
        length: end - begin,
        clipOffset: item.clipOffset + cut,
      });
    }
  }
  return out;
}

/** Sonido ya decodificado: un canal o dos, a la frecuencia de la mezcla. */
export interface DecodedAudio {
  sampleRate: number;
  channels: Float32Array[];
}

/**
 * Mezcla los trozos entre `from` y `to` (ms de la línea de tiempo) a `sampleRate`, en estéreo.
 * Los archivos deben estar ya a esa frecuencia. El resultado se recorta a −1…1.
 */
export function mixAudio(
  items: readonly PlayItem[],
  sources: ReadonlyMap<string, DecodedAudio>,
  from: number,
  to: number,
  sampleRate: number,
  channelCount = 2,
): Float32Array[] {
  const frames = Math.max(0, Math.round(((to - from) * sampleRate) / 1000));
  const out = Array.from({ length: channelCount }, () => new Float32Array(frames));
  for (const item of items) {
    const source = sources.get(item.src);
    if (!source || source.channels.length === 0) continue;
    const firstFrame = Math.max(0, Math.ceil(((item.start - from) * sampleRate) / 1000));
    const lastFrame = Math.min(frames, Math.floor(((item.start + item.length - from) * sampleRate) / 1000));
    for (let frame = firstFrame; frame < lastFrame; frame += 1) {
      const tItem = from + (frame * 1000) / sampleRate - item.start;
      const sourceIndex = Math.round((itemSourceTime(item, tItem) * source.sampleRate) / 1000);
      const gain = gainAt(item, tItem);
      if (gain === 0) continue;
      for (let channel = 0; channel < channelCount; channel += 1) {
        const data = source.channels[Math.min(channel, source.channels.length - 1)] as Float32Array;
        const sample = data[sourceIndex];
        if (sample === undefined) continue;
        (out[channel] as Float32Array)[frame] = ((out[channel] as Float32Array)[frame] as number) + sample * gain;
      }
    }
  }
  for (const channel of out) {
    for (let i = 0; i < channel.length; i += 1) {
      const value = channel[i] as number;
      if (value > 1) channel[i] = 1;
      else if (value < -1) channel[i] = -1;
    }
  }
  return out;
}
