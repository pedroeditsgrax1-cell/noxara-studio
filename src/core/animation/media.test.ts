import { describe, expect, it } from 'vitest';
import { avcCodec, estimateGifBytes, gifDelays, gifSize, keyframeInterval, videoBitrate, videoSize } from '../export/video';
import { MAX_AUDIO_CLIPS, type AudioClip, type NoxaraDocument, type Page, type VideoObject } from '../document/model';
import { addClip, cleanClip, newClip, patchClip, removeClip, trimClipStart } from './audio-edit';
import { documentAudioItems, gainAt, mixAudio, pageVideoItems, timelineAudioItems, videoMediaTime, type PlayItem } from './media';
import { buildTimeline, documentDuration, formatTime, frameCount, frameTime, pageOffsets, planAt, transitionLayers } from './timeline';

function page(id: string, duration: number, patch: Partial<Page> = {}): Page {
  return { id, name: id, background: { type: 'solid', color: '#FFFFFF' }, objects: [], guides: [], transition: { type: 'none', duration: 600 }, notes: '', duration, ...patch };
}

function doc(pages: Page[], audio: AudioClip[] = []): NoxaraDocument {
  return { schemaVersion: 8, id: 'd', name: 'D', kind: 'custom', width: 100, height: 100, unit: 'px', dpi: 72, pages, audio, createdAt: 0, updatedAt: 0 };
}

function video(patch: Partial<VideoObject> = {}): VideoObject {
  return {
    id: 'v',
    name: 'v',
    type: 'video',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    src: 'asset:vid',
    fit: 'contain',
    trimStart: 1000,
    trimEnd: 3000,
    sourceDuration: 5000,
    muted: false,
    volume: 0.5,
    loop: false,
    ...patch,
  };
}

const clip = (patch: Partial<AudioClip> = {}): AudioClip => ({
  id: 'c',
  name: 'c',
  src: 'asset:aud',
  start: 0,
  trimStart: 0,
  length: 1000,
  sourceDuration: 10000,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  ...patch,
});

describe('línea de tiempo del diseño', () => {
  const d = doc([page('a', 2000), page('b', 3000, { transition: { type: 'push', duration: 800 } }), page('c', 1000, { transition: { type: 'fade', duration: 5000 } })]);

  it('las páginas van una tras otra; la transición entra al principio de la página que llega', () => {
    expect(pageOffsets(d)).toEqual([0, 2000, 5000]);
    expect(documentDuration(d)).toBe(6000);
    const timeline = buildTimeline(d, [0, 1, 2]);
    expect(timeline.total).toBe(6000);
    expect(timeline.segments.map((segment) => [segment.pageIndex, segment.start, segment.transition?.duration ?? null])).toEqual([
      [0, 0, null],
      [1, 2000, 800],
      // Nunca más larga que la página.
      [2, 5000, 1000],
    ]);
  });

  it('un rango salteado empieza por su primera página, sin transición', () => {
    const timeline = buildTimeline(d, [2, 0]);
    expect(timeline.segments.map((segment) => [segment.pageIndex, segment.start, segment.transition])).toEqual([
      [2, 0, null],
      [0, 1000, null],
    ]);
  });

  it('cada instante sabe qué página, qué momento de ella y si hay transición', () => {
    const timeline = buildTimeline(d, [0, 1, 2]);
    expect(planAt(timeline, 0)).toMatchObject({ local: 0, transition: null });
    expect(planAt(timeline, 1999.9)?.segment.pageIndex).toBe(0);
    const inside = planAt(timeline, 2400);
    expect(inside?.segment.pageIndex).toBe(1);
    expect(inside?.local).toBe(400);
    expect(inside?.transition).toMatchObject({ progress: 0.5, type: 'push' });
    expect(inside?.transition?.from.pageIndex).toBe(0);
    expect(planAt(timeline, 2800)?.transition).toBeNull();
    expect(planAt(timeline, 99999)).toMatchObject({ local: 1000 });
  });

  it('fotogramas: cuántos y en qué instante', () => {
    expect(frameCount(6000, 30)).toBe(180);
    expect(frameCount(1001, 30)).toBe(31);
    expect(frameCount(0, 30)).toBe(1);
    expect(frameTime(30, 30)).toBe(1000);
    expect(formatTime(65300)).toBe('1:05.3');
    expect(formatTime(4000)).toBe('4.0 s');
  });

  it('las capas de la transición empiezan y terminan como en la presentación', () => {
    expect(transitionLayers('fade', 0).incoming.opacity).toBe(0);
    expect(transitionLayers('fade', 1).incoming.opacity).toBe(1);
    expect(transitionLayers('slide', 0).incoming.translateX).toBe(1);
    expect(transitionLayers('push', 1)).toMatchObject({ incoming: { translateX: 0 }, outgoing: { translateX: -1 } });
    expect(transitionLayers('zoom', 0).incoming).toMatchObject({ scale: 0.82, opacity: 0 });
    expect(transitionLayers('zoom', 1).outgoing).toMatchObject({ scale: 1.08, opacity: 0 });
    expect(transitionLayers('wipe', 0).incoming.clipRight).toBe(1);
    expect(transitionLayers('wipe', 1).incoming.clipRight).toBe(0);
    expect(transitionLayers('none', 0.5).outgoing).toBeNull();
  });
});

describe('vídeo en el tiempo', () => {
  it('empieza al aparecer el objeto, se recorta y se queda en el último fotograma', () => {
    const still = video({ animation: { start: 500, end: null, enter: null, exit: null, emphasis: null, keyframes: [] } });
    expect(videoMediaTime(still, 0)).toBe(1000);
    expect(videoMediaTime(still, 1500)).toBe(2000);
    expect(videoMediaTime(still, 99999)).toBe(2998);
  });

  it('con repetición vuelve al inicio del recorte', () => {
    const looping = video({ loop: true });
    expect(videoMediaTime(looping, 2500)).toBe(1500);
    expect(videoMediaTime(looping, 4000)).toBe(1000);
  });

  it('su sonido: con volumen, recortado, repetido hasta el final de la página; sin sonido si está silenciado', () => {
    const items = pageVideoItems({ objects: [video({ loop: true })], duration: 5000 });
    expect(items.map((item) => [item.start, item.trimStart, item.length])).toEqual([
      [0, 1000, 2000],
      [2000, 1000, 2000],
      [4000, 1000, 1000],
    ]);
    expect(items[0]?.volume).toBe(0.5);
    expect(pageVideoItems({ objects: [video({ muted: true })], duration: 5000 })).toEqual([]);
    expect(pageVideoItems({ objects: [video({ volume: 0 })], duration: 5000 })).toEqual([]);
  });
});

describe('audio del diseño', () => {
  it('pistas y sonido de los vídeos van sobre el diseño entero', () => {
    const d = doc([page('a', 2000), page('b', 3000, { objects: [video()] })], [clip({ start: 1500, length: 2000 })]);
    const items = documentAudioItems(d);
    expect(items.map((item) => [item.src, item.start])).toEqual([
      ['asset:aud', 1500],
      ['asset:vid', 2000],
    ]);
  });

  it('exportar un rango se lleva solo el sonido de esas páginas, sin perder los fundidos de la pista', () => {
    const d = doc([page('a', 2000), page('b', 2000), page('c', 2000)], [clip({ start: 1000, length: 4000, fadeIn: 2000, fadeOut: 2000 })]);
    const timeline = buildTimeline(d, [1]);
    const [piece] = timelineAudioItems(d, timeline);
    expect(piece).toMatchObject({ start: 0, trimStart: 1000, length: 2000, clipOffset: 1000, clipLength: 4000 });
    // En el diseño, a 1 s de su inicio el fundido de entrada va por la mitad.
    expect(gainAt(piece as PlayItem, 0)).toBeCloseTo(0.5);
    // Dos páginas salteadas: cada una con su trozo.
    const skipped = timelineAudioItems(d, buildTimeline(d, [0, 2]));
    expect(skipped.map((item) => [item.start, item.trimStart, item.length])).toEqual([
      [1000, 0, 1000],
      [2000, 3000, 1000],
    ]);
  });

  it('el volumen con fundidos de entrada y de salida', () => {
    const item: PlayItem = { src: 's', start: 0, trimStart: 0, length: 1000, volume: 0.8, fadeIn: 200, fadeOut: 400, clipOffset: 0, clipLength: 1000 };
    expect(gainAt(item, 0)).toBe(0);
    expect(gainAt(item, 100)).toBeCloseTo(0.4);
    expect(gainAt(item, 500)).toBeCloseTo(0.8);
    expect(gainAt(item, 800)).toBeCloseTo(0.4);
    expect(gainAt(item, 1000)).toBe(0);
    expect(gainAt(item, 1200)).toBe(0);
  });

  it('la mezcla coloca cada muestra en su sitio, suma, recorta a ±1 y copia el mono a los dos canales', () => {
    const rate = 1000;
    const ramp = { sampleRate: rate, channels: [Float32Array.from({ length: 1000 }, (_, i) => i / 1000)] };
    const loud = { sampleRate: rate, channels: [new Float32Array(1000).fill(0.9), new Float32Array(1000).fill(-0.9)] };
    const base = { volume: 1, fadeIn: 0, fadeOut: 0, clipOffset: 0 };
    const items: PlayItem[] = [
      { ...base, src: 'ramp', start: 100, trimStart: 500, length: 200, clipLength: 200 },
      { ...base, src: 'loud', start: 250, trimStart: 0, length: 100, clipLength: 100 },
      { ...base, src: 'loud', start: 250, trimStart: 0, length: 100, clipLength: 100 },
    ];
    const [left, right] = mixAudio(items, new Map([['ramp', ramp], ['loud', loud]]), 0, 400, rate, 2);
    expect(left).toHaveLength(400);
    expect(left?.[99]).toBe(0);
    expect(left?.[100]).toBeCloseTo(0.5);
    expect(left?.[200]).toBeCloseTo(0.6);
    expect(right?.[200]).toBeCloseTo(0.6);
    // 0.65 + 0.9 + 0.9 > 1 y 0.66 − 1.8 < −1: se recorta.
    expect(left?.[250]).toBe(1);
    expect(right?.[260]).toBe(-1);
    // Acabada la rampa, solo suenan los dos fuertes (también recortados) hasta su final.
    expect(left?.[300]).toBe(1);
    expect(left?.[349]).toBe(1);
    expect(left?.[350]).toBe(0);
  });

  it('una ventana que empieza más tarde desplaza todo', () => {
    const tone = { sampleRate: 100, channels: [new Float32Array(100).fill(0.25)] };
    const item: PlayItem = { src: 't', start: 500, trimStart: 0, length: 1000, volume: 1, fadeIn: 0, fadeOut: 0, clipOffset: 0, clipLength: 1000 };
    const [channel] = mixAudio([item], new Map([['t', tone]]), 1000, 2000, 100, 1);
    expect(channel?.[0]).toBeCloseTo(0.25);
    expect(channel?.[49]).toBeCloseTo(0.25);
    expect(channel?.[50]).toBe(0);
  });

  it('las pistas se quedan dentro de su archivo y recortar el inicio deja el final quieto', () => {
    const cleaned = cleanClip(clip({ start: -5, trimStart: 9990, length: 999999, fadeIn: 99999, fadeOut: -1, volume: 3 }));
    expect(cleaned).toMatchObject({ start: 0, trimStart: 9900, length: 100, fadeIn: 50, fadeOut: 0, volume: 1 });
    const original = clip({ start: 2000, trimStart: 500, length: 3000 });
    const trimmed = { ...original, ...trimClipStart(original, 400) };
    expect(trimmed.start + trimmed.length).toBe(original.start + original.length);
    expect(trimmed.trimStart).toBe(900);
    expect(trimClipStart(original, -9000)).toEqual({ start: 1500, trimStart: 0, length: 3500 });
  });

  // Mejora, bloque 2: el máximo pasó de 20 a MAX_AUDIO_CLIPS (200).
  it('añadir, cambiar y quitar pistas; hasta el máximo', () => {
    let d = doc([page('a', 1000)]);
    const first = newClip({ id: 'x', name: 'x', src: 'asset:a', start: 0, sourceDuration: 3000 });
    expect(first.length).toBe(3000);
    d = addClip(d, first) as NoxaraDocument;
    expect(d.audio).toHaveLength(1);
    expect(patchClip(d, 'x', { volume: 1 })).toBe(d);
    expect(patchClip(d, 'x', { volume: 0.2 }).audio?.[0]?.volume).toBe(0.2);
    expect(removeClip(d, 'x').audio).toEqual([]);
    let full = d;
    for (let i = 0; i < MAX_AUDIO_CLIPS - 1; i += 1) full = addClip(full, { ...first, id: `c${i}` }) as NoxaraDocument;
    expect(full.audio).toHaveLength(MAX_AUDIO_CLIPS);
    expect(addClip(full, { ...first, id: 'otra' })).toBeNull();
  });
});

describe('medidas del vídeo y del GIF', () => {
  it('1080p y 720p son el lado corto, con lados pares; el tamaño real respeta los límites de H.264', () => {
    expect(videoSize({ width: 1920, height: 1080 }, '720')).toMatchObject({ width: 1280, height: 720 });
    expect(videoSize({ width: 1080, height: 1920 }, '1080')).toMatchObject({ width: 1080, height: 1920 });
    const odd = videoSize({ width: 1001, height: 777 }, 'real');
    expect(odd.width % 2).toBe(0);
    expect(odd.height % 2).toBe(0);
    const poster = videoSize({ width: 7016, height: 9933 }, 'real');
    expect(poster.capped).toBe(true);
    expect(poster.width * poster.height).toBeLessThanOrEqual(8_912_896 + 4 * 9933);
    expect(Math.max(poster.width, poster.height)).toBeLessThanOrEqual(4096);
  });

  it('el nivel de H.264 sube con el tamaño y los fps', () => {
    expect(avcCodec(1280, 720, 30)).toBe('avc1.64001f');
    expect(avcCodec(1920, 1080, 30)).toBe('avc1.640028');
    expect(avcCodec(1920, 1080, 60)).toBe('avc1.64002a');
    expect(avcCodec(3840, 2160, 30)).toBe('avc1.640033');
    expect(keyframeInterval(30)).toBe(60);
    expect(videoBitrate(1920, 1080, 30, 'high')).toBeGreaterThan(videoBitrate(1920, 1080, 30, 'low'));
  });

  it('las esperas del GIF suman el tiempo real aunque el formato cuente en centésimas', () => {
    const delays = gifDelays(15, 15);
    expect(delays.reduce((sum, value) => sum + value, 0)).toBe(1000);
    expect(new Set(delays)).toEqual(new Set([60, 70]));
    expect(gifDelays(10, 10).every((value) => value === 100)).toBe(true);
    expect(gifSize({ width: 1920, height: 1080 }, 480)).toMatchObject({ width: 480, height: 270 });
    expect(gifSize({ width: 300, height: 200 }, 480)).toMatchObject({ width: 300, height: 200 });
    expect(estimateGifBytes(100, 100, 10)).toBe(35000);
  });
});
