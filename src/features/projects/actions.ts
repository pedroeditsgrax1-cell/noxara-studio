// Acciones sobre proyectos compartidas por todas las pantallas.
import type { NavigateFunction } from 'react-router-dom';
import { paths } from '../../app/paths';
import type { NoxaraDocument, Page } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { uniqueName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import { NOXARA_EXTENSION, noxaraFileName } from '../../project-format/format';
import { exportProject } from '../../project-format/write';
import { askChoice, askConfirm, askText } from '../../state/dialogs';
import { mutate, useData } from '../../state/data';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import {
  createProject,
  deleteProjectForever,
  duplicateProject,
  emptyTrash,
  getDocument,
  moveToFolder,
  renameProject,
  restoreProject,
  setFavorite,
  trashProject,
} from '../../storage/projects';
import type { ProjectMeta } from '../../storage/types';
import { downloadBlob } from '../../ui/download';

const NO_FOLDER = '';

/** Ejecuta una acción y muestra cualquier error con un mensaje amable. */
async function guarded<Result>(action: () => Promise<Result>): Promise<Result | undefined> {
  try {
    return await action();
  } catch (error) {
    toastError(error);
    return undefined;
  }
}

export async function createAndOpen(
  doc: NoxaraDocument,
  navigate: NavigateFunction,
  message: string,
): Promise<void> {
  // Mejora, bloque 4: un proyecto nuevo nunca repite el nombre de otro («Historia 2»).
  const name = uniqueName(doc.name, useData.getState().projects.map((project) => project.name));
  const named = name === doc.name ? doc : { ...doc, name };
  const meta = await guarded(() => mutate(() => createProject(named)));
  if (!meta) return;
  toastSuccess(message);
  navigate(paths.project(meta.id));
}

export async function renameWithPrompt(meta: ProjectMeta): Promise<void> {
  const name = await askText({
    title: t.projects.renameTitle,
    label: t.projects.nameLabel,
    initial: meta.name,
    confirmLabel: t.common.save,
  });
  if (name === null || name === meta.name) return;
  await saveName(meta.id, name);
}

export async function saveName(id: string, name: string): Promise<boolean> {
  const saved = await guarded(() => mutate(() => renameProject(id, name)));
  if (saved) toastSuccess(t.projects.renamed);
  return saved !== undefined;
}

export async function duplicate(meta: ProjectMeta): Promise<ProjectMeta | undefined> {
  const copy = await guarded(() => mutate(() => duplicateProject(meta.id)));
  if (copy) toastSuccess(t.projects.duplicated);
  return copy;
}

export async function toggleFavorite(meta: ProjectMeta): Promise<void> {
  await guarded(() => mutate(() => setFavorite(meta.id, !meta.favorite)));
}

export async function moveWithPrompt(meta: ProjectMeta): Promise<void> {
  const { folders } = useData.getState();
  if (folders.length === 0) {
    toastErrorText(t.projects.moveNeedsFolder);
    return;
  }
  const choice = await askChoice({
    title: t.projects.moveTitle(meta.name),
    label: t.projects.moveLabel,
    options: [
      { value: NO_FOLDER, label: t.projects.noFolder },
      ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
    ],
    initial: meta.folderId ?? NO_FOLDER,
    confirmLabel: t.projects.actions.move,
  });
  if (choice === null || choice === (meta.folderId ?? NO_FOLDER)) return;
  const moved = await guarded(() => mutate(() => moveToFolder(meta.id, choice === NO_FOLDER ? null : choice)));
  if (moved) toastSuccess(t.projects.moved);
}

/** Copia editable: solo NOXARA STUDIO abre este archivo. */
export async function saveEditableFile(meta: ProjectMeta): Promise<void> {
  const file = await guarded(() => exportProject(meta.id));
  if (!file) return;
  downloadBlob(file.blob, file.fileName);
  toastSuccess(t.projects.savedEditable);
  if (file.omittedFonts.length > 0) toastErrorText(t.fonts.omitted(file.omittedFonts.join(', ')));
}

/**
 * Imagen de una página. Fabric se carga aquí para no pesar fuera del editor. Si hay fotos
 * editadas, se procesan desde el original con un aviso de avance que permite cancelar.
 */
export async function exportPagePng(doc: NoxaraDocument, page: Page): Promise<void> {
  const controller = new AbortController();
  const blob = await guarded(async () => {
    const { pageHasEdits, renderPagePng } = await import('../../editor-engine');
    const tracked = pageHasEdits(page);
    if (tracked) showTask(t.photo.exporting(0), t.photo.cancelExport, () => controller.abort());
    try {
      return await renderPagePng(doc, page, async (id) => (await getAsset(id))?.blob, {
        signal: controller.signal,
        onProgress: (value) => updateTask(t.photo.exporting(Math.round(value * 100))),
      });
    } finally {
      if (tracked) endTask();
    }
  });
  if (!blob) return;
  const baseName = noxaraFileName(doc.name).slice(0, -NOXARA_EXTENSION.length);
  const number = doc.pages.indexOf(page) + 1;
  const several = doc.pages.length > 1;
  downloadBlob(blob, several ? `${baseName}-pagina-${number}.png` : `${baseName}.png`);
  toastSuccess(several ? t.projects.exportedPage(number) : t.projects.exported);
}

/** Desde la galería se exporta la primera página. */
export async function exportFirstPagePng(meta: ProjectMeta): Promise<void> {
  const doc = await guarded(async () => {
    const stored = await getDocument(meta.id);
    if (!stored?.pages[0]) throw new NoxaraError('not-found');
    return stored;
  });
  if (doc?.pages[0]) await exportPagePng(doc, doc.pages[0]);
}

export async function restore(id: string): Promise<void> {
  const restored = await guarded(() => mutate(() => restoreProject(id)));
  if (restored) toastSuccess(t.projects.restored);
}

export async function sendToTrash(meta: ProjectMeta): Promise<boolean> {
  const trashed = await guarded(() => mutate(() => trashProject(meta.id)));
  if (!trashed) return false;
  toastSuccess(t.projects.trashed(meta.name), { label: t.common.undo, run: () => void restore(meta.id) });
  return true;
}

export async function deleteForeverWithConfirm(meta: ProjectMeta): Promise<void> {
  const accepted = await askConfirm({
    title: t.trash.deleteTitle(meta.name),
    body: t.trash.deleteBody,
    confirmLabel: t.trash.deleteForever,
    danger: true,
  });
  if (!accepted) return;
  const result = await guarded(async () => {
    await mutate(() => deleteProjectForever(meta.id));
    return true;
  });
  if (result) toastSuccess(t.trash.deleted);
}

export async function emptyTrashWithConfirm(count: number): Promise<void> {
  const accepted = await askConfirm({
    title: t.trash.emptyTitleConfirm,
    body: t.trash.emptyBodyConfirm(count),
    confirmLabel: t.trash.empty,
    danger: true,
  });
  if (!accepted) return;
  const removed = await guarded(() => mutate(() => emptyTrash()));
  if (removed !== undefined) toastSuccess(t.trash.emptied(removed));
}
