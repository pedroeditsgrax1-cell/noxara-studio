// Sonido en el navegador (Etapa 9): decodifica los archivos con Web Audio y reproduce lo que
// dice `core/animation/media.ts`. La mezcla para el vídeo la hace el código puro (`mixAudio`).
import { gainAt, itemSourceTime, type DecodedAudio, type PlayItem } from '../core/animation/media';
import { assetIdFromRef } from '../core/document/model';

export type AssetLoader = (assetId: string) => Promise<Blob | undefined>;

/** Frecuencia de la mezcla del vídeo: la habitual en vídeo. */
export const MIX_RATE = 48000;
/** Puntos de la curva de volumen de cada trozo (fundidos suaves sin calcular rampas a mano). */
const GAIN_POINTS = 64;
/** Margen para programar el sonido un poco por delante del reloj. */
const SCHEDULE_AHEAD_S = 0.05;

/** Decodifica cada archivo una vez por frecuencia. Un vídeo sin sonido devuelve `null`. */
export class AudioSources {
  private readonly cache = new Map<string, Promise<AudioBuffer | null>>();

  constructor(private readonly loadAsset: AssetLoader) {}

  get(src: string, sampleRate: number, context?: BaseAudioContext): Promise<AudioBuffer | null> {
    const key = `${src}@${sampleRate}`;
    let entry = this.cache.get(key);
    if (!entry) {
      entry = this.decode(src, sampleRate, context);
      this.cache.set(key, entry);
    }
    return entry;
  }

  private async decode(src: string, sampleRate: number, context?: BaseAudioContext): Promise<AudioBuffer | null> {
    const assetId = assetIdFromRef(src);
    const blob = assetId ? await this.loadAsset(assetId) : undefined;
    if (!blob) return null;
    try {
      // Un contexto sin conexión a la frecuencia pedida remuestrea al decodificar.
      const decoder = context ?? new OfflineAudioContext(2, 1, sampleRate);
      return await decoder.decodeAudioData(await blob.arrayBuffer());
    } catch {
      return null;
    }
  }

  /** El mismo sonido de atrás hacia adelante (para los clips al revés, mejora bloque 2). */
  reversed(src: string, sampleRate: number, context: BaseAudioContext): Promise<AudioBuffer | null> {
    const key = `${src}@${sampleRate}@reves`;
    let entry = this.cache.get(key);
    if (!entry) {
      entry = this.get(src, sampleRate, context).then((buffer) => {
        if (!buffer) return null;
        const copy = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          const data = new Float32Array(buffer.getChannelData(channel));
          data.reverse();
          copy.copyToChannel(data, channel);
        }
        return copy;
      });
      this.cache.set(key, entry);
    }
    return entry;
  }

  /** Todos los archivos de unos trozos, decodificados a `sampleRate`, listos para `mixAudio`. */
  async decodedFor(items: readonly PlayItem[], sampleRate: number): Promise<Map<string, DecodedAudio>> {
    const out = new Map<string, DecodedAudio>();
    for (const src of new Set(items.map((item) => item.src))) {
      const buffer = await this.get(src, sampleRate);
      if (!buffer) continue;
      out.set(src, { sampleRate: buffer.sampleRate, channels: Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index)) });
    }
    return out;
  }
}

/** Reproduce unos trozos desde un instante, sincronizado con un reloj propio. */
export class AudioPlayer {
  private context: AudioContext | null = null;
  private nodes: AudioScheduledSourceNode[] = [];
  private startedAt = 0;
  private fromMs = 0;

  constructor(private readonly sources: AudioSources) {}

  /** Milisegundos de la línea de tiempo según el reloj del audio, o `null` si no suena nada. */
  now(): number | null {
    if (!this.context || this.nodes.length === 0) return null;
    return this.fromMs + (this.context.currentTime - this.startedAt) * 1000;
  }

  async start(items: readonly PlayItem[], fromMs: number): Promise<void> {
    this.stop();
    const relevant = items.filter((item) => item.start + item.length > fromMs);
    if (relevant.length === 0) return;
    this.context ??= new AudioContext();
    const context = this.context;
    if (context.state === 'suspended') await context.resume().catch(() => undefined);
    const buffers = await Promise.all(
      relevant.map((item) => (item.reverse ? this.sources.reversed(item.src, context.sampleRate, context) : this.sources.get(item.src, context.sampleRate, context))),
    );
    const base = context.currentTime + SCHEDULE_AHEAD_S;
    this.startedAt = base;
    this.fromMs = fromMs;
    relevant.forEach((item, index) => {
      const buffer = buffers[index];
      if (!buffer) return;
      const skip = Math.max(0, fromMs - item.start);
      const remaining = item.length - skip;
      if (remaining <= 0) return;
      const when = base + Math.max(0, item.start - fromMs) / 1000;
      const source = context.createBufferSource();
      source.buffer = buffer;
      // Con otra velocidad el sonido va más rápido o más lento (y cambia de tono), como en la mezcla.
      source.playbackRate.value = item.rate ?? 1;
      const gain = context.createGain();
      const curve = new Float32Array(GAIN_POINTS);
      for (let point = 0; point < GAIN_POINTS; point += 1) curve[point] = gainAt(item, skip + (remaining * point) / (GAIN_POINTS - 1));
      gain.gain.setValueAtTime(curve[0] ?? 0, when);
      gain.gain.setValueCurveAtTime(curve, when, Math.max(0.01, remaining / 1000));
      source.connect(gain).connect(context.destination);
      // Al revés se lee la copia invertida: el instante t del archivo está en (duración − t).
      const fileMs = itemSourceTime(item, skip);
      const offset = item.reverse ? buffer.duration - fileMs / 1000 : fileMs / 1000;
      source.start(when, Math.max(0, offset));
      source.stop(when + remaining / 1000);
      this.nodes.push(source);
    });
  }

  stop(): void {
    for (const node of this.nodes) {
      try {
        node.stop();
      } catch {
        // Ya había terminado.
      }
      node.disconnect();
    }
    this.nodes = [];
  }

  dispose(): void {
    this.stop();
    void this.context?.close().catch(() => undefined);
    this.context = null;
  }
}
