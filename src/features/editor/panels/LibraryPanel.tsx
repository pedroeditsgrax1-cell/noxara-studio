// Biblioteca dentro del editor: lo mismo que la pantalla completa, para usar sin salir.
import { MoreHorizontal, PenTool, Star, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { ASSET_CATEGORIES, isAudioMime, isVideoMime, type AssetCategory } from '../../../core/assets/types';
import { addAudioClip, insertVideo } from '../../../state/editor/animation';
import { fontFamilyFor } from '../../../core/document/model';
import { findObject } from '../../../core/document/tree';
import { t } from '../../../i18n/es-MX';
import { useData } from '../../../state/data';
import { insertImage, insertText, putPhotoInto, setTextFont } from '../../../state/editor/actions';
import { frameShapeFor } from '../../../core/document/photo-target';
import { ASSET_DRAG_TYPE } from '../dropped-images';
import { assetRef } from '../../../core/document/model';
import { currentPage, useEditor } from '../../../state/editor/store';
import { toastSuccess } from '../../../state/toasts';
import type { AssetRecord } from '../../../storage/types';
import { cn } from '../../../ui/cn';
import { matches } from '../../../ui/format';
import { Menu, type MenuItem } from '../../../ui/Menu';
import { AssetImage } from '../../library/AssetImage';
import { assetMenu, ACCEPT_ASSETS } from '../../library/assetMenu';
import { isFontAsset, toggleAssetFavorite } from '../../library/actions';
import { insertEditableAsset, placeFiles } from '../importing';
import { SmallSelect } from './fields';

const ALL = '';
const NO_FOLDER = '-';

async function useFont(asset: AssetRecord): Promise<void> {
  const state = useEditor.getState();
  const objects = currentPage(state)?.objects ?? [];
  const [selected] = state.selection;
  const target = selected ? findObject(objects, selected) : undefined;
  const family = fontFamilyFor(asset.id);
  if (target?.type === 'text') {
    await setTextFont(target.id, family);
  } else {
    insertText();
    const [created] = useEditor.getState().selection;
    if (created) await setTextFont(created, family);
  }
  toastSuccess(t.libraryPanel.fontApplied(asset.name));
}

function pick(asset: AssetRecord): void {
  if (isFontAsset(asset)) void useFont(asset);
  else if (isVideoMime(asset.type)) insertVideo(asset);
  else if (isAudioMime(asset.type)) addAudioClip(asset);
  else if (!fillSelectedFrame(asset)) insertImage(asset);
}

/** Versión 1.2.2: con un marco (o un círculo, cuadrado…) elegido, la foto va adentro. */
function fillSelectedFrame(asset: AssetRecord): boolean {
  const state = useEditor.getState();
  if (state.selection.length !== 1 || !asset.type.startsWith('image/')) return false;
  const selected = currentPage(state)?.objects.find((object) => object.id === state.selection[0]);
  if (!selected || selected.locked || (selected.type !== 'frame' && !frameShapeFor(selected))) return false;
  return putPhotoInto(selected.id, assetRef(asset.id));
}



function tileLabel(asset: AssetRecord): string {
  if (isFontAsset(asset)) return t.libraryPanel.useFont(asset.name);
  if (isVideoMime(asset.type)) return t.libraryPanel.insertVideo(asset.name);
  if (isAudioMime(asset.type)) return t.libraryPanel.addAudio(asset.name);
  return t.libraryPanel.insertImage(asset.name);
}

function LibraryTile({ asset }: { asset: AssetRecord }) {
  const readOnly = useEditor((state) => state.readOnly);
  const label = tileLabel(asset);
  const items: MenuItem[] = [
    ...(asset.type === 'image/svg+xml'
      ? [{ label: t.libraryPanel.insertEditable, icon: <PenTool size={15} />, onSelect: () => void insertEditableAsset(asset) }]
      : []),
    ...assetMenu(asset),
  ];
  return (
    <li className="tile relative min-w-0">
      <button
        type="button"
        className="element-tile checker"
        aria-label={label}
        title={asset.name}
        disabled={readOnly}
        draggable={!readOnly && asset.type.startsWith('image/')}
        onDragStart={(event) => {
          event.dataTransfer.setData(ASSET_DRAG_TYPE, asset.id);
          event.dataTransfer.effectAllowed = 'copy';
        }}
        onClick={() => pick(asset)}
      >
        <AssetImage asset={asset} alt="" className="aspect-square w-full object-contain" />
      </button>
      <span className="element-actions">
        <button
          type="button"
          aria-pressed={asset.favorite}
          aria-label={asset.favorite ? t.library.unfavorite : t.library.favorite}
          title={asset.favorite ? t.library.unfavorite : t.library.favorite}
          data-idle="true"
          className={cn('element-star', !asset.favorite && 'tile-actions')}
          onClick={() => void toggleAssetFavorite(asset)}
        >
          <Star size={12} aria-hidden fill={asset.favorite ? 'currentColor' : 'none'} />
        </button>
        <Menu
          label={t.common.moreActions(asset.name)}
          trigger={<MoreHorizontal size={13} aria-hidden />}
          triggerClassName="element-star"
          items={items}
        />
      </span>
    </li>
  );
}

export default function LibraryPanel() {
  const assets = useData((state) => state.assets);
  const folders = useData((state) => state.assetFolders);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AssetCategory | ''>('');
  const [folder, setFolder] = useState(ALL);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(
    () =>
      assets.filter(
        (asset) =>
          (category === '' || asset.category === category) &&
          (!onlyFavorites || asset.favorite) &&
          (folder === ALL || (asset.folderId ?? NO_FOLDER) === folder) &&
          (query.trim() === '' || matches(asset.name, query)),
      ),
    [assets, category, folder, onlyFavorites, query],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-2 border-b border-tint-strong px-3 py-2">
        <input
          type="search"
          aria-label={t.libraryPanel.search}
          placeholder={t.libraryPanel.search}
          value={query}
          className="panel-input"
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <SmallSelect
            label={t.library.categoryLabel}
            value={category}
            options={[
              { value: '', label: t.library.categoryAll },
              ...ASSET_CATEGORIES.map((value) => ({ value, label: t.library.categories[value] })),
            ]}
            onChange={(value) => setCategory(value as AssetCategory | '')}
          />
          <SmallSelect
            label={t.libraryPanel.folderLabel}
            value={folder}
            options={[
              { value: ALL, label: t.library.allAssets },
              { value: NO_FOLDER, label: t.projects.noFolder },
              ...folders.map((entry) => ({ value: entry.id, label: entry.name })),
            ]}
            onChange={setFolder}
          />
        </div>
        <button type="button" aria-pressed={onlyFavorites} className={cn('chip w-fit', onlyFavorites && 'chip-active')} onClick={() => setOnlyFavorites((value) => !value)}>
          {t.library.onlyFavorites}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {visible.length === 0 ? (
          <p className="text-xs text-soft">{assets.length === 0 ? t.libraryPanel.empty : t.libraryPanel.noResults}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-1">
            {visible.map((asset) => (
              <LibraryTile key={asset.id} asset={asset} />
            ))}
          </ul>
        )}
      </div>
      <div className="grid gap-1 border-t border-tint-strong px-3 py-2">
        <input
          ref={fileRef}
          data-testid="biblioteca-importar"
          type="file"
          multiple
          accept={ACCEPT_ASSETS}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void placeFiles(files);
          }}
        />
        <button type="button" className="panel-action" onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.libraryPanel.import}
        </button>
        <Link to={paths.library} className="panel-link">
          {t.libraryPanel.openFull}
        </Link>
      </div>
    </div>
  );
}
