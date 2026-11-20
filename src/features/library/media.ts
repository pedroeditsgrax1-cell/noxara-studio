// Vídeo y audio que importa la persona (Etapa 9): se reconoce el contenedor por su contenido y
// se comprueba que el navegador lo reproduce de verdad antes de guardarlo.
import { MAX_AUDIO_BYTES, MAX_VIDEO_BYTES, sniffMedia, type MediaFamily, type MediaMime } from '../../core/assets/types';
import { NoxaraError } from '../../core/errors';
import { newId } from '../../core/ids';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';

const PROBE_TIMEOUT_MS = 15000;
export const MEDIA_FILE = /\.(?:mp4|m4v|webm|mov|mp3|wav|ogg|oga|opus|m4a|aac)$/i;

export interface MediaProbe {
  /** Milisegundos. */
  duration: number;
  width: number;
  height: number;
}

/** Abre el archivo con un <video> (también sirve para audio) y lee su duración y su imagen. */
export function probeMedia(blob: Blob): Promise<MediaProbe> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const finish = (done: () => void) => {
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      done();
    };
    const timer = window.setTimeout(() => finish(() => reject(new NoxaraError('media-damaged'))), PROBE_TIMEOUT_MS);
    video.onloadedmetadata = () => {
      const seconds = video.duration;
      // Se leen antes de soltar el <video>: al soltarlo, ancho y alto vuelven a 0.
      const width = video.videoWidth;
      const height = video.videoHeight;
      // Algunos WebM grabados no dicen su duración hasta leerlos enteros.
      if (!Number.isFinite(seconds)) {
        video.currentTime = Number.MAX_SAFE_INTEGER;
        video.ontimeupdate = () => {
          video.ontimeupdate = null;
          const measured = video.duration;
          finish(() =>
            Number.isFinite(measured) && measured > 0
              ? resolve({ duration: Math.round(measured * 1000), width, height })
              : reject(new NoxaraError('media-damaged')),
          );
        };
        return;
      }
      finish(() => resolve({ duration: Math.round(seconds * 1000), width, height }));
    };
    video.onerror = () => finish(() => reject(new NoxaraError('media-damaged')));
    video.src = url;
  });
}

function mimeFor(family: MediaFamily, hasPicture: boolean): MediaMime {
  switch (family) {
    case 'mp4':
      return hasPicture ? 'video/mp4' : 'audio/mp4';
    case 'webm':
      return 'video/webm';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
  }
}

/** Convierte un archivo de vídeo o audio en un recurso validado, o `null` si no es multimedia. */
export async function prepareMedia(file: File, bytes: Uint8Array): Promise<AssetRecord | null> {
  const family = sniffMedia(bytes);
  if (!family) return null;
  const audioOnly = family === 'mp3' || family === 'wav' || family === 'ogg';
  if (file.size > (audioOnly ? MAX_AUDIO_BYTES : MAX_VIDEO_BYTES)) throw new NoxaraError(audioOnly ? 'audio-too-large' : 'video-too-large');
  const probe = await probeMedia(new Blob([new Uint8Array(bytes)]));
  const hasPicture = probe.width > 0 && probe.height > 0;
  if (family === 'webm' && !hasPicture) throw new NoxaraError('video-no-track');
  const type = mimeFor(family, hasPicture);
  if (type === 'audio/mp4' && file.size > MAX_AUDIO_BYTES) throw new NoxaraError('audio-too-large');
  if (probe.duration <= 0) throw new NoxaraError('media-damaged');
  const blob = new Blob([new Uint8Array(bytes)], { type });
  const video = type.startsWith('video/');
  return {
    id: newId(),
    name: fitName(file.name.replace(/\.[^.]+$/, ''), t.library.importedAssetName),
    type,
    category: video ? 'video' : 'audio',
    size: blob.size,
    width: video ? probe.width : null,
    height: video ? probe.height : null,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob,
    duration: probe.duration,
  };
}
