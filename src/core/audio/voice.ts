// Voz grabada (versión 1.2.2): se pasa a un canal, se quitan los silencios del principio y del
// final y se sube el volumen hasta un pico cómodo. Puro.

/** Nivel por debajo del cual se considera silencio (−40 dB aprox.). */
export const SILENCE = 0.01;
/** Margen que se deja antes y después de la voz. */
export const PAD_SECONDS = 0.15;
/** Pico al que se lleva el volumen (−1 dB aprox.). */
export const TARGET_PEAK = 0.89;
/** No se sube más de esto (una grabación muy baja sería puro ruido). */
export const MAX_GAIN = 8;

export function toMono(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first.slice();
  const mono = new Float32Array(first.length);
  for (const channel of channels) for (let index = 0; index < mono.length; index++) mono[index] = (mono[index] as number) + (channel[index] ?? 0) / channels.length;
  return mono;
}

/** Recorta los silencios de los extremos, dejando un pequeño margen. */
export function trimSilence(samples: Float32Array, sampleRate: number): Float32Array {
  let start = 0;
  while (start < samples.length && Math.abs(samples[start] as number) < SILENCE) start++;
  if (start >= samples.length) return new Float32Array(0);
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end] as number) < SILENCE) end--;
  const pad = Math.round(PAD_SECONDS * sampleRate);
  return samples.slice(Math.max(0, start - pad), Math.min(samples.length, end + 1 + pad));
}

/** Sube (o baja) el volumen para que el pico quede en TARGET_PEAK. */
export function normalize(samples: Float32Array): Float32Array {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  if (peak === 0) return samples.slice();
  const gain = Math.min(MAX_GAIN, TARGET_PEAK / peak);
  return samples.map((value) => value * gain);
}

export function prepareVoice(channels: readonly Float32Array[], sampleRate: number): Float32Array {
  return normalize(trimSilence(toMono(channels), sampleRate));
}
