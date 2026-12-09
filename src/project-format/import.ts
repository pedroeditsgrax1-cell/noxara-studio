// Importación: valida todo en memoria y después guarda en una única transacción.
import { extensionForMime, isAudioMime, isFontMime, isVideoMime } from '../core/assets/types';
import { cloneDocument } from '../core/document/create';
import {
  assetIdFromRef,
  assetRef,
  collectEraseIds,
  collectMaskIds,
  collectRetouchIds,
  fontAssetIdFrom,
  fontFamilyFor,
  walkObjects,
  type NoxaraDocument,
  type PageBackground,
  type PhotoEdit,
} from '../core/document/model';
import { fontHash, inspectFont } from '../core/fonts/inspect';
import { NoxaraError } from '../core/errors';
import { newId } from '../core/ids';
import { fitName } from '../core/names';
import { t } from '../i18n/es-MX';
import { findFontByHash } from '../storage/assets';
import { createProjectWithAssets } from '../storage/projects';
import type { AssetRecord, EditAssetRole, ProjectMeta } from '../storage/types';
import { MAX_NOXARA_BYTES } from './format';
import { parseNoxara, type ParsedAsset } from './read';

function imageRef(src: string, assetIds: ReadonlyMap<string, string>): string {
  const newAssetId = assetIds.get(assetIdFromRef(src) ?? '');
  if (!newAssetId) throw new NoxaraError('noxara-missing-asset');
  return assetRef(newAssetId);
}

/** La máscara y el parche de una foto también son recursos: cambian de id como las imágenes. */
function freshEdit(edit: PhotoEdit | null | undefined, assetIds: ReadonlyMap<string, string>): PhotoEdit | null {
  if (!edit) return null;
  return {
    ...edit,
    mask: edit.mask ? { ...edit.mask, src: imageRef(edit.mask.src, assetIds) } : null,
    retouch: edit.retouch ? { ...edit.retouch, src: imageRef(edit.retouch.src, assetIds) } : null,
    erase: edit.erase ? { src: imageRef(edit.erase.src, assetIds) } : null,
  };
}

function freshBackground(background: PageBackground, assetIds: ReadonlyMap<string, string>): PageBackground {
  return background.type === 'image'
    ? { ...background, src: imageRef(background.src, assetIds), edit: freshEdit(background.edit, assetIds) }
    : background;
}

/** Copia el documento con ids propios para no chocar con lo que ya exista. */
function withFreshIds(doc: NoxaraDocument, assetIds: ReadonlyMap<string, string>): NoxaraDocument {
  const copy = cloneDocument(doc, fitName(doc.name, t.projects.untitled));
  for (const page of copy.pages) {
    page.background = freshBackground(page.background, assetIds);
    walkObjects(page.objects, (object) => {
      if (object.type === 'image') {
        object.src = imageRef(object.src, assetIds);
        object.edit = freshEdit(object.edit, assetIds);
      }
      if (object.type === 'video') object.src = imageRef(object.src, assetIds);
      if (object.type === 'frame' && object.src) {
        object.src = imageRef(object.src, assetIds);
        object.edit = freshEdit(object.edit, assetIds);
      }
      if (object.type === 'text') {
        // Sin su archivo, el texto conserva la referencia y se ve con la fuente de respaldo.
        const fontId = assetIds.get(fontAssetIdFrom(object.fontFamily) ?? '');
        if (fontId) object.fontFamily = fontFamilyFor(fontId);
      }
    });
  }
  copy.audio = (copy.audio ?? []).map((clip) => ({ ...clip, id: newId(), src: imageRef(clip.src, assetIds) }));
  return copy;
}

function toRecord(asset: ParsedAsset, id: string, createdAt: number): AssetRecord {
  return {
    id,
    name: `${t.library.importedAssetName}.${extensionForMime(asset.type) ?? ''}`,
    type: asset.type,
    category: isVideoMime(asset.type) ? 'video' : isAudioMime(asset.type) ? 'audio' : 'other',
    size: asset.bytes.length,
    width: null,
    height: null,
    favorite: false,
    folderId: null,
    createdAt,
    origin: 'project',
    blob: new Blob([new Uint8Array(asset.bytes)], { type: asset.type }),
  };
}

/** Una fuente viaja para usarse: entra en la biblioteca con el nombre que traía. */
function fontRecord(asset: ParsedAsset, id: string, name: string, hash: string, createdAt: number): AssetRecord {
  const info = inspectFont(asset.bytes);
  return {
    ...toRecord(asset, id, createdAt),
    name: fitName(name, info.name ?? t.library.importedAssetName),
    category: 'font',
    origin: 'library',
    hash,
    embeddable: info.embeddable,
  };
}

/** `id`: restaurar una copia de seguridad conserva el id del proyecto (si ya no existe aquí). */
export async function importProjectBytes(bytes: Uint8Array, options: { id?: string } = {}): Promise<ProjectMeta> {
  const parsed = parseNoxara(bytes);
  const now = Date.now();
  const names = new Map((parsed.manifest.fonts ?? []).map((font) => [font.id, font.name]));
  const masks = new Set(collectMaskIds(parsed.document));
  const patches = new Set(collectRetouchIds(parsed.document));
  // La capa de lo borrado vive como una máscara (grises en el espacio del original).
  const erased = new Set(collectEraseIds(parsed.document));
  const assetIds = new Map<string, string>();
  const records: AssetRecord[] = [];
  const pendingEdits: { record: AssetRecord; role: EditAssetRole; name: string }[] = [];
  for (const asset of parsed.assets) {
    if (!isFontMime(asset.type)) {
      const id = newId();
      assetIds.set(asset.id, id);
      const record = toRecord(asset, id, now);
      records.push(record);
      if (masks.has(asset.id)) pendingEdits.push({ record, role: 'mask', name: t.photo.mask.assetName });
      else if (patches.has(asset.id)) pendingEdits.push({ record, role: 'retouch', name: t.retouch.assetName });
      else if (erased.has(asset.id)) pendingEdits.push({ record, role: 'mask', name: t.erase.assetName });
      continue;
    }
    // La misma fuente abierta dos veces no se duplica en la lista.
    const hash = await fontHash(asset.bytes);
    const known = await findFontByHash(hash);
    const id = known?.id ?? newId();
    assetIds.set(asset.id, id);
    if (!known) records.push(fontRecord(asset, id, names.get(asset.id) ?? '', hash, now));
  }
  const doc = withFreshIds(parsed.document, assetIds);
  if (options.id) doc.id = options.id;
  for (const { record, role, name } of pendingEdits) {
    record.role = role;
    record.ownerId = doc.id;
    record.name = name;
  }
  return createProjectWithAssets(doc, records);
}

export async function importProjectFile(file: Blob): Promise<ProjectMeta> {
  if (file.size > MAX_NOXARA_BYTES) throw new NoxaraError('noxara-too-large');
  return importProjectBytes(new Uint8Array(await file.arrayBuffer()));
}
