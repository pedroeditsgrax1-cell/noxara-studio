// Exportar vídeo (MP4 y WebM) y GIF animado (Etapas 9 y 10). Cada fotograma sale del mismo
// `FrameRenderer` que la vista previa, sobre un solo lienzo para todos. MP4: H.264 con WebCodecs y
// audio AAC (u Opus), empaquetado con mp4-muxer (MIT). WebM (Etapa 10): VP9, AV1 o VP8 con Opus,
// empaquetado con webm-muxer (MIT, del mismo autor). GIF: gifenc (MIT) en un Worker. Todo se
// carga solo al usarlo. Avance por fotograma y cancelación. Un vídeo puede escribirse directo en
// un archivo elegido por la persona (no se arma en memoria): sirve para vídeos largos.
import { timelineAudioItems } from '../../core/animation/media';
import { buildTimeline, frameCount, frameTime, planAt, transitionLayers, type LayerLook, type Segment } from '../../core/animation/timeline';
import { NoxaraError } from '../../core/errors';
import type { NoxaraDocument } from '../../core/document/model';
import {
  avcCodec,
  gifDelays,
  gifSize,
  keyframeInterval,
  needsSoftwareEncoder,
  outOfOrder,
  videoBitrate,
  videoSize,
  webmCandidates,
  type VideoContainer,
  type VideoQuality,
  type VideoResolution,
  type WebmVideoCodec,
} from '../../core/export/video';
import { PROJECTION_BACKDROP } from '../../core/present/stage';
import { t } from '../../i18n/es-MX';
import { NOXARA_EXTENSION, noxaraFileName } from '../../project-format/format';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { downloadBlob } from '../../ui/download';
import { AudioSources, MIX_RATE } from '../../animation/audio';
import type { GifRequest, GifResponse } from './gif.worker';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;
const AUDIO_BITRATE = 128_000;
/** Fotogramas en cola del codificador antes de esperar: limita la memoria. */
const MAX_QUEUE = 4;

export interface VideoRequest {
  container: VideoContainer;
  pages: readonly number[];
  resolution: VideoResolution;
  fps: number;
  quality: VideoQuality;
  /**
   * Archivo elegido por la persona (`showSaveFilePicker`): el vídeo se escribe ahí a medida que
   * se codifica, sin armarlo en memoria. Sin él, se descarga al terminar.
   */
  file?: FileSystemFileHandle | null;
  /** Quién recibe el video (versión 1.2.2: el conector de IA). Por omisión, se descarga. */
  deliver?: (blob: Blob, fileName: string) => void;
}

export type Mp4Request = Omit<VideoRequest, 'container'>;

export interface GifExportRequest {
  pages: readonly number[];
  side: number;
  fps: number;
  loop: boolean;
  /** Fondo transparente (Etapa 10): sin el fondo de la página. */
  transparent?: boolean;
}

export type AudioCodec = 'aac' | 'opus';

export type VideoSupport =
  | {
      ok: true;
      container: VideoContainer;
      codec: string;
      /** Códec de vídeo: H.264 en MP4; VP9, AV1 o VP8 en WebM. */
      video: 'h264' | WebmVideoCodec;
      /** Nombre del códec para el empaquetador de WebM. */
      muxerCodec: string;
      audio: AudioCodec | null;
      hardware: HardwareAcceleration;
      /** Codificador sin reordenar (Baseline y tiempo real): el de High daba fotogramas B (bloque 6). */
      realtime?: boolean;
    }
  | { ok: false; reason: 'no-webcodecs' | 'no-h264' | 'no-webm' };

export type Mp4Support = VideoSupport;

async function supported(config: VideoEncoderConfig): Promise<boolean> {
  try {
    return (await VideoEncoder.isConfigSupported(config)).supported === true;
  } catch {
    return false;
  }
}

const reorderCache = new Map<string, Promise<boolean>>();

/**
 * ¿Este codificador entrega los fotogramas fuera de orden? Se codifican 8 fotogramas distintos y
 * se mira el orden de salida. Se recuerda por configuración (el diálogo pregunta a menudo).
 */
function reorders(config: VideoEncoderConfig): Promise<boolean> {
  const key = JSON.stringify(config);
  let entry = reorderCache.get(key);
  if (!entry) {
    entry = probeReorder(config);
    reorderCache.set(key, entry);
  }
  return entry;
}

async function probeReorder(config: VideoEncoderConfig): Promise<boolean> {
  if (typeof OffscreenCanvas === 'undefined') return false;
  const stamps: number[] = [];
  const encoder = new VideoEncoder({ output: (chunk) => stamps.push(chunk.timestamp), error: () => undefined });
  try {
    encoder.configure(config);
    const canvas = new OffscreenCanvas(config.width, config.height);
    const context = canvas.getContext('2d');
    if (!context) return false;
    const frameUs = Math.round(1e6 / (config.framerate ?? 30));
    for (let index = 0; index < 8; index += 1) {
      // Fotogramas que cambian (franjas que se desplazan): con imágenes iguales no hay nada que reordenar.
      const pixels = context.createImageData(config.width, config.height);
      const data = pixels.data;
      for (let offset = 0; offset < data.length; offset += 4) {
        const level = ((offset / 4) % config.width) + index * 40;
        data[offset] = level % 256;
        data[offset + 1] = (level * 3) % 256;
        data[offset + 2] = 255 - (level % 256);
        data[offset + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      const frame = new VideoFrame(canvas, { timestamp: index * frameUs, duration: frameUs });
      encoder.encode(frame, { keyFrame: index === 0 });
      frame.close();
    }
    await encoder.flush();
    return outOfOrder(stamps);
  } catch {
    return false;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

async function audioFor(container: VideoContainer): Promise<AudioCodec | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  // WebM solo admite Opus (o Vorbis, que los navegadores no codifican).
  const options = container === 'mp4' ? ([['aac', 'mp4a.40.2'], ['opus', 'opus']] as const) : ([['opus', 'opus']] as const);
  for (const [name, id] of options) {
    try {
      const result = await AudioEncoder.isConfigSupported({ codec: id, sampleRate: MIX_RATE, numberOfChannels: 2, bitrate: AUDIO_BITRATE });
      if (result.supported) return name;
    } catch {
      // Se prueba el siguiente.
    }
  }
  return null;
}

/**
 * ¿Puede este navegador codificar este vídeo? ¿Con qué códec y qué audio? No se simula nada: se
 * pregunta al codificador. En MP4 se pide software si los lados no son múltiplos de 16 (ver
 * `needsSoftwareEncoder`); si no lo hay, se acepta el que dé el navegador.
 */
export async function videoSupport(container: VideoContainer, width: number, height: number, fps: number, bitrate: number): Promise<VideoSupport> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return { ok: false, reason: 'no-webcodecs' };
  if (container === 'mp4') {
    const order: HardwareAcceleration[] = needsSoftwareEncoder(width, height) ? ['prefer-software', 'no-preference'] : ['no-preference'];
    // Primero High (mejor calidad). Si ese codificador reordena los fotogramas (fotogramas B, como
    // el de Firefox), Constrained Baseline en tiempo real, que no puede hacerlo (bloque 6).
    for (const baseline of [false, true]) {
      const codec = avcCodec(width, height, fps, baseline);
      const base: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' }, ...(baseline ? { latencyMode: 'realtime' as const } : {}) };
      for (const hardware of order) {
        const config = { ...base, hardwareAcceleration: hardware };
        if (!(await supported(config))) continue;
        if (!baseline && (await reorders(config))) break;
        return { ok: true, container, codec, video: 'h264', muxerCodec: 'avc', audio: await audioFor(container), hardware, ...(baseline ? { realtime: true } : {}) };
      }
    }
    return { ok: false, reason: 'no-h264' };
  }
  for (const candidate of webmCandidates(width, height)) {
    if (await supported({ codec: candidate.codec, width, height, bitrate, framerate: fps })) {
      return { ok: true, container, codec: candidate.codec, video: candidate.name, muxerCodec: candidate.muxer, audio: await audioFor(container), hardware: 'no-preference' };
    }
  }
  return { ok: false, reason: 'no-webm' };
}

/** ¿Puede este navegador hacer MP4 (H.264) a ese tamaño? Y ¿con qué audio? */
export function mp4Support(width: number, height: number, fps: number, bitrate: number): Promise<VideoSupport> {
  return videoSupport('mp4', width, height, fps, bitrate);
}

/** ¿Se puede elegir dónde guardar el vídeo y escribirlo directo? (Chrome, Edge y Brave en escritorio). */
export function canWriteToDisk(): boolean {
  return typeof window !== 'undefined' && 'showSaveFilePicker' in window;
}

interface SavePickerWindow {
  showSaveFilePicker: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;
}

/**
 * Pide a la persona dónde guardar el vídeo. Debe llamarse dentro del clic (el navegador solo
 * abre el diálogo durante un gesto). `null` si lo cancela.
 */
export async function pickVideoFile(doc: NoxaraDocument, container: VideoContainer): Promise<FileSystemFileHandle | null> {
  if (!canWriteToDisk()) return null;
  try {
    return await (window as unknown as SavePickerWindow).showSaveFilePicker({
      suggestedName: `${baseName(doc)}.${container}`,
      types: [{ description: t.exporting.formats[container] ?? container, accept: { [`video/${container}`]: [`.${container}`] } }],
    });
  } catch {
    return null;
  }
}

function baseName(doc: NoxaraDocument): string {
  return noxaraFileName(doc.name).slice(0, -NOXARA_EXTENSION.length);
}

interface FrameJob {
  signal: AbortSignal;
  /** Lleva la cuenta de fotogramas y el tiempo que falta. */
  frame: (index: number) => void;
}

/** Tarea larga con avance por fotograma, tiempo restante y cancelación. */
async function trackedFrames(total: number, pages: number, work: (job: FrameJob) => Promise<void>): Promise<{ ok: boolean; seconds: number }> {
  const controller = new AbortController();
  const started = performance.now();
  showTask(t.exporting.preparingPage(1, pages), t.exporting.cancel, () => controller.abort());
  let lastUpdate = 0;
  try {
    await work({
      signal: controller.signal,
      frame: (index) => {
        const now = performance.now();
        if (now - lastUpdate < 120 && index + 1 < total) return;
        lastUpdate = now;
        const done = index + 1;
        const perFrame = (now - started) / done;
        updateTask(t.exporting.progressFrame(done, total, t.exporting.remaining(((total - done) * perFrame) / 1000)));
      },
    });
    return { ok: true, seconds: (performance.now() - started) / 1000 };
  } catch (error) {
    toastError(controller.signal.aborted ? new NoxaraError('export-cancelled') : error);
    return { ok: false, seconds: 0 };
  } finally {
    endTask();
  }
}

function stopIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new NoxaraError('export-cancelled');
}

function drawLayer(context: CanvasRenderingContext2D, source: CanvasImageSource, look: LayerLook, width: number, height: number): void {
  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, look.opacity));
  if (look.clipLeft > 0 || look.clipRight > 0) {
    context.beginPath();
    context.rect(look.clipLeft * width, 0, Math.max(0, width * (1 - look.clipLeft - look.clipRight)), height);
    context.clip();
  }
  context.translate(width / 2 + look.translateX * width, height / 2);
  context.scale(look.scale, look.scale);
  context.drawImage(source, -width / 2, -height / 2, width, height);
  context.restore();
}

/**
 * Recorre los fotogramas de la línea de tiempo: prepara cada página al llegar a ella, guarda el
 * último fotograma de la anterior si hay transición y entrega cada fotograma ya compuesto. Con
 * `bare`, sin fondo de página ni fondo de proyección: los fotogramas quedan transparentes.
 */
async function renderFrames(
  doc: NoxaraDocument,
  pages: readonly number[],
  size: { width: number; height: number },
  fps: number,
  job: FrameJob,
  consume: (canvas: HTMLCanvasElement, index: number) => Promise<void>,
  bare = false,
): Promise<number> {
  const timeline = buildTimeline(doc, pages);
  const total = frameCount(timeline.total, fps);
  const { FrameRenderer } = await import('../../editor-engine');
  const renderer = new FrameRenderer(doc, loadAsset, { width: size.width, height: size.height, mode: 'exact', signal: job.signal, bare });
  const compose = document.createElement('canvas');
  compose.width = size.width;
  compose.height = size.height;
  const context = compose.getContext('2d', { willReadFrequently: true });
  if (!context) throw new NoxaraError('video-export-failed');
  let shown: Segment | null = null;
  let previous: ImageBitmap | null = null;
  try {
    for (let index = 0; index < total; index += 1) {
      stopIfCancelled(job.signal);
      const plan = planAt(timeline, frameTime(index, fps));
      if (!plan) break;
      if (plan.segment !== shown) {
        // La página anterior se queda quieta en su final mientras entra la nueva.
        previous?.close();
        previous = shown && plan.segment.transition ? await createImageBitmap(await renderer.renderAt(shown.duration)) : null;
        const position = timeline.segments.indexOf(plan.segment);
        updateTask(t.exporting.preparingPage(position + 1, timeline.segments.length));
        const page = doc.pages[plan.segment.pageIndex];
        if (!page) throw new NoxaraError('video-export-failed');
        await renderer.setPage(page);
        shown = plan.segment;
      }
      const frame = await renderer.renderAt(plan.local);
      if (plan.transition && previous) {
        const layers = transitionLayers(plan.transition.type, plan.transition.progress);
        context.globalAlpha = 1;
        if (bare) {
          context.clearRect(0, 0, size.width, size.height);
        } else {
          context.fillStyle = PROJECTION_BACKDROP;
          context.fillRect(0, 0, size.width, size.height);
        }
        if (layers.outgoing) drawLayer(context, previous, layers.outgoing, size.width, size.height);
        drawLayer(context, frame, layers.incoming, size.width, size.height);
        await consume(compose, index);
      } else {
        await consume(frame, index);
      }
      job.frame(index);
    }
  } finally {
    previous?.close();
    renderer.dispose();
  }
  return total;
}

/**
 * Codifica el audio mezclado en trozos de 100 ms. Mejora, bloque 4: el codificador se cierra
 * siempre (también si se cancela o falla), como el de video.
 */
async function encodeAudio(
  channels: Float32Array[],
  codec: AudioCodec,
  add: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void,
  signal: AbortSignal,
): Promise<void> {
  let failure: unknown = null;
  const encoder = new AudioEncoder({ output: (chunk, meta) => add(chunk, meta), error: (error) => (failure = error) });
  trackAudioEncoder();
  try {
    encoder.configure({ codec: codec === 'aac' ? 'mp4a.40.2' : 'opus', sampleRate: MIX_RATE, numberOfChannels: 2, bitrate: AUDIO_BITRATE });
    const frames = channels[0]?.length ?? 0;
    const step = MIX_RATE / 10;
    for (let start = 0; start < frames; start += step) {
      stopIfCancelled(signal);
      const count = Math.min(step, frames - start);
      const planar = new Float32Array(count * 2);
      planar.set((channels[0] as Float32Array).subarray(start, start + count), 0);
      planar.set((channels[1] ?? (channels[0] as Float32Array)).subarray(start, start + count), count);
      const data = new AudioData({ format: 'f32-planar', sampleRate: MIX_RATE, numberOfFrames: count, numberOfChannels: 2, timestamp: Math.round((start * 1e6) / MIX_RATE), data: planar });
      encoder.encode(data);
      data.close();
      if (failure) throw failure;
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    openAudioEncoders -= 1;
  }
}

/** Codificadores de audio abiertos ahora mismo (para las pruebas: tras cancelar debe ser 0). */
let openAudioEncoders = 0;
export function audioEncodersOpen(): number {
  return openAudioEncoders;
}
const trackAudioEncoder = () => {
  openAudioEncoders += 1;
};

function waitForQueue(encoder: VideoEncoder): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      encoder.removeEventListener('dequeue', done);
      resolve();
    };
    encoder.addEventListener('dequeue', done);
    // Por si el navegador no avisa: no se queda esperando para siempre.
    setTimeout(done, 50);
  });
}

/** Lo que hace falta del empaquetador (mp4-muxer o webm-muxer), sea cual sea. */
interface Packager {
  addVideo(chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void;
  addAudio(chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata): void;
  /** Cierra el archivo: devuelve el vídeo en memoria, o `null` si se escribió en disco. */
  finish(): Promise<Blob | null>;
  /** Deja a medias lo escrito en disco (al cancelar o fallar). */
  abort(): Promise<void>;
}

async function createPackager(
  support: Extract<VideoSupport, { ok: true }>,
  size: { width: number; height: number },
  fps: number,
  withAudio: boolean,
  file: FileSystemFileHandle | null,
): Promise<Packager> {
  const stream = file ? await file.createWritable() : null;
  const audio = withAudio && support.audio ? support.audio : null;
  if (support.container === 'mp4') {
    const { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } = await import('mp4-muxer');
    const memory = stream ? null : new ArrayBufferTarget();
    const muxer = new Muxer({
      target: stream ? new FileSystemWritableFileStreamTarget(stream) : (memory as InstanceType<typeof ArrayBufferTarget>),
      video: { codec: 'avc', width: size.width, height: size.height, frameRate: fps },
      ...(audio ? { audio: { codec: audio, numberOfChannels: 2, sampleRate: MIX_RATE } } : {}),
      // En disco el índice va al final (no cabe delante sin reescribir el archivo).
      fastStart: stream ? false : 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    return {
      addVideo: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      addAudio: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      finish: async () => {
        muxer.finalize();
        if (stream) {
          await stream.close();
          return null;
        }
        return new Blob([(memory as InstanceType<typeof ArrayBufferTarget>).buffer], { type: 'video/mp4' });
      },
      abort: async () => {
        await stream?.abort().catch(() => undefined);
      },
    };
  }
  const { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } = await import('webm-muxer');
  const memory = stream ? null : new ArrayBufferTarget();
  const muxer = new Muxer({
    target: stream ? new FileSystemWritableFileStreamTarget(stream) : (memory as InstanceType<typeof ArrayBufferTarget>),
    video: { codec: support.muxerCodec, width: size.width, height: size.height, frameRate: fps },
    ...(audio ? { audio: { codec: 'A_OPUS', numberOfChannels: 2, sampleRate: MIX_RATE } } : {}),
    firstTimestampBehavior: 'offset',
  });
  return {
    addVideo: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    addAudio: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    finish: async () => {
      muxer.finalize();
      if (stream) {
        await stream.close();
        return null;
      }
      return new Blob([(memory as InstanceType<typeof ArrayBufferTarget>).buffer], { type: 'video/webm' });
    },
    abort: async () => {
      await stream?.abort().catch(() => undefined);
    },
  };
}

function encoderConfig(support: Extract<VideoSupport, { ok: true }>, size: { width: number; height: number }, bitrate: number, fps: number): VideoEncoderConfig {
  return {
    codec: support.codec,
    width: size.width,
    height: size.height,
    bitrate,
    framerate: fps,
    latencyMode: support.realtime ? 'realtime' : 'quality',
    hardwareAcceleration: support.hardware,
    ...(support.video === 'h264' ? { avc: { format: 'avc' as const } } : {}),
  };
}

/**
 * Mejora, bloque 4: peso estimado de un video codificando una muestra de verdad. La cuenta por
 * bitrate era el máximo (15.8 MB) y el códec, con diseños quietos, gasta mucho menos (2.9 MB). Se
 * dibujan y codifican, con los mismos ajustes, uno o dos tramos de 2 s (un grupo de fotogramas
 * completo, con su fotograma clave) y se extrapola a la duración total. Devuelve bytes de video
 * (sin audio) o `null` si no se pudo.
 */
export async function sampleVideoBytes(
  doc: NoxaraDocument,
  pages: readonly number[],
  request: { container: VideoContainer; resolution: VideoResolution; fps: number; quality: VideoQuality },
  signal: AbortSignal,
): Promise<number | null> {
  const valid = pages.filter((index) => doc.pages[index]);
  if (valid.length === 0) return null;
  const size = videoSize(doc, request.resolution);
  const bitrate = videoBitrate(size.width, size.height, request.fps, request.quality);
  const support = await videoSupport(request.container, size.width, size.height, request.fps, bitrate);
  if (!support.ok || signal.aborted) return null;
  const timeline = buildTimeline(doc, valid);
  const total = frameCount(timeline.total, request.fps);
  if (total === 0) return null;
  const windowFrames = Math.min(total, keyframeInterval(request.fps));
  const starts = total >= windowFrames * 3 ? [0, Math.floor(total / 2)] : [0];
  const { FrameRenderer } = await import('../../editor-engine');
  const renderer = new FrameRenderer(doc, loadAsset, { width: size.width, height: size.height, mode: 'exact', signal, bare: false });
  let bytes = 0;
  let sampled = 0;
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      bytes += chunk.byteLength;
    },
    error: (error) => (failure = error),
  });
  try {
    encoder.configure(encoderConfig(support, size, bitrate, request.fps));
    let shown: Segment | null = null;
    let timestamp = 0;
    for (const start of starts) {
      for (let index = start; index < Math.min(total, start + windowFrames); index += 1) {
        if (signal.aborted || failure) return null;
        const plan = planAt(timeline, frameTime(index, request.fps));
        if (!plan) break;
        if (plan.segment !== shown) {
          const page = doc.pages[plan.segment.pageIndex];
          if (!page) return null;
          await renderer.setPage(page);
          shown = plan.segment;
        }
        const frame = new VideoFrame(await renderer.renderAt(plan.local), { timestamp, duration: Math.round(1e6 / request.fps) });
        timestamp += Math.round(1e6 / request.fps);
        encoder.encode(frame, { keyFrame: index === start });
        frame.close();
        sampled += 1;
        while (encoder.encodeQueueSize > MAX_QUEUE) await waitForQueue(encoder);
      }
    }
    await encoder.flush();
    if (failure || sampled === 0) return null;
    return Math.round((bytes / sampled) * total);
  } catch {
    return null;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    renderer.dispose();
  }
}

/** Peso total estimado (video muestreado + audio a su bitrate + cajas del archivo). */
export function videoEstimateTotal(videoBytes: number, totalMs: number, audio: boolean): number {
  return Math.round(videoBytes + (audio ? (AUDIO_BITRATE / 8) * (totalMs / 1000) : 0) + 4096);
}

export async function exportVideo(doc: NoxaraDocument, request: VideoRequest): Promise<boolean> {
  const pages = request.pages.filter((index) => doc.pages[index]);
  if (pages.length === 0) return false;
  const size = videoSize(doc, request.resolution);
  const bitrate = videoBitrate(size.width, size.height, request.fps, request.quality);
  const support = await videoSupport(request.container, size.width, size.height, request.fps, bitrate);
  if (!support.ok) {
    toastError(new NoxaraError('video-codec-unsupported'));
    return false;
  }
  const timeline = buildTimeline(doc, pages);
  const total = frameCount(timeline.total, request.fps);
  const result = await trackedFrames(total, timeline.segments.length, async (job) => {
    // Sonido: archivos de audio y vídeos con sonido, mezclados a 48 kHz.
    let mix: Float32Array[] | null = null;
    const items = support.audio ? timelineAudioItems(doc, timeline) : [];
    if (items.length > 0) {
      updateTask(t.exporting.preparingAudio);
      const sources = await new AudioSources(loadAsset).decodedFor(items, MIX_RATE);
      const playable = items.filter((item) => sources.has(item.src));
      if (playable.length > 0) {
        const { mixAudio } = await import('../../core/animation/media');
        mix = mixAudio(playable, sources, 0, frameTime(total, request.fps), MIX_RATE, 2);
      }
    }
    stopIfCancelled(job.signal);
    const packager = await createPackager(support, size, request.fps, mix !== null, request.file ?? null);
    let finished = false;
    try {
      if (mix && support.audio) await encodeAudio(mix, support.audio, (chunk, meta) => packager.addAudio(chunk, meta), job.signal);

      let failure: unknown = null;
      // Cada fotograma que el empaquetador acepta se cuenta: si rechaza alguno (por ejemplo,
      // reordenado), el video no se da por bueno (bloque 6: antes Firefox perdía fotogramas sin avisar).
      let written = 0;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          try {
            packager.addVideo(chunk, meta);
            written += 1;
          } catch (error) {
            failure ??= new NoxaraError('video-frames-lost');
          }
        },
        error: (error) => (failure = error),
      });
      const keyEvery = keyframeInterval(request.fps);
      const frameUs = 1e6 / request.fps;
      try {
        encoder.configure(encoderConfig(support, size, bitrate, request.fps));
        await renderFrames(doc, pages, size, request.fps, job, async (canvas, index) => {
          if (failure) throw failure;
          const frame = new VideoFrame(canvas, { timestamp: Math.round(index * frameUs), duration: Math.round(frameUs) });
          encoder.encode(frame, { keyFrame: index % keyEvery === 0 });
          frame.close();
          while (encoder.encodeQueueSize > MAX_QUEUE) await waitForQueue(encoder);
        });
        stopIfCancelled(job.signal);
        updateTask(t.exporting.packing);
        await encoder.flush();
        if (failure) throw failure;
        if (written !== total) throw new NoxaraError('video-frames-lost');
      } finally {
        if (encoder.state !== 'closed') encoder.close();
      }
      const blob = await packager.finish();
      finished = true;
      if (blob) (request.deliver ?? downloadBlob)(blob, `${baseName(doc)}.${request.container}`);
    } finally {
      if (!finished) await packager.abort();
    }
  });
  if (result.ok) {
    const speed = total / Math.max(0.001, result.seconds);
    const seconds = result.seconds.toFixed(1);
    toastSuccess(
      request.file
        ? t.exporting.doneVideoFile(request.file.name, seconds)
        : request.container === 'mp4'
          ? t.exporting.doneMp4(seconds, speed.toFixed(1))
          : t.exporting.doneWebm(seconds, speed.toFixed(1)),
    );
    lastSpeed = { format: request.container, frames: total, seconds: result.seconds };
  }
  return result.ok;
}

export function exportMp4(doc: NoxaraDocument, request: Mp4Request): Promise<boolean> {
  return exportVideo(doc, { ...request, container: 'mp4' });
}

export async function exportGif(doc: NoxaraDocument, request: GifExportRequest): Promise<boolean> {
  const pages = request.pages.filter((index) => doc.pages[index]);
  if (pages.length === 0) return false;
  const size = gifSize(doc, request.side);
  const timeline = buildTimeline(doc, pages);
  const total = frameCount(timeline.total, request.fps);
  const delays = gifDelays(total, request.fps);
  const transparent = request.transparent === true;
  const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve: (value: GifResponse) => void; reject: (error: unknown) => void } | null = null;
  worker.onmessage = (event: MessageEvent<GifResponse>) => {
    const waiting = pending;
    pending = null;
    if (event.data.type === 'error') waiting?.reject(new NoxaraError('gif-failed'));
    else waiting?.resolve(event.data);
  };
  worker.onerror = () => {
    const waiting = pending;
    pending = null;
    waiting?.reject(new NoxaraError('gif-failed'));
  };
  const send = (message: GifRequest, transfer: Transferable[] = []) =>
    new Promise<GifResponse>((resolve, reject) => {
      pending = { resolve, reject };
      worker.postMessage(message, transfer);
    });
  let inFlight: Promise<GifResponse> | null = null;
  // Lienzo propio para leer los píxeles: pedirlos al del dibujo, fotograma tras fotograma, es lento.
  const readback = document.createElement('canvas');
  readback.width = size.width;
  readback.height = size.height;
  const reader = readback.getContext('2d', { willReadFrequently: true });
  const result = await trackedFrames(total, timeline.segments.length, async (job) => {
    try {
      await renderFrames(
        doc,
        pages,
        size,
        request.fps,
        job,
        async (canvas, index) => {
          if (!reader) throw new NoxaraError('gif-failed');
          // Con transparencia, lo del fotograma anterior no debe quedar debajo.
          if (transparent) reader.clearRect(0, 0, size.width, size.height);
          reader.drawImage(canvas, 0, 0);
          const pixels = reader.getImageData(0, 0, size.width, size.height);
          // Uno en el Worker y el siguiente dibujándose: se espera al anterior antes de mandar.
          if (inFlight) await inFlight;
          inFlight = send(
            {
              type: 'frame',
              data: pixels.data.buffer as ArrayBuffer,
              width: size.width,
              height: size.height,
              delay: delays[index] ?? 100,
              repeat: request.loop ? 0 : -1,
              transparent,
            },
            [pixels.data.buffer as ArrayBuffer],
          );
        },
        transparent,
      );
      if (inFlight) await inFlight;
      stopIfCancelled(job.signal);
      updateTask(t.exporting.encodingGif);
      const done = await send({ type: 'finish' });
      if (done.type !== 'done') throw new NoxaraError('gif-failed');
      downloadBlob(new Blob([done.bytes], { type: 'image/gif' }), `${baseName(doc)}.gif`);
    } finally {
      worker.terminate();
    }
  });
  if (result.ok) {
    toastSuccess(t.exporting.doneGif(result.seconds.toFixed(1)));
    lastSpeed = { format: 'gif', frames: total, seconds: result.seconds };
  }
  return result.ok;
}

// ---- Hoja de sprites (versión 1.2.2, etapa 3) ----

/** Cuadrículas que acepta Roblox para animar texturas (flipbook): 2×2, 4×4 y 8×8. */
export const SPRITE_GRIDS = [2, 4, 8] as const;
export type SpriteGrid = (typeof SPRITE_GRIDS)[number];
/** Roblox achica las texturas a 1024 px: la hoja mide eso. */
export const SPRITE_SHEET_SIDE = 1024;

export interface SpriteSheetRequest {
  pages: number[];
  grid: SpriteGrid;
  transparent: boolean;
}

/** Tamaño de cada cuadro (cabe la página entera sin deformarla). */
export function spriteCell(doc: NoxaraDocument, grid: SpriteGrid): { side: number; width: number; height: number } {
  const side = SPRITE_SHEET_SIDE / grid;
  const scale = side / Math.max(doc.width, doc.height);
  return { side, width: Math.max(1, Math.round(doc.width * scale)), height: Math.max(1, Math.round(doc.height * scale)) };
}

/**
 * La animación de las páginas convertida en una cuadrícula de fotogramas (de izquierda a derecha
 * y de arriba abajo), repartidos parejo en todo lo que dura. Para efectos y partículas de Roblox.
 */
export async function exportSpriteSheet(doc: NoxaraDocument, request: SpriteSheetRequest): Promise<boolean> {
  const pages = request.pages.filter((index) => doc.pages[index]);
  if (pages.length === 0) return false;
  const count = request.grid * request.grid;
  const timeline = buildTimeline(doc, pages);
  // Tantos fotogramas por segundo como hagan falta para que salgan justo `count` en toda la animación.
  const fps = (count * 1000) / Math.max(1, timeline.total);
  const cell = spriteCell(doc, request.grid);
  const sheet = document.createElement('canvas');
  sheet.width = SPRITE_SHEET_SIDE;
  sheet.height = SPRITE_SHEET_SIDE;
  const context = sheet.getContext('2d');
  if (!context) return false;
  const result = await trackedFrames(count, timeline.segments.length, async (job) => {
    await renderFrames(
      doc,
      pages,
      { width: cell.width, height: cell.height },
      fps,
      job,
      async (canvas, index) => {
        if (index >= count) return;
        const col = index % request.grid;
        const row = Math.floor(index / request.grid);
        context.drawImage(canvas, col * cell.side + (cell.side - cell.width) / 2, row * cell.side + (cell.side - cell.height) / 2, cell.width, cell.height);
      },
      request.transparent,
    );
    stopIfCancelled(job.signal);
    const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, 'image/png'));
    if (!blob) throw new NoxaraError('gif-failed');
    downloadBlob(blob, `${baseName(doc)} sprites ${request.grid}x${request.grid}.png`);
  });
  if (result.ok) toastSuccess(t.exporting.doneSprites(result.seconds.toFixed(1)));
  return result.ok;
}

/** Última velocidad medida (fotogramas y segundos), para las pruebas y el registro. */
export let lastSpeed: { format: 'mp4' | 'webm' | 'gif'; frames: number; seconds: number } | null = null;
