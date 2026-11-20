// Convierte un archivo elegido por la persona en un recurso validado.
import { MAX_ASSET_BYTES, defaultCategory, sniffFont, sniffImage, sniffMedia } from '../../core/assets/types';
import { MEDIA_FILE, prepareMedia } from './media';
import { NoxaraError } from '../../core/errors';
import { fontHash, inspectFont } from '../../core/fonts/inspect';
import { fontDecodes } from '../../fonts/registry';
import { newId } from '../../core/ids';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';

interface Dimensions {
  width: number | null;
  height: number | null;
}

/** Decodifica la imagen con <img>, que nunca ejecuta el contenido de un SVG. */
function measure(blob: Blob): Promise<Dimensions> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth || null, height: image.naturalHeight || null });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new NoxaraError('asset-damaged'));
    };
    image.src = url;
  });
}

const FONT_FILE = /\.(?:ttf|otf|woff2?)$/i;

/** Una fuente se revisa por dentro y se decodifica de verdad antes de aceptarla. */
async function prepareFont(file: File, bytes: Uint8Array): Promise<AssetRecord> {
  const info = inspectFont(bytes);
  if (!(await fontDecodes(bytes))) throw new NoxaraError('font-damaged');
  const blob = new Blob([new Uint8Array(bytes)], { type: info.mime });
  return {
    id: newId(),
    name: fitName(info.name ?? file.name.replace(/\.[^.]+$/, ''), t.library.importedAssetName),
    type: info.mime,
    category: 'font',
    size: blob.size,
    width: null,
    height: null,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob,
    hash: await fontHash(bytes),
    embeddable: info.embeddable,
  };
}

export async function prepareAsset(file: File): Promise<AssetRecord> {
  // Vídeo y audio tienen sus propios límites (Etapa 9): se reconocen por los primeros bytes.
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (sniffMedia(head)) {
    const media = await prepareMedia(file, new Uint8Array(await file.arrayBuffer()));
    if (media) return media;
  }
  if (file.size > MAX_ASSET_BYTES) throw new NoxaraError(MEDIA_FILE.test(file.name) ? 'media-unsupported' : 'asset-too-large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (FONT_FILE.test(file.name) || sniffFont(bytes)) return prepareFont(file, bytes);
  const type = sniffImage(bytes);
  if (!type) throw new NoxaraError(MEDIA_FILE.test(file.name) ? 'media-unsupported' : 'asset-unsupported');
  // El tipo se fija según el contenido real, no según la extensión.
  const blob = new Blob([bytes], { type });
  const { width, height } = await measure(blob);
  return {
    id: newId(),
    name: fitName(file.name.replace(/\.[^.]+$/, ''), t.library.importedAssetName),
    type,
    category: defaultCategory(type),
    size: blob.size,
    width,
    height,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob,
  };
}
