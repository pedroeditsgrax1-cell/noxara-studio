// Medidas y ajustes de la exportación de vídeo (MP4) y GIF. Puro.

export const VIDEO_RESOLUTIONS = ['real', '1080', '720'] as const;
export type VideoResolution = (typeof VIDEO_RESOLUTIONS)[number];
export const VIDEO_FPS = [24, 30, 60] as const;
export type VideoFps = (typeof VIDEO_FPS)[number];
export const VIDEO_QUALITIES = ['high', 'medium', 'low'] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

/** H.264 en los navegadores: hasta 4096 por lado y unos 8,9 megapíxeles (nivel 5.1). */
export const MAX_VIDEO_SIDE = 4096;
export const MAX_VIDEO_PIXELS = 8_912_896;

export interface VideoSize {
  width: number;
  height: number;
  /** Escala sobre el tamaño del documento. */
  scale: number;
  /** Se redujo por los límites del códec. */
  capped: boolean;
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/**
 * Tamaño del vídeo. «1080» y «720» son el lado corto (como 1920 × 1080 en horizontal o
 * 1080 × 1920 en vertical); «real», el tamaño del diseño. Los lados son pares (lo pide H.264).
 */
export function videoSize(doc: { width: number; height: number }, resolution: VideoResolution): VideoSize {
  const short = Math.min(doc.width, doc.height);
  let scale = resolution === 'real' ? 1 : Number(resolution) / short;
  let capped = false;
  const longest = Math.max(doc.width, doc.height) * scale;
  if (longest > MAX_VIDEO_SIDE) {
    scale *= MAX_VIDEO_SIDE / longest;
    capped = true;
  }
  if (doc.width * doc.height * scale * scale > MAX_VIDEO_PIXELS) {
    scale = Math.sqrt(MAX_VIDEO_PIXELS / (doc.width * doc.height));
    capped = true;
  }
  const width = even(doc.width * scale);
  const height = even(doc.height * scale);
  return { width: Math.min(width, MAX_VIDEO_SIDE), height: Math.min(height, MAX_VIDEO_SIDE), scale, capped };
}

/** Bits por píxel y fotograma: alta, media y baja. */
const BITS_PER_PIXEL: Record<VideoQuality, number> = { high: 0.2, medium: 0.1, low: 0.05 };
const MAX_BITRATE = 50_000_000;

export function videoBitrate(width: number, height: number, fps: number, quality: VideoQuality): number {
  return Math.round(Math.min(MAX_BITRATE, Math.max(500_000, width * height * fps * BITS_PER_PIXEL[quality])));
}

/** Niveles de H.264: macrobloques por fotograma y por segundo que admite cada uno. */
const AVC_LEVELS: readonly { level: number; frame: number; rate: number }[] = [
  { level: 30, frame: 1620, rate: 40500 },
  { level: 31, frame: 3600, rate: 108000 },
  { level: 32, frame: 5120, rate: 216000 },
  { level: 40, frame: 8192, rate: 245760 },
  { level: 42, frame: 8704, rate: 522240 },
  { level: 50, frame: 22080, rate: 589824 },
  { level: 51, frame: 36864, rate: 983040 },
  { level: 52, frame: 36864, rate: 2073600 },
];

/**
 * Código del códec H.264 con el nivel justo para el tamaño y los fps. Perfil High; o Constrained
 * Baseline (`baseline`), que no admite fotogramas B: se usa si el codificador del navegador
 * (Firefox) entrega los fotogramas reordenados, que el empaquetador MP4 no acepta (bloque 6).
 */
export function avcCodec(width: number, height: number, fps: number, baseline = false): string {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const fit = AVC_LEVELS.find((entry) => blocks <= entry.frame && blocks * fps <= entry.rate) ?? AVC_LEVELS[AVC_LEVELS.length - 1];
  return `avc1.${baseline ? '42E0' : '6400'}${(fit?.level ?? 52).toString(16).padStart(2, '0')}`;
}

/** ¿Llegaron los fotogramas codificados fuera de orden (marcas de tiempo que retroceden)? */
export function outOfOrder(timestamps: readonly number[]): boolean {
  return timestamps.some((value, index) => index > 0 && value < (timestamps[index - 1] as number));
}

/**
 * ¿Hay que pedir el codificador H.264 por software? Algunos codificadores por hardware (medido
 * con una Intel UHD 630) rellenan hasta múltiplos de 16 y esa franja se cuela en la última fila
 * o columna visible: una línea gris de 1 px (Etapa 10). El de software recorta bien. Con lados
 * múltiplos de 16 no hay relleno y el hardware, más rápido, va limpio.
 */
export function needsSoftwareEncoder(width: number, height: number): boolean {
  return width % 16 !== 0 || height % 16 !== 0;
}

// ---- WebM (Etapa 10) ----

export const VIDEO_CONTAINERS = ['mp4', 'webm'] as const;
export type VideoContainer = (typeof VIDEO_CONTAINERS)[number];

export type WebmVideoCodec = 'vp9' | 'av1' | 'vp8';

export interface WebmCandidate {
  name: WebmVideoCodec;
  /** Código del códec para WebCodecs. */
  codec: string;
  /** Nombre del códec dentro del WebM (Matroska). */
  muxer: 'V_VP9' | 'V_AV1' | 'V_VP8';
}

/**
 * Códecs de video para WebM, del preferido al último recurso: VP9 (lo reproducen casi todos los
 * navegadores), AV1 (más ligero, pero no todos lo leen) y VP8. El nivel sube con el tamaño.
 */
export function webmCandidates(width: number, height: number): WebmCandidate[] {
  const pixels = width * height;
  const vp9Level = pixels <= 983_040 ? '31' : pixels <= 2_228_224 ? '41' : '51';
  const av1Level = pixels <= 2_228_224 ? '08' : '12';
  return [
    { name: 'vp9', codec: `vp09.00.${vp9Level}.08`, muxer: 'V_VP9' },
    { name: 'av1', codec: `av01.0.${av1Level}M.08`, muxer: 'V_AV1' },
    { name: 'vp8', codec: 'vp8', muxer: 'V_VP8' },
  ];
}

/** Un fotograma clave cada 2 segundos: permite saltar por el vídeo sin pesar mucho más. */
export function keyframeInterval(fps: number): number {
  return Math.max(1, Math.round(fps * 2));
}

/** MB aproximados de un MP4 (vídeo + audio a 128 kb/s). */
export function estimateMp4Bytes(totalMs: number, bitrate: number, audio: boolean): number {
  return Math.round(((bitrate + (audio ? 128_000 : 0)) / 8) * (totalMs / 1000));
}

// ---- GIF ----

export const GIF_FPS = [10, 15, 20] as const;
export type GifFps = (typeof GIF_FPS)[number];
/** Ancho del lado largo: los GIF grandes pesan muchísimo. */
export const GIF_SIDES = [320, 480, 720] as const;
export type GifSide = (typeof GIF_SIDES)[number];

export function gifSize(doc: { width: number; height: number }, side: number): { width: number; height: number; scale: number } {
  const scale = Math.min(1, side / Math.max(doc.width, doc.height));
  return { width: Math.max(1, Math.round(doc.width * scale)), height: Math.max(1, Math.round(doc.height * scale)), scale };
}

/**
 * Esperas de cada fotograma en milisegundos. El GIF las guarda en centésimas: se reparten para
 * que la suma no se desvíe del tiempo real (a 15 fps alternan 70 y 60 ms).
 */
export function gifDelays(count: number, fps: number): number[] {
  const delays: number[] = [];
  const at = (index: number) => Math.round((index * 100) / fps) * 10;
  for (let index = 0; index < count; index += 1) delays.push(Math.max(10, at(index + 1) - at(index)));
  return delays;
}

/** Peso aproximado de un GIF: unos 0,35 bytes por píxel y fotograma con fotos y degradados. */
export function estimateGifBytes(width: number, height: number, frames: number): number {
  return Math.round(width * height * frames * 0.35);
}

/** A partir de aquí el diálogo avisa de que el GIF pesará mucho. */
export const GIF_HEAVY_BYTES = 15 * 1024 * 1024;
