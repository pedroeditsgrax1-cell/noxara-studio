// Tipos de archivo admitidos como recurso y su reconocimiento por contenido.
export const ASSET_MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
} as const;

export const FONT_MIME_BY_EXT = {
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
} as const;

/** Vídeo y audio (Etapa 9). Un MP4 sin imagen es audio (`m4a`). */
export const MEDIA_MIME_BY_EXT = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
} as const;

const ALL_MIME_BY_EXT = { ...ASSET_MIME_BY_EXT, ...FONT_MIME_BY_EXT, ...MEDIA_MIME_BY_EXT };

export type ImageExt = keyof typeof ASSET_MIME_BY_EXT;
export type FontExt = keyof typeof FONT_MIME_BY_EXT;
export type MediaExt = keyof typeof MEDIA_MIME_BY_EXT;
export type AssetExt = ImageExt | FontExt | MediaExt;
export type ImageMime = (typeof ASSET_MIME_BY_EXT)[ImageExt];
export type FontMime = (typeof FONT_MIME_BY_EXT)[FontExt];
export type MediaMime = (typeof MEDIA_MIME_BY_EXT)[MediaExt];
export type VideoMime = Extract<MediaMime, `video/${string}`>;
export type AudioMime = Extract<MediaMime, `audio/${string}`>;
export type AssetMime = ImageMime | FontMime | MediaMime;

export const MAX_ASSET_BYTES = 50 * 1024 * 1024;
export const MAX_FONT_BYTES = 20 * 1024 * 1024;
/**
 * Vídeo y audio viven en el navegador y viajan dentro del .noxara (que admite 512 MB en total):
 * los límites dejan sitio para varios por proyecto sin llenar la memoria al empaquetar.
 */
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 40 * 1024 * 1024;

export const ASSET_CATEGORIES = ['photo', 'illustration', 'icon', 'texture', 'logo', 'other', 'font', 'video', 'audio'] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

/** Categorías que elige la persona para una imagen; fuentes, vídeos y audios van en la suya. */
export const IMAGE_CATEGORIES = ASSET_CATEGORIES.filter((category) => category !== 'font' && category !== 'video' && category !== 'audio');

export function isFontMime(mime: string): mime is FontMime {
  return mime.startsWith('font/');
}

export function isVideoMime(mime: string): mime is VideoMime {
  return mime.startsWith('video/');
}

export function isAudioMime(mime: string): mime is AudioMime {
  return mime.startsWith('audio/');
}

export function isMediaMime(mime: string): mime is MediaMime {
  return isVideoMime(mime) || isAudioMime(mime);
}

/** Imagen (no fuente, ni vídeo, ni audio). */
export function isImageMime(mime: string): mime is ImageMime {
  return mime.startsWith('image/');
}

export function maxBytesFor(mime: AssetMime): number {
  if (isVideoMime(mime)) return MAX_VIDEO_BYTES;
  if (isAudioMime(mime)) return MAX_AUDIO_BYTES;
  return isFontMime(mime) ? MAX_FONT_BYTES : MAX_ASSET_BYTES;
}

export type MediaFamily = 'mp4' | 'webm' | 'mp3' | 'wav' | 'ogg';

const IMAGE_BRANDS = new Set(['avif', 'avis', 'heic', 'heix', 'hevc', 'mif1', 'msf1']);

/** Familia del contenedor de un archivo de vídeo o audio, mirando su contenido. */
export function sniffMedia(bytes: Uint8Array): MediaFamily | null {
  if (startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) {
    // AVIF y HEIC también son «ftyp», pero son imágenes.
    const brand = String.fromCharCode(...bytes.subarray(8, 12));
    return IMAGE_BRANDS.has(brand) ? null : 'mp4';
  }
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'webm';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x41, 0x56, 0x45], 8)) return 'wav';
  if (startsWith(bytes, [0x4f, 0x67, 0x67, 0x53])) return 'ogg';
  if (startsWith(bytes, [0x49, 0x44, 0x33])) return 'mp3';
  // Sin etiqueta ID3, un MP3 empieza por la marca de sincronía de un cuadro (11 bits a 1).
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0 && ((bytes[1] ?? 0) & 0x06) !== 0) return 'mp3';
  return null;
}

/** ¿Encaja el contenido con el tipo declarado? (un MP4 puede ser vídeo o audio). */
export function mediaMatches(family: MediaFamily | null, mime: MediaMime): boolean {
  switch (family) {
    case 'mp4':
      return mime === 'video/mp4' || mime === 'audio/mp4';
    case 'webm':
      return mime === 'video/webm';
    case 'mp3':
      return mime === 'audio/mpeg';
    case 'wav':
      return mime === 'audio/wav';
    case 'ogg':
      return mime === 'audio/ogg';
    default:
      return false;
  }
}

export function mimeForExtension(ext: AssetExt): AssetMime {
  return ALL_MIME_BY_EXT[ext];
}

export function extensionForMime(mime: string): AssetExt | null {
  const entry = Object.entries(ALL_MIME_BY_EXT).find(([, value]) => value === mime);
  return entry ? (entry[0] as AssetExt) : null;
}

/** Categoría inicial según el tipo; la persona puede cambiarla. */
export function defaultCategory(mime: AssetMime): AssetCategory {
  if (isFontMime(mime)) return 'font';
  if (isVideoMime(mime)) return 'video';
  if (isAudioMime(mime)) return 'audio';
  if (mime === 'image/svg+xml') return 'illustration';
  if (mime === 'image/png') return 'illustration';
  return mime === 'image/gif' ? 'other' : 'photo';
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.subarray(0, 64 * 1024)).replace(/^﻿/, '').trimStart();
  return head.startsWith('<') && /<svg[\s>]/i.test(head);
}

/** Reconoce el tipo real mirando el contenido, no la extensión. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return looksLikeSvg(bytes) ? 'image/svg+xml' : null;
}

/** Reconoce una fuente por su firma. Comprobarla a fondo es trabajo de `core/fonts/inspect`. */
export function sniffFont(bytes: Uint8Array): FontMime | null {
  if (startsWith(bytes, [0x77, 0x4f, 0x46, 0x32])) return 'font/woff2';
  if (startsWith(bytes, [0x77, 0x4f, 0x46, 0x46])) return 'font/woff';
  if (startsWith(bytes, [0x4f, 0x54, 0x54, 0x4f])) return 'font/otf';
  if (startsWith(bytes, [0x00, 0x01, 0x00, 0x00]) || startsWith(bytes, [0x74, 0x72, 0x75, 0x65])) return 'font/ttf';
  return null;
}
