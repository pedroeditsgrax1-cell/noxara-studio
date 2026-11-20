// Abrir la imagen con la que trabaja una herramienta de IA (quitar fondo, expandir): una foto del
// diseño (con lo eliminado ya quitado), una imagen de la biblioteca o un archivo de la computadora.
// Lo mismo que hace «Mejorar y ampliar», sin depender de su estado.
import { MAX_ASSET_BYTES, sniffImage } from '../../core/assets/types';
import { NoxaraError, type ErrorCode } from '../../core/errors';
import type { CropRect, RetouchFormat } from '../../core/photo/types';
import { ImagingClient } from '../../imaging/client';
import { t } from '../../i18n/es-MX';
import { getAsset } from '../../storage/assets';

export type ImageOrigin =
  | { kind: 'photo'; assetId: string; patch: { assetId: string; rect: CropRect; format: RetouchFormat } | null }
  | { kind: 'asset'; assetId: string }
  | { kind: 'file' };

export interface ImageSource {
  origin: ImageOrigin;
  name: string;
  /** Lo que se procesa: el archivo original o, con objetos eliminados, el original con ellos quitados. */
  blob: Blob;
  width: number;
  height: number;
}

/** Original más grande que se acepta leer entero (el mismo que en «Mejorar y ampliar»). */
export const MAX_SOURCE_PIXELS = 40_000_000;

export async function measure(blob: Blob): Promise<{ width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new NoxaraError('asset-damaged');
  }
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

async function assetBlob(id: string): Promise<{ blob: Blob; name: string }> {
  const asset = await getAsset(id);
  if (!asset) throw new NoxaraError('noxara-missing-asset');
  return { blob: asset.blob, name: asset.name };
}

/** Compone el parche de objetos eliminados sobre el original (en un Worker que se cierra al terminar). */
async function withPatch(original: Blob, patch: { blob: Blob; rect: CropRect; format: RetouchFormat }): Promise<Blob> {
  const client = new ImagingClient();
  try {
    return (await client.compose({ source: original, patch }).promise).blob;
  } finally {
    client.dispose();
  }
}

/** Lee y comprueba la imagen. `svgError` es el aviso propio de cada herramienta para los SVG. */
export async function loadImageSource(origin: ImageOrigin, svgError: ErrorCode, file?: File): Promise<ImageSource> {
  let original: Blob;
  let name: string;
  let patch: { blob: Blob; rect: CropRect; format: RetouchFormat } | null = null;
  if (origin.kind === 'file') {
    if (!file) throw new NoxaraError('asset-unsupported');
    if (file.size > MAX_ASSET_BYTES) throw new NoxaraError('asset-too-large');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw new NoxaraError('asset-unsupported');
    original = new Blob([bytes], { type });
    name = file.name.replace(/\.[^.]+$/, '') || t.library.importedAssetName;
  } else {
    const found = await assetBlob(origin.assetId);
    original = found.blob;
    name = found.name;
    if (origin.kind === 'photo' && origin.patch) {
      const patchBlob = await assetBlob(origin.patch.assetId);
      patch = { blob: patchBlob.blob, rect: origin.patch.rect, format: origin.patch.format };
    }
  }
  if (original.type === 'image/svg+xml') throw new NoxaraError(svgError);
  const size = await measure(original);
  if (size.width * size.height > MAX_SOURCE_PIXELS) throw new NoxaraError('upscale-source-too-large');
  const blob = patch ? await withPatch(original, patch) : original;
  return { origin, name, blob, ...size };
}

export function errorText(error: unknown, fallback: ErrorCode): string {
  return error instanceof NoxaraError ? t.errors[error.code] : t.errors[fallback];
}
