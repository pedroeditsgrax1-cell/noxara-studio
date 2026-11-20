// Acciones de un recurso, las mismas en la pantalla de biblioteca y en el panel del editor.
import { FolderInput, MapPin, Pencil, Star, Tags, Trash2 } from 'lucide-react';
import { ASSET_MIME_BY_EXT, MEDIA_MIME_BY_EXT, isMediaMime } from '../../core/assets/types';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';
import type { MenuItem } from '../../ui/Menu';
import { changeCategory, isFontAsset, moveAssetWithPrompt, removeWithConfirm, renameWithPrompt, showUsage, toggleAssetFavorite } from './actions';

/** Lo que aceptan los selectores de archivos de la biblioteca. */
export const ACCEPT_ASSETS = [
  ...Object.values(ASSET_MIME_BY_EXT),
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  // Etapa 9: vídeo y audio.
  ...Object.values(MEDIA_MIME_BY_EXT),
  '.mp4',
  '.webm',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
].join(',');

export function assetMenu(asset: AssetRecord): MenuItem[] {
  return [
    {
      label: asset.favorite ? t.library.unfavorite : t.library.favorite,
      icon: <Star size={15} />,
      onSelect: () => void toggleAssetFavorite(asset),
    },
    { label: t.library.rename, icon: <Pencil size={15} />, onSelect: () => void renameWithPrompt(asset) },
    { label: t.library.moveToFolder, icon: <FolderInput size={15} />, onSelect: () => void moveAssetWithPrompt(asset) },
    ...(isFontAsset(asset) || isMediaMime(asset.type)
      ? []
      : [{ label: t.library.changeCategory, icon: <Tags size={15} />, onSelect: () => void changeCategory(asset) }]),
    { label: t.library.usage, icon: <MapPin size={15} />, onSelect: () => void showUsage(asset) },
    { label: t.library.delete, icon: <Trash2 size={15} />, onSelect: () => void removeWithConfirm(asset) },
  ];
}
