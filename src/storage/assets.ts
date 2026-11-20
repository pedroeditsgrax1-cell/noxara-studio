// Repositorio de recursos. Los bytes viven una sola vez aquí; los documentos los referencian.
import type { AssetCategory } from '../core/assets/types';
import { collectEditAssetIds } from '../core/document/model';
import { NoxaraError } from '../core/errors';
import { runTx } from './db';
import type { AssetRecord } from './types';

export async function addAssets(records: AssetRecord[]): Promise<void> {
  await runTx(['assets'], 'readwrite', async (tx) => {
    for (const record of records) await tx.objectStore('assets').add(record);
  });
}

/** Recursos visibles en la biblioteca, del más nuevo al más antiguo. */
export async function listLibraryAssets(): Promise<AssetRecord[]> {
  const all = await runTx(['assets'], 'readonly', (tx) => tx.objectStore('assets').getAll());
  return all.filter((asset) => asset.origin === 'library').sort((a, b) => b.createdAt - a.createdAt);
}

export async function getAsset(id: string): Promise<AssetRecord | undefined> {
  return runTx(['assets'], 'readonly', (tx) => tx.objectStore('assets').get(id));
}

/** Lee varios recursos en una sola transacción, para que el conjunto sea coherente. */
export async function getAssets(ids: readonly string[]): Promise<AssetRecord[]> {
  return runTx(['assets'], 'readonly', async (tx) => {
    const found: AssetRecord[] = [];
    for (const id of ids) {
      const asset = await tx.objectStore('assets').get(id);
      if (asset) found.push(asset);
    }
    return found;
  });
}

async function updateAsset(id: string, change: (asset: AssetRecord) => AssetRecord): Promise<void> {
  await runTx(['assets'], 'readwrite', async (tx) => {
    const store = tx.objectStore('assets');
    const asset = await store.get(id);
    if (!asset) throw new NoxaraError('not-found');
    await store.put(change(asset));
  });
}

export function setAssetFavorite(id: string, favorite: boolean): Promise<void> {
  return updateAsset(id, (asset) => ({ ...asset, favorite }));
}

export function setAssetCategory(id: string, category: AssetCategory): Promise<void> {
  return updateAsset(id, (asset) => ({ ...asset, category }));
}

export async function renameAsset(id: string, name: string): Promise<void> {
  return updateAsset(id, (asset) => ({ ...asset, name }));
}

export async function moveAssetToFolder(id: string, folderId: string | null): Promise<void> {
  await runTx(['assets', 'folders'], 'readwrite', async (tx) => {
    if (folderId !== null && !(await tx.objectStore('folders').getKey(folderId))) {
      throw new NoxaraError('folder-not-found');
    }
    const store = tx.objectStore('assets');
    const asset = await store.get(id);
    if (!asset) throw new NoxaraError('not-found');
    await store.put({ ...asset, folderId });
  });
}

/** Fuente ya guardada con este mismo contenido. */
export async function findFontByHash(hash: string): Promise<AssetRecord | undefined> {
  const all = await runTx(['assets'], 'readonly', (tx) => tx.objectStore('assets').getAll());
  return all.find((asset) => asset.hash === hash);
}

export interface AssetUsage {
  /** Proyectos que lo usan ahora, papelera incluida. */
  projects: { id: string; name: string; trashed: boolean }[];
  /** Fotos del historial que lo conservan. */
  versions: number;
  /** Plantillas propias que lo usan (Etapa 8). */
  templates: number;
}

/** Dónde se usa un recurso: la biblioteca lo enseña antes de que se borre nada. */
export async function assetUsage(id: string): Promise<AssetUsage> {
  return runTx(['projects', 'versions', 'templates'], 'readonly', async (tx) => {
    const metas = await tx.objectStore('projects').index('by-asset').getAll(id);
    const versions = await tx.objectStore('versions').index('by-asset').count(id);
    const templates = await tx.objectStore('templates').index('by-asset').count(id);
    return {
      projects: metas.map((meta) => ({ id: meta.id, name: meta.name, trashed: meta.trashedAt !== null })),
      versions,
      templates,
    };
  });
}

/**
 * Borra las máscaras y los parches que creó un proyecto y que ya no usa nadie: ni un proyecto, ni una
 * versión, ni un borrador. Se llama al cerrar el proyecto, cuando su historial ya no existe.
 */
export async function releaseOrphanMasks(projectId: string, keep: readonly string[] = []): Promise<number> {
  const kept = new Set(keep);
  return runTx(['assets', 'projects', 'versions', 'drafts', 'templates'], 'readwrite', async (tx) => {
    const assets = tx.objectStore('assets');
    // Máscaras y parches de objetos eliminados: los dos se crean uno por paso.
    const candidates = (await assets.getAll()).filter((asset) => asset.role !== undefined && asset.ownerId === projectId);
    if (candidates.length === 0) return 0;
    const drafts = await tx.objectStore('drafts').getAll();
    const inDrafts = new Set(drafts.flatMap((draft) => collectEditAssetIds(draft.doc)));
    let removed = 0;
    for (const asset of candidates) {
      if (inDrafts.has(asset.id) || kept.has(asset.id)) continue;
      if ((await tx.objectStore('projects').index('by-asset').count(asset.id)) > 0) continue;
      if ((await tx.objectStore('versions').index('by-asset').count(asset.id)) > 0) continue;
      // Una plantilla propia hecha con esta foto editada la sigue necesitando.
      if ((await tx.objectStore('templates').index('by-asset').count(asset.id)) > 0) continue;
      await assets.delete(asset.id);
      removed += 1;
    }
    return removed;
  });
}

/** Cuántos proyectos (papelera incluida) usan el recurso. */
export async function countAssetUsage(id: string): Promise<number> {
  return runTx(['projects'], 'readonly', (tx) => tx.objectStore('projects').index('by-asset').count(id));
}

/**
 * Quita un recurso de la biblioteca. Si algún proyecto lo usa, sale de la biblioteca
 * pero se conserva hasta que se borre el último, para no romper esos proyectos.
 */
export async function removeAsset(id: string): Promise<'deleted' | 'kept'> {
  return runTx(['assets', 'projects', 'versions', 'templates'], 'readwrite', async (tx) => {
    const assets = tx.objectStore('assets');
    const asset = await assets.get(id);
    if (!asset) throw new NoxaraError('not-found');
    // Una versión guardada o una plantilla propia también cuentan: usarlas no debe dejar un hueco.
    const uses =
      (await tx.objectStore('projects').index('by-asset').count(id)) +
      (await tx.objectStore('versions').index('by-asset').count(id)) +
      (await tx.objectStore('templates').index('by-asset').count(id));
    if (uses === 0) {
      await assets.delete(id);
      return 'deleted';
    }
    await assets.put({ ...asset, origin: 'project', favorite: false });
    return 'kept';
  });
}
