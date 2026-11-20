// Carpetas de recursos: fila de filtros con su menú de cada carpeta.
import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { t } from '../../i18n/es-MX';
import type { AssetRecord, Folder } from '../../storage/types';
import { cn } from '../../ui/cn';
import { Menu } from '../../ui/Menu';
import { addAssetFolder, removeAssetFolder, renameAssetFolder } from './actions';

export const ALL_ASSETS = 'todos';
export const NO_ASSET_FOLDER = 'sin-carpeta';

interface AssetFoldersProps {
  folders: Folder[];
  assets: AssetRecord[];
  selected: string;
  onSelect: (folder: string) => void;
}

function Entry({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={onClick}
      className={cn(
        'flex min-h-9 items-center gap-2 px-3 text-sm whitespace-nowrap transition-colors duration-150',
        active ? 'bg-accent text-on-accent' : 'text-muted hover:text-content',
      )}
    >
      {label}
      <span className={cn('text-xs', active ? 'text-on-accent' : 'text-muted')}>{count}</span>
    </button>
  );
}

export function AssetFolders({ folders, assets, selected, onSelect }: AssetFoldersProps) {
  const countIn = (id: string | null) => assets.filter((asset) => asset.folderId === id).length;
  return (
    <nav aria-label={t.projects.folders} className="mb-6 flex flex-wrap items-center gap-1">
      <Entry label={t.library.allAssets} count={assets.length} active={selected === ALL_ASSETS} onClick={() => onSelect(ALL_ASSETS)} />
      <Entry label={t.projects.noFolder} count={countIn(null)} active={selected === NO_ASSET_FOLDER} onClick={() => onSelect(NO_ASSET_FOLDER)} />
      {folders.map((folder) => (
        <span key={folder.id} className="flex items-center">
          <Entry label={folder.name} count={countIn(folder.id)} active={selected === folder.id} onClick={() => onSelect(folder.id)} />
          <Menu
            label={t.common.moreActions(folder.name)}
            trigger={<MoreHorizontal size={15} aria-hidden />}
            triggerClassName="size-8 flex-none text-muted hover:text-content"
            items={[
              { label: t.projects.renameFolder, icon: <Pencil size={15} />, onSelect: () => void renameAssetFolder(folder) },
              {
                label: t.projects.deleteFolder,
                icon: <Trash2 size={15} />,
                onSelect: () =>
                  void removeAssetFolder(folder, countIn(folder.id)).then((removed) => {
                    if (removed && selected === folder.id) onSelect(ALL_ASSETS);
                  }),
              },
            ]}
          />
        </span>
      ))}
      <button type="button" className="flex min-h-9 items-center gap-2 px-3 text-sm text-muted hover:text-content" onClick={() => void addAssetFolder()}>
        <FolderPlus size={15} aria-hidden />
        {t.projects.newFolder}
      </button>
    </nav>
  );
}
