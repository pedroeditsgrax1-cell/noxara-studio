// Miniaturas con imágenes reales, reducidas a 480 px como máximo. El guardado corre muchas
// veces con la misma foto, así que cada recurso se reduce una sola vez por sesión.
// Una foto editada se procesa a ese tamaño con el mismo código que el lienzo y el PNG.
import { assetIdFromRef, pageImageUses, type ImageUse, type NoxaraDocument, type Page } from '../../core/document/model';
import { imageKey, sourceSideFor } from '../../core/photo/keys';
import { effectiveEdit, eraseOf, retouchFormat, retouchOf, type PhotoEdit } from '../../core/photo/types';
import { renderPageSvg } from '../../core/preview/svg';
import { grayKey, ImagingClient, PATCH_SIDE, patchKey } from '../../imaging/client';
import { getAssets } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';

export const THUMB_SIZE = 480;
const MAX_CACHED = 48;
const MAX_INLINE_SVG_BYTES = 256 * 1024;
const EDIT_SOURCE_CAP = 1536;
/** El Worker de miniaturas se cierra si no se usa en este tiempo. */
const IDLE_MS = 15_000;

const shrunk = new Map<string, string>();
const ratios = new Map<string, number>();

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  // createImageBitmap decodifica fuera del hilo principal.
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob);
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toWebp(image: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(1, THUMB_SIZE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/webp', 0.8);
  canvas.width = 0;
  return url;
}

async function shrinkAsset(asset: AssetRecord): Promise<string> {
  if (asset.type === 'image/svg+xml') {
    return asset.size <= MAX_INLINE_SVG_BYTES ? blobToDataUrl(asset.blob) : '';
  }
  const image = await decode(asset.blob);
  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const href = toWebp(image, width, height);
  if (!(image instanceof HTMLImageElement)) image.close();
  return href;
}

let client: ImagingClient | null = null;
let idleTimer = 0;

function thumbClient(): ImagingClient {
  window.clearTimeout(idleTimer);
  client ??= new ImagingClient();
  idleTimer = window.setTimeout(() => {
    client?.dispose();
    client = null;
  }, IDLE_MS);
  return client;
}

/** Foto editada reducida a miniatura. Si algo falla, la miniatura se queda sin ella. */
async function shrinkEdited(asset: AssetRecord, mask: AssetRecord | null, patch: AssetRecord | null, erase: AssetRecord | null, edit: PhotoEdit): Promise<{ href: string; ratio: number }> {
  const imaging = thumbClient();
  const side = sourceSideFor(edit, THUMB_SIZE, EDIT_SOURCE_CAP);
  const source = `s:${asset.id}:${side}`;
  await imaging.load(source, asset.blob, side);
  const maskKey = mask ? `m:${mask.id}` : null;
  if (mask && maskKey) await imaging.load(maskKey, mask.blob, 1024, true);
  const retouch = retouchOf(edit);
  const patchRef = patch && retouch ? { key: patchKey(patch.id), rect: retouch.rect, format: retouchFormat(retouch) } : null;
  if (patch && patchRef) await imaging.load(patchRef.key, patch.blob, PATCH_SIDE);
  const eraseKey = erase ? grayKey(erase.id) : null;
  if (erase && eraseKey) await imaging.load(eraseKey, erase.blob, 1024, true);
  const result = await imaging.process({ source, mask: maskKey, erase: eraseKey, patch: patchRef, edit, maxSide: THUMB_SIZE }).promise;
  try {
    return { href: toWebp(result.bitmap, result.width, result.height), ratio: result.width / result.height };
  } finally {
    result.bitmap.close();
  }
}

function remember(id: string, href: string): void {
  shrunk.set(id, href);
  if (shrunk.size > MAX_CACHED) {
    const oldest = shrunk.keys().next().value;
    if (oldest !== undefined) shrunk.delete(oldest);
  }
}

function needsAsset(use: ImageUse): string[] {
  const id = assetIdFromRef(use.src);
  const maskId = use.edit?.mask ? assetIdFromRef(use.edit.mask.src) : null;
  const patchId = use.edit?.retouch ? assetIdFromRef(use.edit.retouch.src) : null;
  const eraseId = use.edit?.erase ? assetIdFromRef(use.edit.erase.src) : null;
  const edited = effectiveEdit(use.edit) !== null;
  return [id, edited ? maskId : null, edited ? patchId : null, edited ? eraseId : null].filter((value): value is string => value !== null);
}

/** Imágenes reducidas de una página, por clave de imagen. Si una no se puede leer, se queda sin ella. */
export async function pageAssetHrefs(page: Page): Promise<Map<string, string>> {
  const hrefs = new Map<string, string>();
  const missing = new Map<string, ImageUse>();
  for (const use of pageImageUses(page)) {
    const key = imageKey(use.src, use.edit);
    const known = shrunk.get(key);
    if (known) hrefs.set(key, known);
    else missing.set(key, use);
  }
  if (missing.size === 0) return hrefs;
  const assets = new Map((await getAssets([...new Set([...missing.values()].flatMap(needsAsset))])).map((asset) => [asset.id, asset]));
  // De una en una: una página con muchas fotos no debe decodificarlas todas a la vez.
  for (const [key, use] of missing) {
    const asset = assets.get(assetIdFromRef(use.src) ?? '');
    if (!asset) continue;
    const edit = effectiveEdit(use.edit);
    let href = '';
    if (edit) {
      const maskId = edit.mask ? assetIdFromRef(edit.mask.src) : null;
      const mask = maskId ? (assets.get(maskId) ?? null) : null;
      if (maskId && !mask) continue;
      const retouch = retouchOf(edit);
      const patchId = retouch ? assetIdFromRef(retouch.src) : null;
      const patch = patchId ? (assets.get(patchId) ?? null) : null;
      if (patchId && !patch) continue;
      const erased = eraseOf(edit);
      const eraseId = erased ? assetIdFromRef(erased.src) : null;
      const erase = eraseId ? (assets.get(eraseId) ?? null) : null;
      if (eraseId && !erase) continue;
      const done = await shrinkEdited(asset, mask, patch, erase, edit).catch(() => null);
      if (done) {
        href = done.href;
        ratios.set(key, done.ratio);
      }
    } else {
      href = await shrinkAsset(asset).catch(() => '');
      if (asset.width && asset.height) ratios.set(key, asset.width / asset.height);
    }
    if (href) {
      remember(key, href);
      hrefs.set(key, href);
    }
  }
  return hrefs;
}

/** Miniatura de la primera página para guardar en los metadatos. */
export async function buildThumbnail(doc: NoxaraDocument): Promise<string> {
  const page = doc.pages[0];
  if (!page) return '';
  return renderPageSvg(doc, page, { maxSize: THUMB_SIZE, assetHrefs: await pageAssetHrefs(page), assetRatios: ratios });
}
