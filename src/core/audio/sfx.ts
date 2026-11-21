// Efectos de sonido propios (mejora, bloque 7): dieciséis sonidos cortos hechos con osciladores,
// ruido y filtros. Puro y determinista. Sin grabaciones de terceros.
import { bell, clap, kick, pluck, riser, snare, tom } from './instruments';
import { normalize } from './music';
import { Biquad, Mix, reverb, rng, sawSample } from './synth';
import type { RenderedAudio } from './music';

export const SFX_IDS = [
  'golpe',
  'barrido',
  'clic',
  'subida',
  'bajada',
  'notificacion',
  'pop',
  'campana',
  'exito',
  'error',
  'redoble',
  'camara',
  'burbuja',
  'latido',
  'teclas',
  'brillo',
] as const;
export type SfxId = (typeof SFX_IDS)[number];

const TAU = Math.PI * 2;

/** Duración de cada efecto en segundos. */
export const SFX_SECONDS: Record<SfxId, number> = {
  golpe: 2.2,
  barrido: 1.1,
  clic: 0.25,
  subida: 2.6,
  bajada: 1.6,
  notificacion: 1.4,
  pop: 0.4,
  campana: 2.5,
  exito: 1.8,
  error: 0.9,
  redoble: 2.2,
  camara: 0.6,
  burbuja: 0.8,
  latido: 1.6,
  teclas: 1.6,
  brillo: 2,
};

function noise(seed: number): () => number {
  const random = rng(seed);
  return () => random() * 2 - 1;
}

/** Barrido de ruido con un filtro que se mueve de `from` a `to` Hz. */
function sweep(mix: Mix, start: number, seconds: number, from: number, to: number, gain: number, seed: number, q = 1.5): void {
  const sr = mix.sampleRate;
  const total = Math.round(seconds * sr);
  const source = noise(seed);
  const band = new Biquad('bandpass', sr, from, q);
  const first = mix.at(start);
  for (let i = 0; i < total; i += 1) {
    const u = i / total;
    if (i % 32 === 0) band.set(from * Math.pow(to / from, u), q);
    const env = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2;
    mix.add(first + i, band.step(source()) * env * gain, (u - 0.5) * 1.4, 0.3);
  }
}

/** Tono con el pitch que va de `from` a `to` Hz (seno o sierra suave). */
function glide(mix: Mix, start: number, seconds: number, from: number, to: number, gain: number, saw = false, decay = 3): void {
  const sr = mix.sampleRate;
  const total = Math.round(seconds * sr);
  const first = mix.at(start);
  let phase = 0;
  const low = new Biquad('lowpass', sr, 3000, 0.7);
  for (let i = 0; i < total; i += 1) {
    const u = i / total;
    const f = from * Math.pow(to / from, u);
    phase = (phase + f / sr) % 1;
    const raw = saw ? low.step(sawSample(phase, f / sr)) : Math.sin(TAU * phase);
    const env = Math.min(1, i / (sr * 0.005)) * Math.exp(-u * decay) * (1 - u * 0.2);
    mix.add(first + i, raw * env * gain, 0, 0.25);
  }
}

function blip(mix: Mix, start: number, frequency: number, seconds: number, gain: number): void {
  const sr = mix.sampleRate;
  const first = mix.at(start);
  const total = Math.round(seconds * sr);
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    mix.add(first + i, Math.sin(TAU * frequency * t) * Math.exp(-t * (6 / seconds)) * Math.min(1, t / 0.003) * gain, 0, 0.3);
  }
}

export function renderSfx(id: SfxId, sampleRate = 44100): RenderedAudio {
  const seconds = SFX_SECONDS[id];
  const mix = new Mix(sampleRate, seconds + 0.2);
  const seed = SFX_IDS.indexOf(id) * 97 + 5;
  switch (id) {
    case 'golpe':
      kick(mix, 0, { gain: 1 }, 0.8);
      tom(mix, 0, { gain: 0.7, send: 0.6 }, 45);
      sweep(mix, 0, 1.2, 2500, 200, 0.6, seed, 0.8);
      break;
    case 'barrido':
      sweep(mix, 0, 1, 300, 6000, 1.2, seed, 1.2);
      break;
    case 'clic': {
      const sr = sampleRate;
      const source = noise(seed);
      const high = new Biquad('highpass', sr, 2500, 0.8);
      for (let i = 0; i < Math.round(0.02 * sr); i += 1) mix.add(i, high.step(source()) * Math.exp(-(i / sr) * 400) * 1.2, 0, 0.1);
      blip(mix, 0, 2200, 0.05, 0.4);
      break;
    }
    case 'subida':
      riser(mix, 0, 2.4, { gain: 0.9 });
      glide(mix, 0, 2.4, 180, 900, 0.25, true, 0.2);
      break;
    case 'bajada':
      sweep(mix, 0, 1.4, 6000, 250, 1, seed, 1.4);
      glide(mix, 0, 1.4, 700, 90, 0.3, true, 1.5);
      break;
    case 'notificacion':
      bell(mix, 0, 79, { gain: 0.9, send: 0.3 }, 1.2);
      bell(mix, 0.14, 84, { gain: 0.9, send: 0.3 }, 1.2);
      break;
    case 'pop':
      glide(mix, 0, 0.12, 900, 260, 0.9, false, 6);
      break;
    case 'campana':
      bell(mix, 0, 76, { gain: 1, send: 0.5 }, 2.4);
      bell(mix, 0, 88, { gain: 0.4, send: 0.5 }, 2.4);
      break;
    case 'exito':
      [72, 76, 79, 84].forEach((note, n) => pluck(mix, n * 0.09, note, { gain: 0.7, send: 0.35 }, 0.6, 1.4));
      bell(mix, 0.36, 96, { gain: 0.35, send: 0.5 }, 1.3);
      break;
    case 'error':
      glide(mix, 0, 0.32, 220, 200, 0.5, true, 0.5);
      glide(mix, 0.36, 0.42, 165, 150, 0.5, true, 0.5);
      break;
    case 'redoble':
      for (let n = 0; n < 34; n += 1) {
        const time = n * 0.055;
        snare(mix, time, { gain: 0.15 + 0.5 * (n / 34), send: 0.2 }, 30);
      }
      kick(mix, 34 * 0.055, { gain: 0.8 });
      clap(mix, 34 * 0.055, { gain: 0.5, send: 0.4 });
      break;
    case 'camara': {
      const sr = sampleRate;
      const source = noise(seed);
      const band = new Biquad('bandpass', sr, 3000, 0.9);
      for (const at of [0, 0.11]) {
        const first = Math.round(at * sr);
        for (let i = 0; i < Math.round(0.06 * sr); i += 1) mix.add(first + i, band.step(source()) * Math.exp(-(i / sr) * 70) * 1.4, 0, 0.15);
      }
      break;
    }
    case 'burbuja':
      [0, 0.16, 0.3].forEach((at, n) => glide(mix, at, 0.18, 300 + n * 120, 900 + n * 200, 0.5, false, 2));
      break;
    case 'latido':
      for (const at of [0, 0.22, 0.8, 1.02]) kick(mix, at, { gain: at === 0 || at === 0.8 ? 0.9 : 0.6 }, 0.7);
      break;
    case 'teclas': {
      const random = rng(seed);
      for (let n = 0; n < 9; n += 1) {
        const at = n * 0.13 + random() * 0.05;
        blip(mix, at, 1800 + random() * 900, 0.03, 0.25);
        snare(mix, at, { gain: 0.12 }, 80);
      }
      bell(mix, 9 * 0.13 + 0.1, 96, { gain: 0.25 }, 0.4);
      break;
    }
    case 'brillo': {
      const random = rng(seed);
      for (let n = 0; n < 12; n += 1) bell(mix, n * 0.07, 84 + Math.floor(random() * 14), { gain: 0.3, pan: random() * 1.6 - 0.8, send: 0.6 }, 1.2);
      break;
    }
  }
  const [wetLeft, wetRight] = reverb(mix.sendLeft, mix.sendRight, sampleRate, 0.6);
  const total = Math.round(seconds * sampleRate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const fade = Math.round(0.08 * sampleRate);
  for (let i = 0; i < total; i += 1) {
    const k = i > total - fade ? (total - i) / fade : 1;
    left[i] = ((mix.left[i] as number) + (wetLeft[i] as number) * 1.5) * k;
    right[i] = ((mix.right[i] as number) + (wetRight[i] as number) * 1.5) * k;
  }
  normalize([left, right], 0.89);
  return { sampleRate, channels: [left, right], beats: [], bpm: 0, bars: 0 };
}
