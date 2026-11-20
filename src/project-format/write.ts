// Escritura de archivos .noxara.
import { strToU8, zipSync, type Zippable } from 'fflate';
import { APP_VERSION } from '../core/app-info';
import { extensionForMime, isFontMime } from '../core/assets/types';
import { collectFontIds, collectImageIds, collectMediaIds, type NoxaraDocument } from '../core/document/model';
import { NoxaraError } from '../core/errors';
import { getAssets } from '../storage/assets';
import { getDocument } from '../storage/projects';
import type { AssetRecord } from '../storage/types';
import {
  DOCUMENT_PATH,
  MANIFEST_PATH,
  NOXARA_FORMAT,
  NOXARA_MIME,
  NOXARA_VERSION,
  noxaraFileName,
  type NoxaraManifest,
} from './format';

/** Empaqueta un documento con sus recursos. Las imágenes ya vienen comprimidas. */
export async function packNoxara(doc: NoxaraDocument, assets: readonly AssetRecord[]): Promise<Uint8Array> {
  const manifest: NoxaraManifest = {
    format: NOXARA_FORMAT,
    version: NOXARA_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    name: doc.name,
    fonts: assets.filter((asset) => isFontMime(asset.type)).map((asset) => ({ id: asset.id, name: asset.name })),
  };
  const files: Zippable = {
    [MANIFEST_PATH]: [strToU8(JSON.stringify(manifest)), { level: 6 }],
    [DOCUMENT_PATH]: [strToU8(JSON.stringify(doc)), { level: 6 }],
  };
  for (const asset of assets) {
    const ext = extensionForMime(asset.type);
    if (!ext) throw new NoxaraError('noxara-damaged');
    const bytes = new Uint8Array(await asset.blob.arrayBuffer());
    files[`assets/${asset.id}.${ext}`] = [bytes, { level: 0 }];
  }
  return zipSync(files);
}

export interface ExportedProject {
  blob: Blob;
  fileName: string;
  /** Fuentes que no viajan porque su archivo prohíbe incrustarlas. */
  omittedFonts: string[];
}

/** Prepara el archivo de un proyecto guardado, solo con los recursos que usa. */
export async function exportProject(id: string): Promise<ExportedProject> {
  const doc = await getDocument(id);
  if (!doc) throw new NoxaraError('not-found');
  // Imágenes, vídeos y audio viajan siempre (Etapa 9): sin ellos el diseño no se ve igual.
  const imageIds = [...new Set([...collectImageIds(doc), ...collectMediaIds(doc)])];
  const images = await getAssets(imageIds);
  if (images.length !== imageIds.length) throw new NoxaraError('noxara-missing-asset');
  // Sin una fuente el proyecto sigue abriéndose con la de respaldo: no es motivo de error.
  const fonts = await getAssets(collectFontIds(doc));
  const packed = fonts.filter((font) => font.embeddable !== false);
  const bytes = new Uint8Array(await packNoxara(doc, [...images, ...packed]));
  return {
    blob: new Blob([bytes], { type: NOXARA_MIME }),
    fileName: noxaraFileName(doc.name),
    omittedFonts: fonts.filter((font) => font.embeddable === false).map((font) => font.name),
  };
}
