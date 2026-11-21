// Momentos recomendados (mejora, bloque 7). Puro. Con lo que se midió del video en el equipo
// (cambios de escena, energía del sonido, tramos con voz y frases de los subtítulos) se parte el
// video en tomas, se puntúa cada una explicando por qué y se eligen las mejores hasta llenar un
// video corto de 15, 30 o 60 s. Es una sugerencia: la persona decide.

export const MOMENT_TARGETS = [15, 30, 60] as const;
export type MomentTarget = (typeof MOMENT_TARGETS)[number];

/** Lo medido del video. Tiempos en ms del archivo. */
export interface MomentFeatures {
  duration: number;
  /** Paso de las series de abajo (ms). */
  step: number;
  /** Diferencia de color entre un fotograma y el anterior (0–1), una por paso. */
  sceneDiff: number[];
  /** Energía del sonido (RMS, 0–1), una por paso. */
  energy: number[];
  /** Parte del paso con voz (0–1), una por paso. */
  voice: number[];
  /** Frases de los subtítulos (si hay). */
  phrases: { start: number; end: number; text: string }[];
}

export type MomentReason = 'scene' | 'peak' | 'loud' | 'voice' | 'phrase' | 'action' | 'opening';

export interface Moment {
  start: number;
  end: number;
  /** 0–100. */
  score: number;
  reasons: MomentReason[];
  /** Frase de los subtítulos que contiene (la más larga), para enseñarla. */
  phrase: string | null;
}

export interface MomentPlan {
  target: number;
  moments: Moment[];
  /** Ms que suman. */
  total: number;
  /** Media ponderada de las puntuaciones (0–100). */
  score: number;
}

/** Umbral de diferencia de color a partir del que hay un cambio de escena. */
export const SCENE_THRESHOLD = 0.32;
const MIN_SHOT_MS = 1500;
const MAX_SHOT_MS = 8000;

/** Instantes (ms) con cambio de escena. */
export function sceneCuts(features: Pick<MomentFeatures, 'sceneDiff' | 'step'>): number[] {
  const cuts: number[] = [];
  const diff = features.sceneDiff;
  for (let i = 1; i < diff.length; i += 1) {
    const value = diff[i] as number;
    if (value < SCENE_THRESHOLD) continue;
    if (value < (diff[i - 1] ?? 0) || value < (diff[i + 1] ?? 0)) continue;
    cuts.push(i * features.step);
  }
  return cuts;
}

/** Tomas: de corte a corte, partidas si pasan de 8 s y juntadas si duran menos de 1.5 s. */
export function shots(features: MomentFeatures): { start: number; end: number }[] {
  const bounds = [0, ...sceneCuts(features), features.duration];
  const out: { start: number; end: number }[] = [];
  for (let i = 1; i < bounds.length; i += 1) {
    let start = bounds[i - 1] as number;
    const end = bounds[i] as number;
    if (end - start < 1) continue;
    const pieces = Math.max(1, Math.ceil((end - start) / MAX_SHOT_MS));
    const length = (end - start) / pieces;
    for (let p = 0; p < pieces; p += 1) {
      out.push({ start: Math.round(start), end: Math.round(start + length) });
      start += length;
    }
  }
  // Las muy cortas se juntan con la siguiente (o la anterior si es la última).
  const merged: { start: number; end: number }[] = [];
  for (const shot of out) {
    const last = merged[merged.length - 1];
    if (last && last.end - last.start < MIN_SHOT_MS) last.end = shot.end;
    else merged.push({ ...shot });
  }
  const tail = merged[merged.length - 1];
  if (merged.length > 1 && tail && tail.end - tail.start < MIN_SHOT_MS) {
    const before = merged[merged.length - 2] as { start: number; end: number };
    before.end = tail.end;
    merged.pop();
  }
  return merged;
}

function slice(series: readonly number[], step: number, start: number, end: number): number[] {
  const from = Math.max(0, Math.floor(start / step));
  const to = Math.min(series.length, Math.max(from + 1, Math.ceil(end / step)));
  return series.slice(from, to);
}

const mean = (values: readonly number[]) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

/** Puntúa una toma (0–100) y dice por qué. */
export function scoreShot(shot: { start: number; end: number }, features: MomentFeatures, context: { energyMean: number; energyPeak: number; cuts: readonly number[] }): Moment {
  const energy = slice(features.energy, features.step, shot.start, shot.end);
  const voice = slice(features.voice, features.step, shot.start, shot.end);
  const scene = slice(features.sceneDiff, features.step, shot.start, shot.end);
  const reasons: MomentReason[] = [];
  const peak = Math.max(0, ...energy);
  const loudness = context.energyPeak > 0 ? mean(energy) / context.energyPeak : 0;
  const peakShare = context.energyPeak > 0 ? peak / context.energyPeak : 0;
  const voiceShare = mean(voice);
  const motion = mean(scene);
  let score = 20;
  // Pico de sonido: lo más fuerte del video (aplausos, golpe, risa, el estribillo).
  if (peakShare > 0.85 && peak > context.energyMean * 1.6) {
    score += 26;
    reasons.push('peak');
  } else if (loudness > 0.45) {
    score += 14;
    reasons.push('loud');
  }
  // Voz en al menos una cuarta parte de la toma (una frase dentro de un plano largo cuenta).
  if (voiceShare > 0.25) {
    score += 24 * Math.min(1, voiceShare * 2);
    reasons.push('voice');
  }
  const phrase = features.phrases
    .filter((item) => item.start >= shot.start - 300 && item.end <= shot.end + 300)
    .sort((a, b) => b.text.length - a.text.length)[0];
  if (phrase) {
    score += 12;
    reasons.push('phrase');
  }
  if (context.cuts.some((cut) => Math.abs(cut - shot.start) < 200)) {
    score += 8;
    reasons.push('scene');
  }
  if (motion > 0.12) {
    score += Math.min(14, motion * 60);
    reasons.push('action');
  }
  if (shot.start < 1000) {
    score += 4;
    reasons.push('opening');
  }
  // Un tramo en silencio y quieto casi no suma.
  if (loudness < 0.05 && motion < 0.03) score -= 12;
  return { start: shot.start, end: shot.end, score: Math.round(Math.max(0, Math.min(100, score))), reasons, phrase: phrase?.text ?? null };
}

/** Lleva un borde a una frase cercana (para no cortar a mitad de una frase). */
function snapToPhrases(moment: Moment, phrases: MomentFeatures['phrases']): Moment {
  let { start, end } = moment;
  for (const phrase of phrases) {
    if (phrase.start < start && phrase.end > start && start - phrase.start < 1500) start = phrase.start;
    if (phrase.start < end && phrase.end > end && phrase.end - end < 1500) end = phrase.end;
  }
  return { ...moment, start, end };
}

/** Todas las tomas puntuadas, en orden de tiempo. */
export function scoreMoments(features: MomentFeatures): Moment[] {
  const energyPeak = Math.max(0, ...features.energy);
  const context = { energyMean: mean(features.energy), energyPeak, cuts: sceneCuts(features) };
  return shots(features).map((shot) => snapToPhrases(scoreShot(shot, features, context), features.phrases));
}

/**
 * Mejores tomas para un video de `target` segundos: de más a menos puntuación, sin pisarse, hasta
 * llenar el tiempo (la última se recorta si hace falta), en el orden del video.
 */
export function planMoments(features: MomentFeatures, target: number): MomentPlan {
  const goal = Math.min(target * 1000, features.duration);
  const ranked = [...scoreMoments(features)].sort((a, b) => b.score - a.score || a.start - b.start);
  const chosen: Moment[] = [];
  let total = 0;
  for (const moment of ranked) {
    if (total >= goal - 250) break;
    if (chosen.some((item) => moment.start < item.end && moment.end > item.start)) continue;
    const room = goal - total;
    const length = moment.end - moment.start;
    const piece = length > room ? { ...moment, end: moment.start + Math.round(room) } : moment;
    if (piece.end - piece.start < 500) continue;
    chosen.push(piece);
    total += piece.end - piece.start;
  }
  chosen.sort((a, b) => a.start - b.start);
  const score = total > 0 ? Math.round(chosen.reduce((sum, item) => sum + item.score * (item.end - item.start), 0) / total) : 0;
  return { target, moments: chosen, total, score };
}

// ---- Medidas (puras; el navegador da los píxeles y las muestras) ----

/** Histograma de color de un fotograma pequeño: 4 × 4 × 4 cubos, normalizado. */
export function colorHistogram(rgba: Uint8ClampedArray): Float32Array {
  const bins = new Float32Array(64);
  let count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const index = ((rgba[i] as number) >> 6) * 16 + ((rgba[i + 1] as number) >> 6) * 4 + ((rgba[i + 2] as number) >> 6);
    bins[index] = (bins[index] as number) + 1;
    count += 1;
  }
  if (count > 0) for (let i = 0; i < 64; i += 1) bins[i] = (bins[i] as number) / count;
  return bins;
}

/** Diferencia entre dos histogramas (mitad de la suma de diferencias: 0 igual, 1 nada en común). */
export function histogramDistance(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs((a[i] as number) - (b[i] as number));
  return sum / 2;
}

/**
 * Energía y voz por pasos de un sonido mono. La voz se estima por la parte de la energía que cae
 * entre 200 y 3400 Hz y porque sube y baja como las sílabas; es una aproximación (no reconoce
 * palabras).
 */
export function audioFeatures(samples: Float32Array, sampleRate: number, step: number): { energy: number[]; voice: number[] } {
  const hop = Math.max(1, Math.round((step / 1000) * sampleRate));
  const steps = Math.ceil(samples.length / hop);
  const energy: number[] = [];
  const band: number[] = [];
  // Banda de voz con dos filtros de un polo (pasa altos 200 Hz y pasa bajos 3400 Hz).
  const kHigh = Math.exp((-2 * Math.PI * 200) / sampleRate);
  const kLow = 1 - Math.exp((-2 * Math.PI * 3400) / sampleRate);
  let hpPrevIn = 0;
  let hpPrevOut = 0;
  let lp = 0;
  for (let s = 0; s < steps; s += 1) {
    let total = 0;
    let voiced = 0;
    const end = Math.min(samples.length, (s + 1) * hop);
    for (let i = s * hop; i < end; i += 1) {
      const x = samples[i] as number;
      const hp = kHigh * (hpPrevOut + x - hpPrevIn);
      hpPrevIn = x;
      hpPrevOut = hp;
      lp += kLow * (hp - lp);
      total += x * x;
      voiced += lp * lp;
    }
    const count = Math.max(1, end - s * hop);
    energy.push(Math.sqrt(total / count));
    band.push(total > 0 ? voiced / total : 0);
  }
  // Voz: energía suficiente, sobre todo en la banda de voz y con altibajos de sílabas.
  const voice = energy.map((value, index) => {
    if (value < 0.01 || (band[index] as number) < 0.55) return 0;
    const near = energy.slice(Math.max(0, index - 3), index + 4);
    const swing = Math.max(...near) - Math.min(...near);
    return swing > value * 0.25 ? 1 : 0.5;
  });
  return { energy, voice };
}
