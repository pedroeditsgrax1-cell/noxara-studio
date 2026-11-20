// Guardar el resultado como imagen nueva de la biblioteca. El original no se toca.
import { newId } from '../../core/ids';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import { mutate } from '../../state/data';
import type { UpscaleResult, UpscaleSource } from '../../state/upscale/store';
import { addAssets } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { formatSize } from '../../ui/format';
import { checkResultSize } from './actions';

export function resultRecord(source: UpscaleSource, result: UpscaleResult): AssetRecord {
  checkResultSize(result);
  return {
    id: newId(),
    name: fitName(t.upscale.assetName(source.name, formatSize(result.width, result.height)), t.library.importedAssetName),
    type: 'image/png',
    category: 'photo',
    size: result.blob.size,
    width: result.width,
    height: result.height,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob: result.blob,
  };
}

export async function saveToLibrary(source: UpscaleSource, result: UpscaleResult): Promise<AssetRecord> {
  const record = resultRecord(source, result);
  await mutate(() => addAssets([record]));
  return record;
}
