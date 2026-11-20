// Lista de carpetas: columna en pantallas grandes, fila desplazable en móvil.
import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { t } from '../../i18n/es-MX';
import { askConfirm, askText } from '../../state/dialogs';
import { mutate } from '../../state/data';
import { toastError, toastSuccess } from '../../state/toasts';
import { createFolder, deleteFolder, renameFolder } from '../../storage/folders';
import type { Folder, ProjectMeta } from '../../storage/types';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Menu } from '../../ui/Menu';
import { ALL_FOLDERS, NO_FOLDER_FILTER } from './filtering';

async function addFolder(): Promise<void> {
  const name = await askText({
    title: t.projects.newFolder,
    label: t.projects.folderName,
    initial: '',
    confirmLabel: t.projects.createFolder,
  });
  if (name === null) return;
  try {
    await mutate(() => createFolder(name));
    toastSuccess(t.projects.folderCreated);
  } catch (error) {
    toastError(error);
  }
}

async function renameWithPrompt(folder: Folder): Promise<void> {
  const name = await askText({
    title: t.projects.renameFolderTitle,
    label: t.projects.folderName,
    initial: folder.name,
    confirmLabel: t.common.save,
  });
  if (name === null || name === folder.name) return;
  try {
    await mutate(() => renameFolder(folder.id, name));
  } catch (error) {
    toastError(error);
  }
}

async function removeWithConfirm(folder: Folder, count: number, onRemoved: () => void): Promise<void> {
  const accepted = await askConfirm({
    title: t.projects.deleteFolderTitle(folder.name),
    body: t.projects.deleteFolderBody(count),
    confirmLabel: t.projects.deleteFolder,
    danger: true,
  });
  if (!accepted) return;
  try {
    await mutate(() => deleteFolder(folder.id));
    onRemoved();
    toastSuccess(t.projects.folderDeleted);
  } catch (error) {
    toastError(error);
  }
}

interface FolderEntryProps {
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}

function FolderEntry({ label, count, selected, onSelect }: FolderEntryProps) {
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
      className={cn(
        'flex min-h-9 w-full min-w-0 items-center justify-between gap-3 px-3 text-left text-sm whitespace-nowrap transition-colors duration-150',
        selected ? 'bg-accent text-on-accent' : 'text-muted hover:text-content',
      )}
    >
      <span className="truncate">{label}</span>
      <span className={cn('text-xs', selected ? 'text-on-accent' : 'text-muted')}>{count}</span>
    </button>
  );
}

interface FolderListProps {
  folders: Folder[];
  projects: ProjectMeta[];
  selected: string;
  onSelect: (folder: string) => void;
}

export function FolderList({ folders, projects, selected, onSelect }: FolderListProps) {
  const countIn = (folderId: string | null) => projects.filter((project) => project.folderId === folderId).length;

  return (
    <nav aria-label={t.projects.folders} className="min-w-0">
      <p className="rule-label mb-3 hidden lg:flex">{t.projects.folders}</p>
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        <li className="flex-none lg:flex-auto">
          <FolderEntry
            label={t.projects.allProjects}
            count={projects.length}
            selected={selected === ALL_FOLDERS}
            onSelect={() => onSelect(ALL_FOLDERS)}
          />
        </li>
        <li className="flex-none lg:flex-auto">
          <FolderEntry
            label={t.projects.noFolder}
            count={countIn(null)}
            selected={selected === NO_FOLDER_FILTER}
            onSelect={() => onSelect(NO_FOLDER_FILTER)}
          />
        </li>
        {folders.map((folder) => (
          <li key={folder.id} className="flex flex-none items-center lg:flex-auto">
            <div className="min-w-0 flex-1">
              <FolderEntry
                label={folder.name}
                count={countIn(folder.id)}
                selected={selected === folder.id}
                onSelect={() => onSelect(folder.id)}
              />
            </div>
            <Menu
              label={t.common.moreActions(folder.name)}
              trigger={<MoreHorizontal size={15} aria-hidden />}
              triggerClassName="size-8 flex-none text-muted hover:text-content"
              items={[
                {
                  label: t.projects.renameFolder,
                  icon: <Pencil size={15} />,
                  onSelect: () => void renameWithPrompt(folder),
                },
                {
                  label: t.projects.deleteFolder,
                  icon: <Trash2 size={15} />,
                  onSelect: () =>
                    void removeWithConfirm(folder, countIn(folder.id), () => {
                      if (selected === folder.id) onSelect(ALL_FOLDERS);
                    }),
                },
              ]}
            />
          </li>
        ))}
        <li className="flex-none lg:mt-2 lg:flex-auto">
          <Button variant="ghost" className="min-h-9! w-full justify-start!" onClick={() => void addFolder()}>
            <FolderPlus size={15} aria-hidden />
            {t.projects.newFolder}
          </Button>
        </li>
      </ul>
    </nav>
  );
}
