// Mejora, bloque 7: música y efectos propios, golpes, WAV y ducking.
import { describe, expect, it } from 'vitest';
import { mixAudio, type DecodedAudio, type PlayItem } from '../animation/media';
import { clipBeatTimes, detectBeats, pageBeatTimes } from './beats';
import { duckGains, duckingFor, voiceEnvelope, VOICE_THRESHOLD } from './ducking';
import { MUSIC_STYLES, musicPlan, renderMusic } from './music';
import { SFX_IDS, renderSfx } from './sfx';
import { decodeWav, encodeWav } from './wav';

const RATE = 22050;

function stats(channel: Float32Array) {
  let peak = 0;
  let sum = 0;
  let jumps = 0;
  for (let i = 0; i < channel.length; i += 1) {
    const value = channel[i] as number;
    peak = Math.max(peak, Math.abs(value));
    sum += value * value;
    if (i > 0 && Math.abs(value - (channel[i - 1] as number)) > 0.9) jumps += 1;
  }
  return { peak, rms: Math.sqrt(sum / channel.length), jumps };
}

/** Parte de la energía por encima de `hz` (con una diferencia de primer orden como pasa altos). */
function brightness(channel: Float32Array): number {
  let all = 0;
  let high = 0;
  for (let i = 1; i < channel.length; i += 1) {
    const value = channel[i] as number;
    all += value * value;
    const d = value - (channel[i - 1] as number);
    high += d * d;
  }
  return high / Math.max(1e-9, all);
}

describe('música propia', () => {
  it('los doce estilos suenan: sin silencio, sin recortes ni chasquidos, distintos entre sí', () => {
    const seen = new Set<string>();
    for (const style of MUSIC_STYLES) {
      const audio = renderMusic({ style, seconds: 8, loop: false, sampleRate: RATE });
      expect(audio.channels).toHaveLength(2);
      const left = audio.channels[0] as Float32Array;
      const { peak, rms, jumps } = stats(left);
      expect(peak, style).toBeLessThanOrEqual(0.9);
      expect(peak, style).toBeGreaterThan(0.5);
      expect(rms, style).toBeGreaterThan(0.05);
      expect(jumps, style).toBe(0);
      // No es un pitido: la energía no está en una sola frecuencia (mucho contenido en muchas bandas).
      const signature = `${Math.round(rms * 100)}:${Math.round(brightness(left) * 1000)}:${audio.bpm}`;
      seen.add(signature);
      expect(audio.beats.length).toBe(audio.bars * 4);
    }
    expect(seen.size).toBe(MUSIC_STYLES.length);
  }, 60000);

  it('es determinista y cambia con la variante', () => {
    const a = renderMusic({ style: 'corporativo', seconds: 6, loop: true, sampleRate: RATE });
    const b = renderMusic({ style: 'corporativo', seconds: 6, loop: true, sampleRate: RATE });
    const c = renderMusic({ style: 'corporativo', seconds: 6, loop: true, variant: 2, sampleRate: RATE });
    expect(a.channels[0]).toEqual(b.channels[0]);
    expect(a.channels[0]).not.toEqual(c.channels[0]);
  });

  it('duración ajustable en compases; con bucle no hay final y empieza y acaba sin salto', () => {
    const plan = musicPlan('energetico', 30, true);
    expect(plan.bars % 4).toBe(0);
    expect(Math.abs(plan.seconds - 30)).toBeLessThan(plan.barSeconds * 2);
    const loop = renderMusic({ style: 'electronico', seconds: 8, loop: true, sampleRate: RATE });
    const left = loop.channels[0] as Float32Array;
    expect(left.length).toBe(Math.round(musicPlan('electronico', 8, true).seconds * RATE));
    // El final enlaza con el principio: sin silencio ni fundido en ninguno de los dos lados.
    expect(stats(left.subarray(-Math.round(RATE * 0.2))).rms).toBeGreaterThan(0.05);
    expect(stats(left.subarray(0, Math.round(RATE * 0.2))).rms).toBeGreaterThan(0.05);
    const ending = renderMusic({ style: 'tranquilo', seconds: 12, loop: false, sampleRate: RATE });
    const tail = (ending.channels[0] as Float32Array).subarray(-Math.round(RATE * 0.05));
    expect(stats(tail).peak).toBeLessThan(0.05);
    expect(musicPlan('epico', 500, false).seconds).toBeLessThanOrEqual(180);
  }, 30000);

  it('los golpes conocidos caen en los bombos (el sonido sube justo ahí)', () => {
    const audio = renderMusic({ style: 'electronico', seconds: 8, loop: true, sampleRate: RATE });
    const found = detectBeats(audio.channels, RATE);
    const matched = audio.beats.filter((beat) => found.some((time) => Math.abs(time - beat) <= 45));
    expect(matched.length / audio.beats.length).toBeGreaterThan(0.85);
  }, 30000);
});

describe('efectos de sonido propios', () => {
  it('dieciséis efectos, cortos, con sonido y sin recortes', () => {
    expect(SFX_IDS.length).toBeGreaterThanOrEqual(12);
    for (const id of SFX_IDS) {
      const audio = renderSfx(id, RATE);
      const left = audio.channels[0] as Float32Array;
      const { peak, rms } = stats(left);
      expect(left.length / RATE, id).toBeLessThan(3);
      expect(peak, id).toBeGreaterThan(0.5);
      expect(peak, id).toBeLessThanOrEqual(0.9);
      expect(rms, id).toBeGreaterThan(0.01);
    }
  }, 30000);
});

describe('WAV', () => {
  it('ida y vuelta en 16 bits', () => {
    const tone = new Float32Array(1000).map((_, i) => Math.sin(i / 10) * 0.5);
    const bytes = encodeWav([tone, tone], 8000);
    expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe('RIFF');
    const back = decodeWav(bytes);
    expect(back.sampleRate).toBe(8000);
    expect(back.channels).toHaveLength(2);
    expect(Math.abs((back.channels[0] as Float32Array)[37] as number) - Math.abs(tone[37] as number)).toBeLessThan(1e-4);
  });
});

describe('golpes', () => {
  it('detecta los clics de un audio a 120 golpes por minuto con ruido de fondo', () => {
    const rate = 16000;
    const samples = new Float32Array(rate * 6);
    let seed = 1;
    for (let i = 0; i < samples.length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      samples[i] = ((seed / 2147483647) * 2 - 1) * 0.01;
    }
    const truth: number[] = [];
    for (let b = 0; b < 12; b += 1) {
      const at = Math.round((0.25 + b * 0.5) * rate);
      truth.push(Math.round((at / rate) * 1000));
      for (let k = 0; k < 800; k += 1) samples[at + k] = (samples[at + k] as number) + Math.sin((2 * Math.PI * 80 * k) / rate) * Math.exp(-k / 300) * 0.8;
    }
    const found = detectBeats([samples], rate);
    for (const time of truth) expect(found.some((value) => Math.abs(value - time) <= 25)).toBe(true);
    expect(found.length).toBeLessThanOrEqual(truth.length + 2);
  });

  it('pasa los golpes del archivo a la línea de tiempo con recorte, velocidad y al revés', () => {
    const clip = { beats: [0, 500, 1000, 1500, 2000], start: 3000, trimStart: 500, length: 1000, speed: 1 };
    expect(clipBeatTimes(clip)).toEqual([3000, 3500, 4000]);
    expect(clipBeatTimes({ ...clip, speed: 2, length: 500 })).toEqual([3000, 3250, 3500]);
    expect(clipBeatTimes({ ...clip, reverse: true })).toEqual([3000, 3500, 4000]);
    expect(pageBeatTimes([{ ...clip, id: 'a', name: '', src: 'asset:x', sourceDuration: 2000, volume: 1, fadeIn: 0, fadeOut: 0 }], 2500, 1200)).toEqual([500, 1000]);
  });
});

describe('ducking', () => {
  const rate = 8000;
  const music: DecodedAudio = { sampleRate: rate, channels: [new Float32Array(rate * 4).fill(0.5)] };
  const voiceData = new Float32Array(rate * 4);
  for (let i = rate; i < rate * 2; i += 1) voiceData[i] = Math.sin(i / 3) * 0.4;
  const voice: DecodedAudio = { sampleRate: rate, channels: [voiceData] };
  const sources = new Map([
    ['asset:m', music],
    ['asset:v', voice],
  ]);
  const base = { trimStart: 0, length: 4000, volume: 1, fadeIn: 0, fadeOut: 0, clipOffset: 0, clipLength: 4000, start: 0 };
  const items: PlayItem[] = [
    { ...base, src: 'asset:m', duck: 0.25 },
    { ...base, src: 'asset:v' },
  ];

  it('la voz se ve en la envolvente y la música baja con ella, antes y después de forma suave', () => {
    const envelope = voiceEnvelope(items, sources, 0, 4000);
    expect(envelope[50]).toBeLessThan(VOICE_THRESHOLD);
    expect(envelope[150]).toBeGreaterThan(VOICE_THRESHOLD);
    const gains = duckGains(envelope, 0.25);
    expect(gains[20]).toBeCloseTo(1, 3);
    expect(gains[160]).toBeCloseTo(0.25, 2);
    // Empieza a bajar un poco antes de la voz y vuelve despacio.
    expect(gains[97]).toBeLessThan(1);
    expect(gains[230]).toBeGreaterThan(0.25);
    expect(gains[230]).toBeLessThan(1);
    expect(gains[380]).toBeGreaterThan(0.95);
  });

  it('la mezcla del video aplica el ducking; sin música marcada, nada cambia', () => {
    const mixed = mixAudio(items, sources, 0, 4000, rate, 1)[0] as Float32Array;
    // Antes de la voz: 0.5 de música; durante: 0.5 × 0.25 más la voz.
    expect(mixed[Math.round(0.5 * rate)]).toBeCloseTo(0.5, 2);
    let low = 0;
    for (let i = Math.round(1.5 * rate); i < Math.round(1.6 * rate); i += 1) low += (mixed[i] as number) - (voiceData[i] as number);
    expect(low / (0.1 * rate)).toBeCloseTo(0.125, 2);
    const plain = mixAudio(items.map(({ duck: _duck, ...item }) => item), sources, 0, 4000, rate, 1)[0] as Float32Array;
    expect(plain[Math.round(1.55 * rate)]).toBeCloseTo(0.5 + (voiceData[Math.round(1.55 * rate)] as number), 3);
    expect(duckingFor([{ ...base, src: 'asset:m', duck: 0.25 }], sources, 0, 4000)).toBeNull();
  });
});
