// Acciones sobre recursos de la biblioteca.
import type { NavigateFunction } from 'react-router-dom';
import { paths } from '../../app/paths';
import { IMAGE_CATEGORIES, isFontMime, type AssetCategory } from '../../core/assets/types';
import { createDocumentFromImage } from '../../core/document/create';
import { t } from '../../i18n/es-MX';
import { askChoice, askConfirm, askLinks, askText } from '../../state/dialogs';
import { mutate, useData } from '../../state/data';
import { errorMessage, toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import {
  addAssets,
  assetUsage,
  countAssetUsage,
  findFontByHash,
  moveAssetToFolder,
  removeAsset,
  renameAsset,
  setAssetCategory,
  setAssetFavorite,
} from '../../storage/assets';
import { createFolder, deleteAssetFolder, renameFolder } from '../../storage/folders';
import type { AssetRecord, Folder } from '../../storage/types';
import { createAndOpen } from '../projects/actions';
import { prepareAsset } from './prepare';

const FALLBACK_SIDE = 1080;
const MAX_REPORTED_FAILURES = 3;
const NO_FOLDER = '';

/**
 * Importa los archivos válidos en una transacción y explica los rechazados. Devuelve los
 * recursos listos para usar, incluidas las fuentes que ya estaban guardadas.
 */
export async function importFiles(files: readonly File[]): Promise<AssetRecord[]> {
  const ready: AssetRecord[] = [];
  const known: AssetRecord[] = [];
  const failures: string[] = [];
  for (const file of files) {
    try {
      const asset = await prepareAsset(file);
      const existing = asset.hash ? await findFontByHash(asset.hash) : undefined;
      if (existing) known.push(existing);
      else ready.push(asset);
    } catch (error) {
      failures.push(t.library.failedFile(file.name, errorMessage(error)));
    }
  }
  if (ready.length > 0) {
    try {
      await mutate(() => addAssets(ready));
      toastSuccess(t.library.imported(ready.length));
    } catch (error) {
      toastError(error);
      ready.length = 0;
    }
  }
  if (known.length > 0 && ready.length === 0) toastSuccess(t.fonts.alreadyImported);
  failures.slice(0, MAX_REPORTED_FAILURES).forEach(toastErrorText);
  return [...ready, ...known];
}

export async function toggleAssetFavorite(asset: AssetRecord): Promise<void> {
  try {
    await mutate(() => setAssetFavorite(asset.id, !asset.favorite));
  } catch (error) {
    toastError(error);
  }
}

export async function changeCategory(asset: AssetRecord): Promise<void> {
  const choice = await askChoice({
    title: t.library.categoryTitle(asset.name),
    label: t.library.categoryLabel,
    options: IMAGE_CATEGORIES.map((category) => ({ value: category, label: t.library.categories[category] })),
    initial: asset.category,
    confirmLabel: t.common.save,
  });
  if (choice === null || choice === asset.category) return;
  try {
    await mutate(() => setAssetCategory(asset.id, choice as AssetCategory));
    toastSuccess(t.library.categoryChanged);
  } catch (error) {
    toastError(error);
  }
}

export async function renameWithPrompt(asset: AssetRecord): Promise<void> {
  const name = await askText({
    title: t.library.renameTitle,
    label: t.projects.nameLabel,
    initial: asset.name,
    confirmLabel: t.common.save,
  });
  if (name === null || name === asset.name) return;
  try {
    await mutate(() => renameAsset(asset.id, name));
  } catch (error) {
    toastError(error);
  }
}

export async function moveAssetWithPrompt(asset: AssetRecord): Promise<void> {
  const { assetFolders } = useData.getState();
  if (assetFolders.length === 0) {
    toastErrorText(t.library.moveNeedsFolder);
    return;
  }
  const choice = await askChoice({
    title: t.projects.moveTitle(asset.name),
    label: t.projects.moveLabel,
    options: [
      { value: NO_FOLDER, label: t.projects.noFolder },
      ...assetFolders.map((folder) => ({ value: folder.id, label: folder.name })),
    ],
    initial: asset.folderId ?? NO_FOLDER,
    confirmLabel: t.projects.actions.move,
  });
  if (choice === null || choice === (asset.folderId ?? NO_FOLDER)) return;
  try {
    await mutate(() => moveAssetToFolder(asset.id, choice === NO_FOLDER ? null : choice));
    toastSuccess(t.library.moved);
  } catch (error) {
    toastError(error);
  }
}

export async function showUsage(asset: AssetRecord): Promise<void> {
  try {
    const usage = await assetUsage(asset.id);
    await askLinks({
      title: t.library.usageTitle(asset.name),
      body: t.library.usageBody(usage.projects.length, usage.versions, usage.templates),
      links: usage.projects.map((project) => ({
        label: project.trashed ? t.library.usageTrashed(project.name) : project.name,
        to: paths.project(project.id),
      })),
    });
  } catch (error) {
    toastError(error);
  }
}

export async function removeWithConfirm(asset: AssetRecord): Promise<void> {
  try {
    const uses = await countAssetUsage(asset.id);
    const accepted = await askConfirm({
      title: t.library.deleteTitle(asset.name),
      body: uses > 0 ? t.library.deleteUsedBody(uses) : t.library.deleteBody,
      confirmLabel: t.library.delete,
      danger: true,
    });
    if (!accepted) return;
    const outcome = await mutate(() => removeAsset(asset.id));
    toastSuccess(outcome === 'deleted' ? t.library.deleted : t.library.keptForProjects);
  } catch (error) {
    toastError(error);
  }
}

export function designFromAsset(asset: AssetRecord, navigate: NavigateFunction): Promise<void> {
  const doc = createDocumentFromImage(
    {
      name: asset.name,
      assetId: asset.id,
      width: asset.width ?? FALLBACK_SIDE,
      height: asset.height ?? FALLBACK_SIDE,
    },
    t.projects.firstPage,
  );
  return createAndOpen(doc, navigate, t.library.designCreated);
}

export function isFontAsset(asset: AssetRecord): boolean {
  return isFontMime(asset.type);
}

// ---- Carpetas ----

export async function addAssetFolder(): Promise<void> {
  const name = await askText({
    title: t.projects.newFolder,
    label: t.projects.folderName,
    initial: '',
    confirmLabel: t.projects.createFolder,
  });
  if (name === null) return;
  try {
    await mutate(() => createFolder(name, 'assets'));
    toastSuccess(t.projects.folderCreated);
  } catch (error) {
    toastError(error);
  }
}

export async function renameAssetFolder(folder: Folder): Promise<void> {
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

export async function removeAssetFolder(folder: Folder, count: number): Promise<boolean> {
  const accepted = await askConfirm({
    title: t.projects.deleteFolderTitle(folder.name),
    body: t.library.deleteFolderBody(count),
    confirmLabel: t.projects.deleteFolder,
    danger: true,
  });
  if (!accepted) return false;
  try {
    await mutate(() => deleteAssetFolder(folder.id));
    toastSuccess(t.projects.folderDeleted);
    return true;
  } catch (error) {
    toastError(error);
    return false;
  }
}
