// Estirar o encoger el tiempo de un sonido sin cambiar su tono (mejora, bloque 6). Código propio,
// puro y sin dependencias: se usa en la mezcla del video exportado y en la reproducción.
//
// Método: solapar y sumar con búsqueda de forma de onda (WSOLA). El resultado se arma con trozos
// cortos del original (40 ms) que se solapan a la mitad con una ventana de Hann. Cada trozo nuevo
// se toma cerca del punto que le toca según la velocidad, pero desplazado lo justo para que su
// forma de onda continúe la del trozo anterior; así no hay saltos de fase (chasquidos) y cada
// trozo suena a su frecuencia original.

/** Duración de cada trozo: 40 ms (lo habitual para voz y música). */
const FRAME_MS = 40;
/** Cuánto se puede desplazar cada trozo para encajar (±12 ms, más que el periodo de una voz grave). */
const SEEK_MS = 12;
/** Paso de la búsqueda gruesa (en muestras); después se afina muestra a muestra. */
const COARSE = 4;

/**
 * Devuelve `outFrames` muestras por canal que suenan como `channels` a `1 / rate` de su
 * duración, con el mismo tono. Los canales se recortan siempre en los mismos sitios (la búsqueda
 * se hace sobre su suma), así el estéreo no se desfasa.
 */
export function stretchChannels(
  channels: readonly Float32Array[],
  sampleRate: number,
  rate: number,
  outFrames = Math.round((channels[0]?.length ?? 0) / rate),
): Float32Array[] {
  const out = channels.map(() => new Float32Array(Math.max(0, outFrames)));
  const inFrames = channels[0]?.length ?? 0;
  if (inFrames === 0 || outFrames <= 0) return out;
  const hop = Math.max(16, Math.round((sampleRate * FRAME_MS) / 2000));
  const size = hop * 2;
  const seek = Math.max(COARSE, Math.round((sampleRate * SEEK_MS) / 1000));
  // Muy corto para trocear: se lee de forma directa (lo que dure menos de un trozo).
  if (inFrames < size + 2 * seek) {
    channels.forEach((data, channel) => {
      const target = out[channel] as Float32Array;
      for (let i = 0; i < outFrames; i += 1) target[i] = data[Math.min(inFrames - 1, Math.floor(i * rate))] as number;
    });
    return out;
  }
  const mono = mixDown(channels, inFrames);
  const window = new Float32Array(size);
  for (let n = 0; n < size; n += 1) window[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / size);
  const weight = new Float32Array(outFrames + size);
  const last = inFrames - size;
  let previous = 0;
  for (let frame = 0; frame * hop < outFrames; frame += 1) {
    const at = frame * hop;
    let from: number;
    if (frame === 0) {
      from = 0;
    } else {
      const nominal = Math.min(last, Math.round(at * rate));
      // Lo que vendría justo después del trozo anterior: el nuevo debe parecerse a eso.
      from = bestMatch(mono, Math.min(last, previous + hop), nominal, seek, hop, last);
    }
    for (let n = 0; n < size; n += 1) {
      const index = at + n;
      if (index >= outFrames) break;
      // El primer trozo entra entero (sin fundido de entrada al principio del sonido).
      const w = frame === 0 && n < hop ? 1 : (window[n] as number);
      weight[index] = (weight[index] as number) + w;
      for (let channel = 0; channel < channels.length; channel += 1) {
        const target = out[channel] as Float32Array;
        target[index] = (target[index] as number) + w * ((channels[channel] as Float32Array)[from + n] as number);
      }
    }
    previous = from;
  }
  for (let i = 0; i < outFrames; i += 1) {
    const w = weight[i] as number;
    if (w > 1e-6 && Math.abs(w - 1) > 1e-6) {
      for (const target of out) target[i] = (target[i] as number) / w;
    }
  }
  return out;
}

function mixDown(channels: readonly Float32Array[], frames: number): Float32Array {
  if (channels.length === 1) return channels[0] as Float32Array;
  const mono = new Float32Array(frames);
  for (const data of channels) for (let i = 0; i < frames; i += 1) mono[i] = (mono[i] as number) + (data[i] as number);
  return mono;
}

/**
 * Posición cerca de `nominal` (±`seek`) cuyo tramo de `length` muestras se parece más a
 * `reference`: correlación normalizada, primero cada `COARSE` muestras y después afinando.
 */
function bestMatch(data: Float32Array, reference: number, nominal: number, seek: number, length: number, last: number): number {
  const low = Math.max(0, nominal - seek);
  const high = Math.min(last, nominal + seek);
  if (high <= low) return Math.max(0, Math.min(last, nominal));
  let best = nominal < low ? low : nominal > high ? high : nominal;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let candidate = low; candidate <= high; candidate += COARSE) {
    const score = similarity(data, reference, candidate, length, COARSE);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  const fineLow = Math.max(low, best - COARSE + 1);
  const fineHigh = Math.min(high, best + COARSE - 1);
  bestScore = Number.NEGATIVE_INFINITY;
  let fine = best;
  for (let candidate = fineLow; candidate <= fineHigh; candidate += 1) {
    const score = similarity(data, reference, candidate, length, 2);
    if (score > bestScore) {
      bestScore = score;
      fine = candidate;
    }
  }
  return fine;
}

function similarity(data: Float32Array, reference: number, candidate: number, length: number, step: number): number {
  let dot = 0;
  let energy = 0;
  for (let n = 0; n < length; n += step) {
    const value = data[candidate + n] as number;
    dot += value * (data[reference + n] as number);
    energy += value * value;
  }
  return energy > 1e-12 ? dot / Math.sqrt(energy) : 0;
}
