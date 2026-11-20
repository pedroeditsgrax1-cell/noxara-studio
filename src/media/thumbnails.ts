// Miniaturas reales de los medios (mejora, bloque 5): fotogramas de un video y onda de un audio.
// Todo va en segundo plano y por turnos: un solo <video> busca fotogramas a la vez (el navegador
// decodifica fuera del hilo de la interfaz) y la onda se calcula por trozos. Lo hecho se guarda en
// memoria (los fotogramas, como imágenes JPEG pequeñas) para no repetirlo al hacer zoom o volver.
import { peaksFromSamples, type AudioPeaks } from '../core/video/peaks';
import { getAsset } from '../storage/assets';

const MAX_FRAMES = 800;
const SEEK_TIMEOUT_MS = 15000;
/** Los instantes se redondean a esto: pedir 1203 y 1250 ms da el mismo fotograma guardado. */
export const FRAME_STEP_MS = 100;
/** Onda: columnas por segundo del archivo. */
export const PEAKS_PER_SECOND = 50;
const DECODE_RATE = 8000;

const frames = new Map<string, Promise<string | null>>();
const peaks = new Map<string, Promise<AudioPeaks | null>>();

// ---- Turnos ----

let chain: Promise<unknown> = Promise.resolve();

/** Pone un trabajo en la cola: se hacen de uno en uno. */
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = chain.then(work, work);
  chain = run.catch(() => undefined);
  return run;
}

// ---- Fotogramas ----

interface Grabber {
  assetId: string;
  url: string;
  video: HTMLVideoElement;
}

/** Un <video> por archivo, y como mucho dos vivos (cada uno reserva un decodificador). */
const grabbers: Grabber[] = [];
const MAX_GRABBERS = 2;

function waitFor(video: HTMLVideoElement, events: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => done(() => reject(new Error('tiempo'))), SEEK_TIMEOUT_MS);
    const handler = (event: Event) => done(() => (event.type === 'error' ? reject(new Error('video')) : resolve()));
    const done = (finish: () => void) => {
      window.clearTimeout(timer);
      for (const name of events) video.removeEventListener(name, handler);
      finish();
    };
    for (const name of events) video.addEventListener(name, handler);
  });
}

function release(grabber: Grabber): void {
  grabber.video.removeAttribute('src');
  grabber.video.load();
  URL.revokeObjectURL(grabber.url);
}

async function grabberFor(assetId: string): Promise<Grabber | null> {
  const known = grabbers.find((entry) => entry.assetId === assetId);
  if (known) {
    grabbers.splice(grabbers.indexOf(known), 1);
    grabbers.push(known);
    return known;
  }
  const asset = await getAsset(assetId);
  if (!asset) return null;
  const url = URL.createObjectURL(asset.blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  const grabber = { assetId, url, video };
  try {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) await waitFor(video, ['loadedmetadata', 'error']);
  } catch {
    release(grabber);
    return null;
  }
  grabbers.push(grabber);
  while (grabbers.length > MAX_GRABBERS) release(grabbers.shift() as Grabber);
  return grabber;
}

async function capture(assetId: string, ms: number, height: number): Promise<string | null> {
  const grabber = await grabberFor(assetId);
  if (!grabber) return null;
  const { video } = grabber;
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const target = Math.max(0, Math.min(ms / 1000 + 0.0005, duration > 0 ? duration - 0.001 : Number.MAX_VALUE));
  try {
    if (Math.abs(video.currentTime - target) > 1e-4 || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      const ready = waitFor(video, ['seeked', 'error']);
      video.currentTime = target;
      await ready;
    }
  } catch {
    return null;
  }
  const aspect = video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 16 / 9;
  const canvas = document.createElement('canvas');
  canvas.height = Math.max(8, Math.round(height));
  canvas.width = Math.max(8, Math.round(canvas.height * aspect));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

/** Fotograma de un instante del archivo (ms), a una altura en píxeles. `null` si no se pudo leer. */
export function videoFrame(assetId: string, ms: number, height: number): Promise<string | null> {
  const time = Math.max(0, Math.round(ms / FRAME_STEP_MS) * FRAME_STEP_MS);
  const key = `${assetId}@${time}@${Math.round(height)}`;
  let entry = frames.get(key);
  if (!entry) {
    entry = enqueue(() => capture(assetId, time, height)).catch(() => null);
    frames.set(key, entry);
    if (frames.size > MAX_FRAMES) frames.delete(frames.keys().next().value as string);
  }
  return entry;
}

/** El fotograma, si ya está hecho (para pintarlo sin esperar). */
export function cachedFrame(assetId: string, ms: number, height: number): Promise<string | null> | undefined {
  const time = Math.max(0, Math.round(ms / FRAME_STEP_MS) * FRAME_STEP_MS);
  return frames.get(`${assetId}@${time}@${Math.round(height)}`);
}

// ---- Onda ----

const nextTurn = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

async function decodePeaks(assetId: string): Promise<AudioPeaks | null> {
  const asset = await getAsset(assetId);
  if (!asset) return null;
  try {
    const context = new OfflineAudioContext(1, 1, DECODE_RATE);
    const buffer = await context.decodeAudioData(await asset.blob.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
    // Por trozos, cediendo el turno entre uno y otro: la interfaz no se traba con audios largos.
    return await peaksFromSamples(channels, buffer.sampleRate, PEAKS_PER_SECOND, nextTurn);
  } catch {
    return null;
  }
}

/** Onda de un audio (o del sonido de un video): picos por columna, de 0 a 1. */
export function audioPeaks(assetId: string): Promise<AudioPeaks | null> {
  let entry = peaks.get(assetId);
  if (!entry) {
    entry = enqueue(() => decodePeaks(assetId));
    peaks.set(assetId, entry);
  }
  return entry;
}
