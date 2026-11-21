// Mide un video en el navegador para los momentos recomendados (mejora, bloque 7): fotogramas
// pequeños para los cambios de escena y el sonido para la energía y la voz. Todo en el equipo.
import { assetIdFromRef, pageDuration, type Page, type VideoObject } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { audioFeatures, colorHistogram, histogramDistance, type MomentFeatures } from '../../core/video/moments';
import { speedOf } from '../../core/video/clip-media';
import { clipStart } from '../../core/video/tracks';
import { getAsset } from '../../storage/assets';
import { subtitleCues } from '../../state/editor/video';

const SAMPLE_W = 48;
const SAMPLE_H = 27;
const AUDIO_RATE = 16000;

function seek(video: HTMLVideoElement, seconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new NoxaraError('export-cancelled'));
      return;
    }
    const done = () => {
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done);
    video.currentTime = seconds;
  });
}

/**
 * Lo medido de un clip de video, en ms desde el inicio de su recorte. `onProgress` va de 0 a 1.
 * Paso de 250 ms (o más en videos largos: como mucho 600 fotogramas).
 */
export async function measureVideo(page: Page, video: VideoObject, onProgress: (value: number) => void, signal: AbortSignal): Promise<MomentFeatures> {
  const assetId = assetIdFromRef(video.src);
  const blob = assetId ? (await getAsset(assetId))?.blob : undefined;
  if (!blob) throw new NoxaraError('noxara-missing-asset');
  const duration = Math.max(500, video.trimEnd - video.trimStart);
  const step = Math.max(250, Math.ceil(duration / 600 / 50) * 50);
  const steps = Math.ceil(duration / step);

  // Sonido (si lo hay): mono a 16 kHz.
  let energy: number[] = new Array(steps).fill(0);
  let voice: number[] = new Array(steps).fill(0);
  try {
    const context = new OfflineAudioContext(1, 1, AUDIO_RATE);
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(buffer.length);
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i += 1) mono[i] = (mono[i] as number) + (data[i] as number) / buffer.numberOfChannels;
    }
    const from = Math.round((video.trimStart / 1000) * buffer.sampleRate);
    const to = Math.round((video.trimEnd / 1000) * buffer.sampleRate);
    const measured = audioFeatures(mono.subarray(from, to), buffer.sampleRate, step);
    energy = measured.energy.slice(0, steps);
    voice = measured.voice.slice(0, steps);
  } catch {
    // Video sin sonido: solo cuenta la imagen.
  }
  onProgress(0.1);

  // Imagen: un fotograma pequeño cada paso.
  const url = URL.createObjectURL(blob);
  const element = document.createElement('video');
  element.muted = true;
  element.preload = 'auto';
  element.playsInline = true;
  element.src = url;
  const sceneDiff: number[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      element.onloadeddata = () => resolve();
      element.onerror = () => reject(new NoxaraError('video-unreadable'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new NoxaraError('export-failed');
    let previous: Float32Array | null = null;
    for (let index = 0; index < steps; index += 1) {
      if (signal.aborted) throw new NoxaraError('export-cancelled');
      await seek(element, (video.trimStart + index * step) / 1000, signal);
      context.drawImage(element, 0, 0, SAMPLE_W, SAMPLE_H);
      const histogram = colorHistogram(context.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data);
      sceneDiff.push(previous ? histogramDistance(previous, histogram) : 0);
      previous = histogram;
      onProgress(0.1 + (0.9 * (index + 1)) / steps);
    }
  } finally {
    element.removeAttribute('src');
    element.load();
    URL.revokeObjectURL(url);
  }

  // Frases de los subtítulos que caen en el clip (en ms del recorte).
  const rate = speedOf(video);
  const start = clipStart(video);
  const phrases = subtitleCues(page)
    .filter((cue) => cue.text.trim() !== '')
    .map((cue) => ({ start: (cue.start - start) * rate, end: (cue.end - start) * rate, text: cue.text }))
    .filter((cue) => cue.end > 0 && cue.start < duration && cue.end <= pageDuration(page) * rate + duration);
  return { duration, step, sceneDiff, energy, voice, phrases };
}
