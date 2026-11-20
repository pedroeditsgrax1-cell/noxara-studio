// Repositorio de carpetas de proyectos y de recursos.
import { NoxaraError } from '../core/errors';
import { newId } from '../core/ids';
import { cleanName } from '../core/names';
import { runTx } from './db';
import type { Folder } from './types';

export async function listFolders(kind: Folder['kind'] = 'projects'): Promise<Folder[]> {
  const folders = await runTx(['folders'], 'readonly', (tx) => tx.objectStore('folders').getAll());
  return folders.filter((folder) => folder.kind === kind);
}

export async function createFolder(name: string, kind: Folder['kind'] = 'projects'): Promise<Folder> {
  const folder: Folder = { id: newId(), name: cleanName(name), kind, createdAt: Date.now() };
  await runTx(['folders'], 'readwrite', (tx) => tx.objectStore('folders').add(folder));
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<Folder> {
  const clean = cleanName(name);
  return runTx(['folders'], 'readwrite', async (tx) => {
    const store = tx.objectStore('folders');
    const folder = await store.get(id);
    if (!folder) throw new NoxaraError('folder-not-found');
    const next = { ...folder, name: clean };
    await store.put(next);
    return next;
  });
}

/** Elimina una carpeta de recursos; lo que tenía pasa a la raíz, nunca se borra. */
export async function deleteAssetFolder(id: string): Promise<number> {
  return runTx(['folders', 'assets'], 'readwrite', async (tx) => {
    const folders = tx.objectStore('folders');
    const assets = tx.objectStore('assets');
    if (!(await folders.getKey(id))) throw new NoxaraError('folder-not-found');
    const inside = (await assets.getAll()).filter((asset) => asset.folderId === id);
    for (const asset of inside) await assets.put({ ...asset, folderId: null });
    await folders.delete(id);
    return inside.length;
  });
}

/** Elimina una carpeta de proyectos; sus proyectos pasan a la raíz, nunca se borran. */
export async function deleteFolder(id: string): Promise<number> {
  return runTx(['folders', 'projects'], 'readwrite', async (tx) => {
    const folders = tx.objectStore('folders');
    const projects = tx.objectStore('projects');
    if (!(await folders.getKey(id))) throw new NoxaraError('folder-not-found');
    const inside = await projects.index('by-folder').getAll(id);
    for (const meta of inside) await projects.put({ ...meta, folderId: null });
    await folders.delete(id);
    return inside.length;
  });
}
