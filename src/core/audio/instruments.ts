// Instrumentos sintetizados (mejora, bloque 7): baterías, bajos, acordes, punteos y campanas hechos
// con osciladores, ruido y filtros. Cada función suma una nota a una `Mix`. Puro y determinista.
import { Biquad, Mix, adsr, fastSin, midiHz, sawSample, soft, squareSample } from './synth';

export interface Voice {
  /** Volumen (0–1 aprox.). */
  gain: number;
  pan?: number;
  /** Envío a la reverberación (0–1). */
  send?: number;
  /** Baja con el bombo (bombeo). */
  pump?: boolean;
}

const TAU = Math.PI * 2;

/** Ruido repetible para una nota (cada nota con su semilla). */
function noiseSource(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return (x / 4294967296) * 2 - 1;
  };
}

// ---------- Percusión ----------

export function kick(mix: Mix, time: number, voice: Voice, tone = 1): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round(0.5 * sr);
  const noise = noiseSource(start + 11);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const frequency = (42 + 120 * Math.exp(-t * 32)) * tone;
    phase += frequency / sr;
    const body = fastSin(phase) * Math.exp(-t * 6.5);
    const click = noise() * Math.exp(-t * 900) * 0.35;
    mix.add(start + i, soft((body + click) * voice.gain, 1.6), voice.pan ?? 0, voice.send ?? 0);
  }
}

export function snare(mix: Mix, time: number, voice: Voice, decay = 18): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round(0.35 * sr);
  const noise = noiseSource(start + 7);
  const high = new Biquad('highpass', sr, 1400, 0.7);
  const body = new Biquad('bandpass', sr, 3500, 0.6);
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const n = body.step(high.step(noise())) * Math.exp(-t * decay) * 1.6;
    const tone = Math.sin(TAU * 185 * t) * Math.exp(-t * 35) * 0.55;
    mix.add(start + i, (n + tone) * voice.gain, voice.pan ?? 0, voice.send ?? 0);
  }
}

export function clap(mix: Mix, time: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round(0.3 * sr);
  const noise = noiseSource(start + 3);
  const band = new Biquad('bandpass', sr, 1300, 1.1);
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const bursts = t < 0.03 ? Math.exp(-((t * 1000) % 10) * 0.45) : Math.exp(-(t - 0.03) * 18);
    mix.add(start + i, band.step(noise()) * bursts * voice.gain * 2.2, voice.pan ?? 0, voice.send ?? 0);
  }
}

export function hat(mix: Mix, time: number, voice: Voice, open = false): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round((open ? 0.4 : 0.07) * sr);
  const noise = noiseSource(start + 5);
  const high = new Biquad('highpass', sr, 7500, 0.8);
  const decay = open ? 9 : 70;
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    mix.add(start + i, high.step(noise()) * Math.exp(-t * decay) * voice.gain, voice.pan ?? 0, voice.send ?? 0);
  }
}

/** Shaker: ruido agudo con un ataque suave. */
export function shaker(mix: Mix, time: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round(0.09 * sr);
  const noise = noiseSource(start + 9);
  const band = new Biquad('bandpass', sr, 6000, 1.2);
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const env = Math.min(1, t / 0.015) * Math.exp(-t * 40);
    mix.add(start + i, band.step(noise()) * env * voice.gain * 1.6, voice.pan ?? 0, voice.send ?? 0);
  }
}

/** Tambor grave (épico): golpe con el tono que cae y un poco de piel. */
export function tom(mix: Mix, time: number, voice: Voice, pitch = 70): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const length = Math.round(1.2 * sr);
  const noise = noiseSource(start + 13);
  const low = new Biquad('lowpass', sr, 900, 0.7);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const frequency = pitch * (0.75 + 0.6 * Math.exp(-t * 14));
    phase += frequency / sr;
    const body = fastSin(phase) * Math.exp(-t * 3.4);
    const skin = low.step(noise()) * Math.exp(-t * 22) * 0.6;
    mix.add(start + i, soft((body + skin) * voice.gain, 1.3), voice.pan ?? 0, voice.send ?? 0);
  }
}

/** Crujido de disco (lo-fi): chasquidos sueltos y un siseo bajo, a lo largo de `seconds`. */
export function vinyl(mix: Mix, from: number, seconds: number, voice: Voice, seed: number): void {
  const sr = mix.sampleRate;
  const start = mix.at(from);
  const length = Math.round(seconds * sr);
  const noise = noiseSource(seed);
  const hiss = new Biquad('bandpass', sr, 3000, 0.4);
  for (let i = 0; i < length; i += 1) {
    const n = noise();
    let value = hiss.step(n) * 0.05;
    if (n > 0.9993) value += (noise() > 0 ? 1 : -1) * 0.6;
    mix.add(start + i, value * voice.gain, voice.pan ?? 0, 0);
  }
}

// ---------- Bajos ----------

export function bass(mix: Mix, time: number, length: number, note: number, voice: Voice, bright = 1): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round((length + 0.05) * sr);
  const frequency = midiHz(note);
  const increment = frequency / sr;
  const filter = new Biquad('lowpass', sr, 400, 1.1);
  let phase = 0;
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    phase = (phase + increment) % 1;
    if (i % 32 === 0) filter.set((220 + 1300 * bright * Math.exp(-t * 9)) * 1, 1.1);
    const raw = sawSample(phase, increment) * 0.6 + fastSin(phase) * 0.6;
    const env = adsr(t, length, 0.004, 0.12, 0.7, 0.04);
    mix.add(start + i, filter.step(raw) * env * voice.gain, voice.pan ?? 0, voice.send ?? 0, voice.pump);
  }
}

/** Bajo 808: seno largo con caída de tono al principio y algo de saturación. */
export function sub808(mix: Mix, time: number, length: number, note: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round((length + 0.08) * sr);
  const frequency = midiHz(note);
  let phase = 0;
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    phase += (frequency * (1 + 0.5 * Math.exp(-t * 40))) / sr;
    const env = adsr(t, length, 0.003, 0.4, 0.55, 0.08);
    mix.add(start + i, soft(fastSin(phase) * 1.4, 1.8) * env * voice.gain, voice.pan ?? 0, 0, voice.pump);
  }
}

/** Bajo redondo (seno con un poco de segundo armónico), para lo-fi y lo tranquilo. */
export function softBass(mix: Mix, time: number, length: number, note: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round((length + 0.08) * sr);
  const frequency = midiHz(note);
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    const env = adsr(t, length, 0.01, 0.3, 0.6, 0.08);
    const cycles = (frequency * i) / sr;
    const value = fastSin(cycles) + 0.25 * fastSin(2 * cycles);
    mix.add(start + i, value * env * voice.gain, voice.pan ?? 0, voice.send ?? 0, voice.pump);
  }
}

// ---------- Acordes y colchones ----------

/** Colchón: dos sierras desafinadas por nota y un filtro que respira despacio. */
export function pad(mix: Mix, time: number, length: number, notes: readonly number[], voice: Voice, cutoff = 1400, attack = 0.5): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const release = 0.9;
  const total = Math.round((length + release) * sr);
  notes.forEach((note, index) => {
    const frequency = midiHz(note);
    const detune = [0.9965, 1.0035];
    const phases = [index * 0.13, index * 0.37];
    const filters = [new Biquad('lowpass', sr, cutoff, 0.6), new Biquad('lowpass', sr, cutoff, 0.6)];
    for (let i = 0; i < total; i += 1) {
      const t = i / sr;
      const env = adsr(t, length, attack, 0.3, 0.85, release);
      if (env <= 0 && t > length) break;
      if (i % 64 === 0) {
        const breathe = cutoff * (0.85 + 0.15 * Math.sin(TAU * 0.2 * (time + t)));
        filters[0]?.set(breathe, 0.6);
        filters[1]?.set(breathe, 0.6);
      }
      const incA = (frequency * (detune[0] as number)) / sr;
      const incB = (frequency * (detune[1] as number)) / sr;
      phases[0] = ((phases[0] as number) + incA) % 1;
      phases[1] = ((phases[1] as number) + incB) % 1;
      const a = (filters[0] as Biquad).step(sawSample(phases[0] as number, incA)) * env * voice.gain * 0.35;
      const b = (filters[1] as Biquad).step(sawSample(phases[1] as number, incB)) * env * voice.gain * 0.35;
      // Una voz a cada lado (panorama ±0.5).
      mix.addStereo(start + i, a * 1.307 + b * 0.541, a * 0.541 + b * 1.307, voice.send ?? 0.4, voice.pump);
    }
  });
}

/** Cuerdas (épico): tres sierras con vibrato lento y ataque largo. */
export function strings(mix: Mix, time: number, length: number, notes: readonly number[], voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const release = 1.2;
  const total = Math.round((length + release) * sr);
  notes.forEach((note, index) => {
    const frequency = midiHz(note);
    const filter = new Biquad('lowpass', sr, 2200, 0.5);
    const phases = [0.1 * index, 0.4, 0.7];
    const spread = [0.994, 1, 1.006];
    for (let i = 0; i < total; i += 1) {
      const t = i / sr;
      const env = adsr(t, length, 0.7, 0.4, 0.9, release);
      const vibrato = 1 + 0.004 * fastSin(5.2 * t + index / TAU);
      let sum = 0;
      for (let v = 0; v < 3; v += 1) {
        const increment = (frequency * (spread[v] as number) * vibrato) / sr;
        phases[v] = ((phases[v] as number) + increment) % 1;
        sum += sawSample(phases[v] as number, increment);
      }
      mix.add(start + i, filter.step(sum) * env * voice.gain * 0.22, ((index % 3) - 1) * 0.5, voice.send ?? 0.6);
    }
  });
}

/** Piano eléctrico por modulación de frecuencia (cálido, con trémolo opcional). */
export function epiano(mix: Mix, time: number, length: number, note: number, voice: Voice, tremolo = 0): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const release = 0.5;
  const total = Math.round(Math.min(length + release, 4) * sr);
  const frequency = midiHz(note);
  const increment = frequency / sr;
  const indexDecay = Math.exp(-3.5 / sr);
  const bellDecay = Math.exp(-25 / sr);
  const bodyDecay = Math.exp(-0.4 / sr);
  let phase = 0;
  let bellPhase = 0;
  let index = 1.6;
  let bellLevel = 0.05;
  let body = 1;
  const pan = voice.pan ?? 0;
  const send = voice.send ?? 0.25;
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    const modulator = fastSin(phase) * (index + 0.2);
    const value = fastSin(phase + modulator / (2 * Math.PI)) + fastSin(bellPhase) * bellLevel;
    const env = adsr(t, length, 0.003, 1.6, 0.35, release) * body;
    const trem = tremolo > 0 ? 1 - tremolo * (0.5 + 0.5 * fastSin(4.5 * t)) : 1;
    mix.add(start + i, value * env * trem * voice.gain, pan, send);
    phase += increment;
    bellPhase += increment * 14;
    index *= indexDecay;
    bellLevel *= bellDecay;
    body *= bodyDecay;
  }
}

/** Piano sencillo: armónicos que se apagan antes cuanto más agudos, y un golpe de martillo. */
export function piano(mix: Mix, time: number, note: number, voice: Voice, sustain = 2.5): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round(sustain * sr);
  const frequency = midiHz(note);
  const noise = noiseSource(start + note);
  // Cada armónico es un oscilador recursivo (y[n] = 2·cos(w)·y[n−1] − y[n−2]) con su caída.
  const count = Math.max(1, Math.min(6, Math.floor((sr * 0.45) / frequency)));
  const coef = new Float64Array(count);
  const y1 = new Float64Array(count);
  const y2 = new Float64Array(count);
  const level = new Float64Array(count);
  const decay = new Float64Array(count);
  for (let k = 0; k < count; k += 1) {
    const w = (2 * Math.PI * frequency * (k + 1) * (1 + 0.0004 * k * k)) / sr;
    coef[k] = 2 * Math.cos(w);
    y1[k] = 0;
    y2[k] = -Math.sin(w);
    level[k] = 1 / Math.pow(k + 1, 1.4);
    decay[k] = Math.exp(-(0.9 + k * 0.6 + (note - 60) * 0.03) / sr);
  }
  const pan = voice.pan ?? 0;
  const send = voice.send ?? 0.3;
  const attackEnd = sr * 0.002;
  const fadeStart = total - sr * 0.1;
  for (let i = 0; i < total; i += 1) {
    let value = 0;
    for (let k = 0; k < count; k += 1) {
      const y = (coef[k] as number) * (y1[k] as number) - (y2[k] as number);
      y2[k] = y1[k] as number;
      y1[k] = y;
      value += y * (level[k] as number);
      level[k] = (level[k] as number) * (decay[k] as number);
    }
    const hammer = i < sr * 0.03 ? noise() * Math.exp(-(i / sr) * 200) * 0.15 : 0;
    const attack = i < attackEnd ? i / attackEnd : 1;
    const tail = i > fadeStart ? (total - i) / (sr * 0.1) : 1;
    mix.add(start + i, (value * 0.5 + hammer) * attack * tail * voice.gain, pan, send);
  }
}

/** Cuerda pulsada (Karplus-Strong): guitarra, arpa o ukelele según el brillo. */
export function pluck(mix: Mix, time: number, note: number, voice: Voice, brightness = 0.5, sustain = 1.6): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const frequency = midiHz(note);
  const period = Math.max(2, Math.round(sr / frequency));
  const buffer = new Float32Array(period);
  const noise = noiseSource(start * 3 + note);
  // El golpe inicial se suaviza más cuanto menos brillante.
  let last = 0;
  for (let i = 0; i < period; i += 1) {
    last = last * (1 - brightness) + noise() * brightness;
    buffer[i] = last;
  }
  const total = Math.round(sustain * sr);
  const loss = 0.4985 + 0.0013 * Math.min(1, frequency / 1000);
  let index = 0;
  for (let i = 0; i < total; i += 1) {
    const current = buffer[index] as number;
    const next = buffer[(index + 1) % period] as number;
    buffer[index] = (current + next) * loss;
    index = (index + 1) % period;
    const tail = i > total - sr * 0.05 ? (total - i) / (sr * 0.05) : 1;
    mix.add(start + i, current * tail * voice.gain * 1.4, voice.pan ?? 0, voice.send ?? 0.2, voice.pump);
  }
}

/** Campana o glockenspiel: parciales inarmónicos con caída larga. */
export function bell(mix: Mix, time: number, note: number, voice: Voice, sustain = 2): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round(sustain * sr);
  const frequency = midiHz(note);
  const ratios = [1, 2.756, 5.404, 8.933];
  const levels = [1, 0.45, 0.22, 0.1];
  const partials = ratios
    .map((ratio, k) => ({ w: (2 * Math.PI * frequency * ratio) / sr, level: levels[k] as number, decay: Math.exp(-(1.8 + k * 1.6) / sr) }))
    .filter((partial) => partial.w < Math.PI * 0.9);
  const count = partials.length;
  const coef = Float64Array.from(partials, (partial) => 2 * Math.cos(partial.w));
  const y1 = new Float64Array(count);
  const y2 = Float64Array.from(partials, (partial) => -Math.sin(partial.w));
  const level = Float64Array.from(partials, (partial) => partial.level);
  const decay = Float64Array.from(partials, (partial) => partial.decay);
  const pan = voice.pan ?? 0;
  const send = voice.send ?? 0.45;
  for (let i = 0; i < total; i += 1) {
    let value = 0;
    for (let k = 0; k < count; k += 1) {
      const y = (coef[k] as number) * (y1[k] as number) - (y2[k] as number);
      y2[k] = y1[k] as number;
      y1[k] = y;
      value += y * (level[k] as number);
      level[k] = (level[k] as number) * (decay[k] as number);
    }
    const attack = i < sr * 0.002 ? i / (sr * 0.002) : 1;
    const tail = i > total - sr * 0.03 ? (total - i) / (sr * 0.03) : 1;
    mix.add(start + i, value * attack * tail * voice.gain * 0.5, pan, send);
  }
}

/** Sintetizador de punteo o melodía: sierra o cuadrada con filtro que se cierra. */
export function lead(mix: Mix, time: number, length: number, note: number, voice: Voice, shape: 'saw' | 'square' = 'saw', cutoff = 2600, vibrato = 0): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const release = 0.12;
  const total = Math.round((length + release) * sr);
  const frequency = midiHz(note);
  const filter = new Biquad('lowpass', sr, cutoff, 0.9);
  let phase = 0;
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    const vib = vibrato > 0 && t > 0.15 ? 1 + vibrato * 0.006 * fastSin(5.5 * t) : 1;
    const increment = (frequency * vib) / sr;
    phase = (phase + increment) % 1;
    if (i % 32 === 0) filter.set(cutoff * (0.45 + 0.55 * Math.exp(-t * 6)), 0.9);
    const raw = shape === 'saw' ? sawSample(phase, increment) : squareSample(phase, increment);
    const env = adsr(t, length, 0.005, 0.2, 0.6, release);
    mix.add(start + i, filter.step(raw) * env * voice.gain * 0.5, voice.pan ?? 0, voice.send ?? 0.3, voice.pump);
  }
}

/** Zumbido grave y oscuro (suspenso): seno y sierra filtrados con un vaivén lento. */
export function drone(mix: Mix, time: number, length: number, note: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round((length + 1) * sr);
  const frequency = midiHz(note);
  const filter = new Biquad('lowpass', sr, 500, 0.9);
  let phase = 0;
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    const increment = frequency / sr;
    phase = (phase + increment) % 1;
    if (i % 128 === 0) filter.set(300 + 250 * (0.5 + 0.5 * Math.sin(TAU * 0.11 * (time + t))), 0.9);
    const env = adsr(t, length, 1.2, 0.5, 0.9, 1);
    const value = filter.step(sawSample(phase, increment) * 0.6 + fastSin(phase));
    mix.add(start + i, value * env * voice.gain, voice.pan ?? 0, voice.send ?? 0.5);
  }
}

/** Subida de ruido (antes de un cambio): filtro que se abre y volumen que crece. */
export function riser(mix: Mix, time: number, length: number, voice: Voice): void {
  const sr = mix.sampleRate;
  const start = mix.at(time);
  const total = Math.round(length * sr);
  const noise = noiseSource(start + 21);
  const band = new Biquad('bandpass', sr, 400, 2);
  for (let i = 0; i < total; i += 1) {
    const u = i / total;
    if (i % 64 === 0) band.set(400 + 7000 * u * u, 2);
    mix.add(start + i, band.step(noise()) * u * u * voice.gain, voice.pan ?? 0, voice.send ?? 0.4);
  }
}
