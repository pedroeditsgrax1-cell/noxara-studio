// Imágenes arrastradas desde otra página web (versión 1.2.2). El navegador no siempre entrega el
// archivo: a veces solo la dirección de la imagen. Entonces se descarga (en la app de escritorio,
// sin las restricciones del navegador). Si la página no lo permite, se explica qué hacer.

export interface DroppedData {
  files: File[];
  urls: string[];
}

const MAX_URLS = 10;

/** ¿Trae algo que podría ser una imagen? (para resaltar la zona al arrastrar). */
export function dragHasImage(types: readonly string[]): boolean {
  return types.includes('Files') || types.includes('text/uri-list') || types.includes('text/html');
}

function isUsableUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || /^data:image\//i.test(value);
}

/** Direcciones de imágenes dentro de un pedazo de HTML (lo que manda el navegador al arrastrar una foto). */
export function imageUrlsFromHtml(html: string, base?: string): string[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const found: string[] = [];
  for (const image of doc.querySelectorAll('img')) {
    // srcset: la versión más grande suele ser la última.
    const srcset = image.getAttribute('srcset');
    const largest = srcset?.split(',').map((part) => part.trim().split(/\s+/)[0] ?? '').filter(Boolean).pop();
    const src = largest || image.getAttribute('src') || '';
    try {
      const absolute = new URL(src, base).href;
      if (isUsableUrl(absolute)) found.push(absolute);
    } catch {
      // Dirección rota: se ignora.
    }
  }
  return found;
}

/** Lista de direcciones de text/uri-list (sin comentarios). */
export function urlsFromUriList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && isUsableUrl(line));
}

/**
 * Lee lo arrastrado en el mismo momento del evento (después ya no se puede). Prefiere los
 * archivos; si no hay, las imágenes del HTML; si no, las direcciones sueltas.
 */
/** Arrastrar una foto de la Biblioteca al lienzo (versión 1.2.2). */
export const ASSET_DRAG_TYPE = 'application/x-noxara-asset';

export function readDrop(transfer: DataTransfer): DroppedData {
  const files = [...transfer.files];
  if (files.length > 0) return { files, urls: [] };
  const fromHtml = imageUrlsFromHtml(transfer.getData('text/html'));
  const fromList = urlsFromUriList(transfer.getData('text/uri-list'));
  const fromText = urlsFromUriList(transfer.getData('text/plain'));
  const urls = [...new Set(fromHtml.length > 0 ? fromHtml : fromList.length > 0 ? fromList : fromText)].slice(0, MAX_URLS);
  return { files: [], urls };
}

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
};

/** Nombre de archivo a partir de la dirección: «gato.jpg», o «imagen.png» si no dice nada útil. */
export function fileNameForUrl(url: string, type: string): string {
  const extension = EXTENSIONS[type] ?? 'png';
  let base = 'imagen';
  if (!url.startsWith('data:')) {
    try {
      const last = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
      const clean = last.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').trim().slice(0, 60);
      if (clean !== '') base = clean;
    } catch {
      // Se queda «imagen».
    }
  }
  return `${base}.${extension}`;
}

interface DesktopDownload {
  bytes: Uint8Array;
  type: string;
}

function desktopDownloader(): ((url: string) => Promise<DesktopDownload>) | null {
  const bridge = window.noxaraEscritorio;
  return bridge && typeof bridge.descargarImagen === 'function' ? (url) => bridge.descargarImagen!(url) : null;
}

async function download(url: string): Promise<File | null> {
  try {
    if (url.startsWith('data:image/')) {
      const blob = await (await fetch(url)).blob();
      return new File([blob], fileNameForUrl(url, blob.type), { type: blob.type });
    }
    const desktop = desktopDownloader();
    if (desktop) {
      const result = await desktop(url);
      return new File([new Uint8Array(result.bytes)], fileNameForUrl(url, result.type), { type: result.type });
    }
    const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
    const type = (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    if (!response.ok || !type.startsWith('image/')) return null;
    const blob = await response.blob();
    return new File([blob], fileNameForUrl(url, type), { type });
  } catch {
    // CORS o sin conexión: la página no deja leer la imagen desde aquí.
    return null;
  }
}

/** Archivos listos para importar, y cuántas direcciones no se pudieron descargar. */
export async function resolveDrop(data: DroppedData): Promise<{ files: File[]; failed: number }> {
  if (data.files.length > 0) return { files: data.files, failed: 0 };
  const downloaded = await Promise.all(data.urls.map(download));
  const files = downloaded.filter((file): file is File => file !== null);
  return { files, failed: data.urls.length - files.length };
}

export const DROP_BLOCKED_MESSAGE =
  'Esa página no deja copiar la imagen arrastrándola. Haz clic derecho sobre ella → «Copiar imagen» y pégala aquí con Ctrl+V, ' +
  'o guárdala en tu computadora y arrástrala desde la carpeta.';
