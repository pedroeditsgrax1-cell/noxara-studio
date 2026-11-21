// Mejora, bloque 6: velocidad con el tono conservado (estirar el tiempo) y «Conservar el tono»
// por clip en el documento (esquema 13).
import { describe, expect, it } from 'vitest';
import { documentAudioItems, mixAudio, pageVideoItems, type PlayItem } from './media';
import { stretchChannels } from './stretch';
import { DOCUMENT_SCHEMA_VERSION, type AudioClip, type NoxaraDocument, type VideoObject } from '../document/model';
import { parseDocument, upgradeStoredDocument } from '../document/validate';
import { separateAudio, setAudioKeepPitch, withKeepPitch } from '../video/audio-tracks';
import { makeDocument } from '../../test/helpers';

const RATE = 48000;

function tone(hz: number, seconds: number, sampleRate = RATE, amplitude = 0.5): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * sampleRate) }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / sampleRate));
}

/** Frecuencia por cruces por cero (subidas) en la parte central, sin los bordes. */
function frequency(data: Float32Array, sampleRate = RATE): number {
  const from = Math.floor(data.length * 0.1);
  const to = Math.floor(data.length * 0.9);
  let first = -1;
  let last = -1;
  let count = 0;
  for (let i = from + 1; i < to; i += 1) {
    if ((data[i - 1] as number) < 0 && (data[i] as number) >= 0) {
      if (first < 0) first = i;
      last = i;
      count += 1;
    }
  }
  return count < 2 ? 0 : ((count - 1) * sampleRate) / (last - first);
}

/** Frecuencia del pico del espectro (transformada discreta en una ventana de 8192 muestras). */
function peakFrequency(data: Float32Array, sampleRate = RATE): number {
  const size = 8192;
  const start = Math.floor((data.length - size) / 2);
  let best = 0;
  let bestPower = -1;
  // Barrido de 100 a 2000 Hz cada 2 Hz (suficiente para ±3 %).
  for (let hz = 100; hz <= 2000; hz += 2) {
    let re = 0;
    let im = 0;
    for (let n = 0; n < size; n += 1) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / size);
      const value = (data[start + n] as number) * w;
      const angle = (2 * Math.PI * hz * n) / sampleRate;
      re += value * Math.cos(angle);
      im -= value * Math.sin(angle);
    }
    const power = re * re + im * im;
    if (power > bestPower) {
      bestPower = power;
      best = hz;
    }
  }
  return best;
}

/** Mayor salto entre dos muestras seguidas (un chasquido da un salto mucho mayor que el del tono). */
function maxJump(data: Float32Array): number {
  let jump = 0;
  for (let i = 1; i < data.length; i += 1) jump = Math.max(jump, Math.abs((data[i] as number) - (data[i - 1] as number)));
  return jump;
}

function item(patch: Partial<PlayItem>): PlayItem {
  return { src: 's', start: 0, trimStart: 0, length: 1000, volume: 1, fadeIn: 0, fadeOut: 0, clipOffset: 0, clipLength: 1000, ...patch };
}

describe('estirar el tiempo sin cambiar el tono', () => {
  const source = tone(440, 4);

  it.each([2, 0.5, 1.5, 0.75, 4, 0.25])('a %sx un tono de 440 Hz sigue en 440 Hz (±3 %) y dura lo que toca', (rate) => {
    const seconds = Math.min(4, 4 / rate) / 2;
    const input = source.subarray(0, Math.round(seconds * rate * RATE));
    const [out] = stretchChannels([input], RATE, rate);
    expect(out?.length).toBe(Math.round(input.length / rate));
    expect(Math.abs(frequency(out as Float32Array) - 440) / 440).toBeLessThan(0.03);
    expect(Math.abs(peakFrequency(out as Float32Array) - 440) / 440).toBeLessThan(0.03);
  });

  it('sin chasquidos: el salto entre muestras no pasa del de un tono limpio y el volumen se mantiene', () => {
    const clean = maxJump(source);
    for (const rate of [2, 0.5]) {
      const [out] = stretchChannels([source.subarray(0, RATE * 2)], RATE, rate);
      const data = out as Float32Array;
      expect(maxJump(data)).toBeLessThan(clean * 1.6);
      const middle = data.subarray(Math.floor(data.length * 0.1), Math.floor(data.length * 0.9));
      const rms = Math.sqrt(middle.reduce((sum, value) => sum + value * value, 0) / middle.length);
      expect(rms).toBeGreaterThan(0.5 / Math.SQRT2 * 0.85);
      expect(rms).toBeLessThan(0.5 / Math.SQRT2 * 1.1);
    }
  });

  it('una voz sintética (varios armónicos con tono que cambia) sale sin saltos grandes', () => {
    const voice = Float32Array.from({ length: RATE * 2 }, (_, i) => {
      const t = i / RATE;
      // Fundamental de 80 a 160 Hz (fase integrada de 120 + 40·sen(2π·1.5·t)).
      const phase = 2 * Math.PI * (120 * t - (40 / (2 * Math.PI * 1.5)) * Math.cos(2 * Math.PI * 1.5 * t));
      return 0.3 * Math.sin(phase) + 0.15 * Math.sin(2 * phase) + 0.08 * Math.sin(3 * phase);
    });
    const clean = maxJump(voice);
    for (const rate of [2, 0.5]) {
      const [out] = stretchChannels([voice], RATE, rate);
      expect(maxJump(out as Float32Array)).toBeLessThan(clean * 2);
    }
  });

  it('estéreo: los dos canales se recortan igual (no se desfasan)', () => {
    const left = source.subarray(0, RATE * 2);
    const [a, b] = stretchChannels([left, Float32Array.from(left)], RATE, 2);
    expect(Array.from(a as Float32Array)).toEqual(Array.from(b as Float32Array));
  });

  it('en la mezcla: a 2x y a 0.5x 440 Hz conservando el tono; sin conservarlo, 880 y 220 Hz como antes', () => {
    const sources = new Map([['s', { sampleRate: RATE, channels: [source] }]]);
    const cases: [number, boolean, number][] = [
      [2, false, 440],
      [0.5, false, 440],
      [2, true, 880],
      [0.5, true, 220],
    ];
    for (const [rate, shift, hz] of cases) {
      const length = 1500;
      const [left, right] = mixAudio([item({ rate, length, clipLength: length, ...(shift ? { shiftPitch: true } : {}) })], sources, 0, length, RATE, 2);
      expect(left).toHaveLength((length * RATE) / 1000);
      expect(Math.abs(frequency(left as Float32Array) - hz) / hz).toBeLessThan(0.03);
      expect(Math.abs(frequency(right as Float32Array) - hz) / hz).toBeLessThan(0.03);
    }
  });

  it('al revés con el tono conservado: suena el tramo de atrás hacia adelante', () => {
    // Un barrido que sube: al revés debe bajar.
    const sweep = Float32Array.from({ length: RATE * 2 }, (_, i) => {
      const t = i / RATE;
      return 0.5 * Math.sin(2 * Math.PI * (300 * t + 100 * t * t));
    });
    const sources = new Map([['s', { sampleRate: RATE, channels: [sweep] }]]);
    const [out] = mixAudio([item({ rate: 2, length: 1000, clipLength: 1000, reverse: true })], sources, 0, 1000, RATE, 1);
    const data = out as Float32Array;
    const early = frequency(data.subarray(0, RATE * 0.3));
    const late = frequency(data.subarray(RATE * 0.7));
    expect(early).toBeGreaterThan(late);
  });

  it('un trozo muy corto no rompe nada', () => {
    const [out] = stretchChannels([source.subarray(0, 100)], RATE, 2);
    expect(out).toHaveLength(50);
    expect(stretchChannels([new Float32Array(0)], RATE, 2)[0]).toHaveLength(0);
  });
});

function videoClip(patch: Partial<VideoObject> = {}): VideoObject {
  return {
    id: 'v',
    name: 'Video',
    type: 'video',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    src: 'asset:video1',
    fit: 'cover',
    trimStart: 0,
    trimEnd: 4000,
    sourceDuration: 4000,
    muted: false,
    volume: 1,
    loop: false,
    ...patch,
  };
}

const audioClip = (patch: Partial<AudioClip> = {}): AudioClip => ({
  id: 'a',
  name: 'Música',
  src: 'asset:audio1',
  start: 0,
  trimStart: 0,
  length: 2000,
  sourceDuration: 4000,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  speed: 2,
  ...patch,
});

const round = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;

function docWith(video: VideoObject, audio: AudioClip[]): NoxaraDocument {
  const doc = makeDocument('Tono');
  doc.pages[0]!.objects.push(video);
  return { ...doc, audio };
}

describe('esquema 13: «Conservar el tono» por clip', () => {
  it('sin el campo se conserva el tono; con keepPitch: false el trozo cambia de tono', () => {
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(13);
    const kept = pageVideoItems({ objects: [videoClip({ speed: 2 })], duration: 2000 });
    expect(kept[0]?.shiftPitch).toBeUndefined();
    const shifted = pageVideoItems({ objects: [videoClip({ speed: 2, keepPitch: false })], duration: 2000 });
    expect(shifted[0]?.shiftPitch).toBe(true);
    // A velocidad 1 la opción no cambia nada.
    expect(pageVideoItems({ objects: [videoClip({ keepPitch: false })], duration: 4000 })[0]?.shiftPitch).toBeUndefined();
    const items = documentAudioItems({ pages: [], audio: [audioClip({ keepPitch: false }), audioClip({ id: 'b' })] });
    expect(items.map((entry) => entry.shiftPitch)).toEqual([true, undefined]);
  });

  it('ida y vuelta por el validador; solo se guarda el valor desactivado', () => {
    const doc = docWith(videoClip({ speed: 2, keepPitch: false }), [audioClip({ keepPitch: false }), audioClip({ id: 'b', keepPitch: true })]);
    const parsed = parseDocument(round(doc));
    expect((parsed.pages[0]?.objects.at(-1) as VideoObject).keepPitch).toBe(false);
    expect(parsed.audio?.[0]?.keepPitch).toBe(false);
    expect(parsed.audio?.[1] && 'keepPitch' in parsed.audio[1]).toBe(false);
    expect(parseDocument(round(parsed))).toEqual(parsed);
  });

  it('rechaza valores raros y el campo en archivos de antes del esquema 13', () => {
    expect(() => parseDocument(round(docWith(videoClip({ keepPitch: 'no' as unknown as boolean }), [])))).toThrow();
    expect(() => parseDocument({ ...(round(docWith(videoClip({ keepPitch: false }), [])) as object), schemaVersion: 12 })).toThrow();
    expect(() => parseDocument({ ...(round(docWith(videoClip(), [audioClip({ keepPitch: false })])) as object), schemaVersion: 12 })).toThrow();
  });

  it('12 → 13: sube de versión, los clips quedan igual y pasan a conservar el tono', () => {
    const old = { ...(round(docWith(videoClip({ speed: 2 }), [audioClip()])) as object), schemaVersion: 12 };
    const parsed = parseDocument(old);
    expect(parsed.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(parsed.pages[0]?.objects.at(-1)).toEqual(videoClip({ speed: 2 }));
    expect(parsed.audio?.[0]).toEqual(audioClip());
    expect(upgradeStoredDocument(old as NoxaraDocument).schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
  });

  it('cambiar la opción: activada quita el campo; separar el audio la conserva', () => {
    expect(withKeepPitch(videoClip({ keepPitch: false }), true)).toEqual(videoClip());
    expect(withKeepPitch(videoClip(), false).keepPitch).toBe(false);
    const doc = docWith(videoClip({ speed: 2, keepPitch: false }), [audioClip()]);
    const off = setAudioKeepPitch(doc, 'a', false);
    expect(off.audio?.find((clip) => clip.id === 'a')?.keepPitch).toBe(false);
    expect(setAudioKeepPitch(off, 'a', true).audio?.find((clip) => clip.id === 'a')).not.toHaveProperty('keepPitch');
    // Sin cambio, el mismo documento (no se crea un paso de deshacer vacío).
    expect(setAudioKeepPitch(doc, 'a', true)).toBe(doc);
    const video = doc.pages[0]!.objects.at(-1) as VideoObject;
    const separated = separateAudio(doc, video, { start: 0, end: 2000 }, 0, { clip: 'nuevo', track: 'pista' });
    expect(separated?.doc.audio?.find((clip) => clip.id === 'nuevo')?.keepPitch).toBe(false);
  });
});
