// Espectrograma log-mel de entrada de Whisper (mejora, bloque 7). Puro. Es la misma receta que
// publica el modelo: audio a 16 kHz en tramos de 30 s, ventana de Hann de 400 muestras cada 160,
// banco de filtros mel de tipo Slaney (80 bandas, 0–8 kHz), logaritmo en base 10, piso a 8
// unidades del máximo y escala (x + 4) / 4. La FFT es propia (base mixta 2 y 5: 400 = 2⁴ · 5²).

export const WHISPER_RATE = 16000;
export const N_FFT = 400;
export const HOP = 160;
export const CHUNK_SECONDS = 30;
export const CHUNK_SAMPLES = WHISPER_RATE * CHUNK_SECONDS;
export const FRAMES = CHUNK_SAMPLES / HOP;
const BINS = N_FFT / 2 + 1;

function hzToMel(hz: number): number {
  const fSp = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27;
  return hz >= minLogHz ? minLogMel + Math.log(hz / minLogHz) / logStep : hz / fSp;
}

function melToHz(mel: number): number {
  const fSp = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27;
  return mel >= minLogMel ? minLogHz * Math.exp(logStep * (mel - minLogMel)) : fSp * mel;
}

const filterCache = new Map<number, Float32Array>();

/** Banco de filtros mel (bandas × 201), normalizado por área como el de Whisper. */
export function melFilterbank(bands: number): Float32Array {
  const known = filterCache.get(bands);
  if (known) return known;
  const weights = new Float32Array(bands * BINS);
  const fftFreqs = Array.from({ length: BINS }, (_, i) => (i * WHISPER_RATE) / 2 / (BINS - 1));
  const minMel = hzToMel(0);
  const maxMel = hzToMel(WHISPER_RATE / 2);
  const melF = Array.from({ length: bands + 2 }, (_, i) => melToHz(minMel + ((maxMel - minMel) * i) / (bands + 1)));
  for (let m = 0; m < bands; m += 1) {
    const lowerEdge = melF[m] as number;
    const center = melF[m + 1] as number;
    const upperEdge = melF[m + 2] as number;
    const norm = 2 / (upperEdge - lowerEdge);
    for (let k = 0; k < BINS; k += 1) {
      const f = fftFreqs[k] as number;
      const lower = (f - lowerEdge) / (center - lowerEdge);
      const upper = (upperEdge - f) / (upperEdge - center);
      weights[m * BINS + k] = Math.max(0, Math.min(lower, upper)) * norm;
    }
  }
  filterCache.set(bands, weights);
  return weights;
}

const COS = Float64Array.from({ length: N_FFT }, (_, i) => Math.cos((-2 * Math.PI * i) / N_FFT));
const SIN = Float64Array.from({ length: N_FFT }, (_, i) => Math.sin((-2 * Math.PI * i) / N_FFT));

/** FFT compleja de base mixta (recursiva). `re` e `im` de largo n; devuelve copias. */
export function fft(re: Float64Array, im: Float64Array): [Float64Array, Float64Array] {
  const n = re.length;
  if (n === 1) return [Float64Array.from(re), Float64Array.from(im)];
  let p = 2;
  while (n % p !== 0) p += 1;
  const m = n / p;
  const subs: [Float64Array, Float64Array][] = [];
  for (let r = 0; r < p; r += 1) {
    const subRe = new Float64Array(m);
    const subIm = new Float64Array(m);
    for (let j = 0; j < m; j += 1) {
      subRe[j] = re[j * p + r] as number;
      subIm[j] = im[j * p + r] as number;
    }
    subs.push(fft(subRe, subIm));
  }
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  for (let k = 0; k < n; k += 1) {
    let sumRe = 0;
    let sumIm = 0;
    for (let r = 0; r < p; r += 1) {
      const [subRe, subIm] = subs[r] as [Float64Array, Float64Array];
      let c: number;
      let s: number;
      if (N_FFT % n === 0) {
        // Ángulos de la tabla de 400 (todas las etapas de la FFT de Whisper dividen 400).
        const index = ((r * k) % n) * (N_FFT / n);
        c = COS[index] as number;
        s = SIN[index] as number;
      } else {
        const angle = (-2 * Math.PI * r * k) / n;
        c = Math.cos(angle);
        s = Math.sin(angle);
      }
      const a = subRe[k % m] as number;
      const b = subIm[k % m] as number;
      sumRe += a * c - b * s;
      sumIm += a * s + b * c;
    }
    outRe[k] = sumRe;
    outIm[k] = sumIm;
  }
  return [outRe, outIm];
}

const hann = Float64Array.from({ length: N_FFT }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT));

/**
 * Entrada del codificador para un tramo (hasta 30 s a 16 kHz): `bands` × 3000 valores, fila por
 * banda. Lo que falta hasta 30 s se rellena con silencio.
 */
export function logMelSpectrogram(samples: Float32Array, bands = 80): Float32Array {
  const audio = new Float32Array(CHUNK_SAMPLES);
  audio.set(samples.subarray(0, CHUNK_SAMPLES));
  const pad = N_FFT / 2;
  // Relleno en espejo a los dos lados (como `center=True`).
  const at = (index: number) => {
    let i = index - pad;
    if (i < 0) i = -i;
    if (i >= CHUNK_SAMPLES) i = 2 * (CHUNK_SAMPLES - 1) - i;
    return audio[i] as number;
  };
  const filters = melFilterbank(bands);
  const out = new Float32Array(bands * FRAMES);
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const power = new Float64Array(BINS);
  let max = -Infinity;
  for (let frame = 0; frame < FRAMES; frame += 1) {
    const start = frame * HOP;
    for (let n = 0; n < N_FFT; n += 1) {
      re[n] = at(start + n) * (hann[n] as number);
      im[n] = 0;
    }
    const [outRe, outIm] = fft(re, im);
    for (let k = 0; k < BINS; k += 1) power[k] = (outRe[k] as number) ** 2 + (outIm[k] as number) ** 2;
    for (let m = 0; m < bands; m += 1) {
      let sum = 0;
      const row = m * BINS;
      for (let k = 0; k < BINS; k += 1) {
        const w = filters[row + k] as number;
        if (w !== 0) sum += w * (power[k] as number);
      }
      const value = Math.log10(Math.max(sum, 1e-10));
      out[m * FRAMES + frame] = value;
      if (value > max) max = value;
    }
  }
  const floor = max - 8;
  for (let i = 0; i < out.length; i += 1) out[i] = (Math.max(out[i] as number, floor) + 4) / 4;
  return out;
}

/** RMS de un tramo (para saltar los tramos en silencio: ahí el modelo inventa frases). */
export function rms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += (samples[i] as number) ** 2;
  return samples.length > 0 ? Math.sqrt(sum / samples.length) : 0;
}
