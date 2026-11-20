// Onda de un audio (mejora, bloque 5). Puro: picos por columna a partir de las muestras, y el tramo
// que se ve de un clip (recorte, velocidad y al revés) reducido a las columnas que caben.

export interface AudioPeaks {
  /** Columnas por segundo del archivo. */
  perSecond: number;
  /** Pico de cada columna, de 0 a 1. */
  data: Float32Array;
  /** Milisegundos del archivo. */
  duration: number;
}

/** Muestras que se procesan entre cesión y cesión del turno. */
const CHUNK = 200_000;

/**
 * Pico (el mayor valor absoluto entre canales) de cada columna. `yieldTurn` deja respirar a la
 * interfaz entre trozos; sin él se hace de una vez.
 */
export async function peaksFromSamples(channels: readonly Float32Array[], sampleRate: number, perSecond: number, yieldTurn?: () => Promise<void>): Promise<AudioPeaks> {
  const length = channels[0]?.length ?? 0;
  const bucket = Math.max(1, Math.round(sampleRate / perSecond));
  const columns = Math.max(1, Math.ceil(length / bucket));
  const data = new Float32Array(columns);
  let done = 0;
  for (let start = 0; start < length; start += bucket) {
    const end = Math.min(length, start + bucket);
    let peak = 0;
    for (const channel of channels) {
      for (let index = start; index < end; index += 1) {
        const value = Math.abs(channel[index] as number);
        if (value > peak) peak = value;
      }
    }
    data[start / bucket] = Math.min(1, peak);
    done += (end - start) * channels.length;
    if (yieldTurn && done >= CHUNK) {
      done = 0;
      await yieldTurn();
    }
  }
  return { perSecond: sampleRate / bucket, data, duration: (length / sampleRate) * 1000 };
}

/**
 * Picos del tramo del archivo entre `fromMs` y `toMs`, en `columns` columnas (cada una, el mayor de
 * las que junta). Al revés, el tramo se lee del final al principio.
 */
export function peaksWindow(peaks: AudioPeaks, fromMs: number, toMs: number, columns: number, reverse = false): number[] {
  const count = Math.max(1, Math.floor(columns));
  const out: number[] = new Array<number>(count).fill(0);
  const first = (Math.max(0, fromMs) / 1000) * peaks.perSecond;
  const last = (Math.max(fromMs, toMs) / 1000) * peaks.perSecond;
  const span = Math.max(1e-6, last - first);
  for (let column = 0; column < count; column += 1) {
    const a = Math.floor(first + (span * column) / count);
    const b = Math.max(a + 1, Math.ceil(first + (span * (column + 1)) / count));
    let peak = 0;
    for (let index = a; index < b && index < peaks.data.length; index += 1) peak = Math.max(peak, peaks.data[index] as number);
    out[reverse ? count - 1 - column : column] = peak;
  }
  return out;
}
