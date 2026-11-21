// Ducking (mejora, bloque 7): la música marcada baja sola mientras suena la voz. Puro. La «voz» es
// todo lo que suena y no está marcado como música (clips de audio sin `duck` y el sonido de los
// videos). Se mira la energía cada 10 ms; la música baja un poco antes de que empiece a hablar
// (se conoce todo el sonido de antemano), se mantiene un momento y vuelve despacio.
import { gainAt, itemSourceTime, type DecodedAudio, type PlayItem } from '../animation/media';

export const DUCK_FRAME_MS = 10;
/** Energía (RMS) a partir de la que se considera que hay voz: unos −34 dBFS. */
export const VOICE_THRESHOLD = 0.02;
const LOOKAHEAD_MS = 80;
const HOLD_MS = 250;
const ATTACK_MS = 60;
const RELEASE_MS = 450;

/** Energía de lo que no es música, por ventanas de 10 ms entre `from` y `to` (ms de la línea de tiempo). */
export function voiceEnvelope(items: readonly PlayItem[], sources: ReadonlyMap<string, DecodedAudio>, from: number, to: number): Float32Array {
  const frames = Math.max(0, Math.ceil((to - from) / DUCK_FRAME_MS));
  const envelope = new Float32Array(frames);
  for (const item of items) {
    if (item.duck !== undefined) continue;
    const source = sources.get(item.src);
    if (!source || source.channels.length === 0) continue;
    const first = Math.max(0, Math.floor((item.start - from) / DUCK_FRAME_MS));
    const last = Math.min(frames, Math.ceil((item.start + item.length - from) / DUCK_FRAME_MS));
    const block = Math.max(1, Math.round((DUCK_FRAME_MS / 1000) * source.sampleRate));
    const rate = item.rate ?? 1;
    for (let frame = first; frame < last; frame += 1) {
      const tItem = from + frame * DUCK_FRAME_MS - item.start;
      const gain = gainAt(item, tItem);
      if (gain <= 0) continue;
      const begin = Math.floor((itemSourceTime(item, tItem) * source.sampleRate) / 1000) - (item.reverse ? Math.round(block * rate) : 0);
      let sum = 0;
      let count = 0;
      const span = Math.max(1, Math.round(block * rate));
      for (let i = Math.max(0, begin); i < begin + span; i += 4) {
        let x = 0;
        for (const channel of source.channels) x += channel[i] ?? 0;
        x /= source.channels.length;
        sum += x * x;
        count += 1;
      }
      const rms = count > 0 ? Math.sqrt(sum / count) * gain : 0;
      if (rms > (envelope[frame] as number)) envelope[frame] = rms;
    }
  }
  return envelope;
}

/** Multiplicador de la música en cada ventana: `level` con voz y 1 sin ella, con transiciones suaves. */
export function duckGains(envelope: Float32Array, level: number): Float32Array {
  const frames = envelope.length;
  const active = new Uint8Array(frames);
  const ahead = Math.round(LOOKAHEAD_MS / DUCK_FRAME_MS);
  const hold = Math.round(HOLD_MS / DUCK_FRAME_MS);
  for (let i = 0; i < frames; i += 1) {
    if ((envelope[i] as number) < VOICE_THRESHOLD) continue;
    for (let j = Math.max(0, i - ahead); j <= Math.min(frames - 1, i + hold); j += 1) active[j] = 1;
  }
  const down = 1 - Math.exp(-DUCK_FRAME_MS / ATTACK_MS);
  const up = 1 - Math.exp(-DUCK_FRAME_MS / RELEASE_MS);
  const gains = new Float32Array(frames);
  let current = 1;
  for (let i = 0; i < frames; i += 1) {
    const target = active[i] ? level : 1;
    current += (target - current) * (target < current ? down : up);
    gains[i] = current;
  }
  return gains;
}

export interface Ducking {
  gains: Float32Array;
  /** Ms de la línea de tiempo de la primera ventana. */
  from: number;
}

/** Ducking de unos trozos, o `null` si no hay música marcada o no hay voz. */
export function duckingFor(items: readonly PlayItem[], sources: ReadonlyMap<string, DecodedAudio>, from: number, to: number): Ducking | null {
  const music = items.find((item) => item.duck !== undefined);
  if (!music) return null;
  const envelope = voiceEnvelope(items, sources, from, to);
  if (!envelope.some((value) => value >= VOICE_THRESHOLD)) return null;
  return { gains: duckGains(envelope, music.duck as number), from };
}

/** Multiplicador en un instante (ms de la línea de tiempo). */
export function duckAt(ducking: Ducking | null, time: number): number {
  if (!ducking) return 1;
  const index = Math.floor((time - ducking.from) / DUCK_FRAME_MS);
  if (index < 0) return ducking.gains[0] ?? 1;
  return ducking.gains[Math.min(ducking.gains.length - 1, index)] ?? 1;
}
