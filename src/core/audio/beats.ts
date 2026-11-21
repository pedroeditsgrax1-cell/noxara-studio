// Golpes del sonido (mejora, bloque 7). Puro. De la música propia se conocen (cada tiempo); de un
// audio importado se detectan los inicios por energía: subidas bruscas del volumen en graves y en
// agudos, por encima de un umbral que se adapta a lo que suena alrededor.
import type { AudioClip } from '../document/model';
import { speedOf } from '../video/clip-media';

/** Separación mínima entre dos golpes detectados (ms). */
export const MIN_BEAT_GAP_MS = 120;

/** Fuerza de los inicios de sonido por ventanas de ~11 ms (y cuántas ventanas hay por segundo). */
export function onsetStrength(channels: readonly Float32Array[], sampleRate: number): { flux: Float32Array; rate: number } {
  const length = channels[0]?.length ?? 0;
  const hop = Math.max(64, Math.round(sampleRate / 90));
  const frames = Math.floor(length / hop);
  const low = new Float32Array(frames);
  const high = new Float32Array(frames);
  // Grave con un pasa bajos de un polo (~150 Hz); agudo = lo que queda.
  const k = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate);
  let lp = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    let lowSum = 0;
    let highSum = 0;
    for (let i = frame * hop; i < (frame + 1) * hop; i += 1) {
      let x = 0;
      for (const channel of channels) x += channel[i] as number;
      x /= channels.length;
      lp += k * (x - lp);
      lowSum += lp * lp;
      highSum += (x - lp) * (x - lp);
    }
    low[frame] = Math.log10(1e-7 + lowSum / hop);
    high[frame] = Math.log10(1e-7 + highSum / hop);
  }
  const flux = new Float32Array(frames);
  for (let frame = 2; frame < frames; frame += 1) {
    // Subida respecto a dos ventanas antes: un golpe sube rápido; el ruido de fondo, no.
    const dLow = Math.max(0, (low[frame] as number) - Math.max(low[frame - 1] as number, low[frame - 2] as number) * 0.5 - (low[frame - 2] as number) * 0.5);
    const dHigh = Math.max(0, (high[frame] as number) - (high[frame - 2] as number));
    // Una ventana casi en silencio (menos de unos −40 dBFS) no cuenta.
    const loud = Math.max(low[frame] as number, high[frame] as number) > -4 ? 1 : 0;
    flux[frame] = (dLow * 2 + dHigh) * loud;
  }
  return { flux, rate: sampleRate / hop };
}

/** Picos de la fuerza por encima de la media local × `sensitivity`, separados al menos 120 ms (ms). */
export function pickOnsets(flux: Float32Array, rate: number, sensitivity = 1.5): number[] {
  const frames = flux.length;
  const window = Math.round(0.5 * rate);
  const gap = Math.round((MIN_BEAT_GAP_MS / 1000) * rate);
  const out: number[] = [];
  let last = -gap;
  for (let frame = 1; frame < frames - 1; frame += 1) {
    const value = flux[frame] as number;
    if (value <= 0.1 || value < (flux[frame - 1] as number) || value < (flux[frame + 1] as number)) continue;
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, frame - window); j < Math.min(frames, frame + window); j += 1) {
      sum += flux[j] as number;
      count += 1;
    }
    if (value < (sum / Math.max(1, count)) * sensitivity + 0.05) continue;
    if (frame - last < gap) continue;
    last = frame;
    out.push(Math.round((frame / rate) * 1000));
  }
  return out;
}

/**
 * Pulso regular de una música: tempo por autocorrelación de la fuerza de los inicios (70–180
 * golpes por minuto, con preferencia suave por los tempos habituales) y fase donde más suman.
 * `null` si no hay un pulso claro (voz, ruido).
 */
export function beatGrid(flux: Float32Array, rate: number): { bpm: number; beats: number[] } | null {
  const frames = flux.length;
  if (frames < rate * 3) return null;
  let energy = 0;
  for (let i = 0; i < frames; i += 1) energy += (flux[i] as number) ** 2;
  if (energy <= 0) return null;
  let bestLag = 0;
  let bestScore = 0;
  let bestRaw = 0;
  for (let bpm = 70; bpm <= 180; bpm += 0.5) {
    const lag = (rate * 60) / bpm;
    let sum = 0;
    for (let i = 0; i + lag + 1 < frames; i += 1) {
      const j = i + lag;
      const base = Math.floor(j);
      const f = j - base;
      sum += (flux[i] as number) * ((flux[base] as number) * (1 - f) + (flux[base + 1] as number) * f);
    }
    const raw = sum / energy;
    const weight = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2));
    if (raw * weight > bestScore) {
      bestScore = raw * weight;
      bestLag = lag;
      bestRaw = raw;
    }
  }
  if (bestLag === 0 || bestRaw < 0.25) return null;
  // Fase: el desfase donde los golpes de la rejilla suman más fuerza.
  let bestPhase = 0;
  let phaseScore = -1;
  for (let phase = 0; phase < bestLag; phase += 0.5) {
    let sum = 0;
    for (let at = phase; at < frames; at += bestLag) {
      const index = Math.round(at);
      sum += Math.max(flux[index] ?? 0, (flux[index - 1] ?? 0) * 0.5, (flux[index + 1] ?? 0) * 0.5);
    }
    if (sum > phaseScore) {
      phaseScore = sum;
      bestPhase = phase;
    }
  }
  const beats: number[] = [];
  // Si el primer golpe cae justo antes del inicio, el inicio también es golpe.
  for (let at = bestPhase - bestLag >= -2 ? Math.max(0, bestPhase - bestLag) : bestPhase; at < frames; at += bestLag) {
    // Cada golpe se ajusta al pico más cercano (±2 ventanas).
    let index = Math.round(at);
    for (let d = -2; d <= 2; d += 1) if ((flux[Math.round(at) + d] ?? -1) > (flux[index] ?? -1)) index = Math.round(at) + d;
    beats.push(Math.round((index / rate) * 1000));
  }
  return { bpm: Math.round(((rate * 60) / bestLag) * 10) / 10, beats };
}

/**
 * Golpes de un audio importado, en ms: el pulso regular si es música con ritmo claro; si no, los
 * inicios de sonido fuertes (sílabas marcadas, golpes sueltos).
 */
export function detectBeats(channels: readonly Float32Array[], sampleRate: number, sensitivity = 1.5): number[] {
  if ((channels[0]?.length ?? 0) === 0) return [];
  const { flux, rate } = onsetStrength(channels, sampleRate);
  const grid = beatGrid(flux, rate);
  return grid ? grid.beats : pickOnsets(flux, rate, sensitivity);
}

/**
 * Golpes de un clip de audio en ms del diseño: los de su tramo del archivo, con su velocidad y su
 * sentido.
 */
export function clipBeatTimes(clip: Pick<AudioClip, 'beats' | 'start' | 'trimStart' | 'length' | 'speed' | 'reverse'>): number[] {
  if (!clip.beats || clip.beats.length === 0) return [];
  const rate = speedOf(clip);
  const from = clip.trimStart;
  const to = clip.trimStart + clip.length * rate;
  const out: number[] = [];
  for (const beat of clip.beats) {
    if (beat < from || beat > to) continue;
    out.push(Math.round(clip.start + (clip.reverse ? to - beat : beat - from) / rate));
  }
  return clip.reverse ? out.reverse() : out;
}

/** Golpes de todos los clips de audio del diseño que caen en una página (ms de la página). */
export function pageBeatTimes(audio: readonly AudioClip[], pageOffset: number, pageLength: number): number[] {
  const out: number[] = [];
  for (const clip of audio) {
    if (clip.muted) continue;
    for (const time of clipBeatTimes(clip)) {
      const local = time - pageOffset;
      if (local >= 0 && local <= pageLength) out.push(local);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
