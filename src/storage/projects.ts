// Repositorio de proyectos: metadatos en `projects`, contenido en `documents`.
import { cloneDocument } from '../core/document/create';
import { DOCUMENT_SCHEMA_VERSION, collectAssetIds, type NoxaraDocument } from '../core/document/model';
import { upgradeStoredDocument } from '../core/document/validate';
import { NoxaraError } from '../core/errors';
import type { AppMode } from '../core/modes';
import { cleanName, fitName } from '../core/names';
import { renderThumbnail } from '../core/preview/svg';
import { t } from '../i18n/es-MX';
import { runTx } from './db';
import { clearDraftSync } from './drafts';
import type { AssetRecord, ProjectMeta, VersionReason } from './types';
import {
  CONTENT_STORES,
  VERSION_INTERVAL_MS,
  addVersionInTx,
  latestVersionAt,
  projectRange,
  releaseAssets,
  type ContentTx,
} from './versions';

// Versión 1.2.3: los proyectos nuevos quedan en el modo en que se crearon (Diseño y venta, Video…).
let creationMode: AppMode | null = null;

export function setCreationMode(mode: AppMode | null): void {
  creationMode = mode;
}

function metaFromDocument(doc: NoxaraDocument): ProjectMeta {
  return {
    ...(creationMode ? { mode: creationMode } : {}),
    id: doc.id,
    name: doc.name,
    kind: doc.kind,
    width: doc.width,
    height: doc.height,
    unit: doc.unit,
    dpi: doc.dpi,
    pageCount: doc.pages.length,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    openedAt: doc.updatedAt,
    favorite: false,
    trashedAt: null,
    folderId: null,
    thumbnail: renderThumbnail(doc),
    assetIds: collectAssetIds(doc),
    revision: 0,
  };
}

export interface SaveOptions {
  /** Revisión sobre la que se editó. `null` sobrescribe aunque otra pestaña haya guardado. */
  baseRevision: number | null;
  /** Miniatura ya preparada con sus imágenes. Sin ella se genera una sin imágenes. */
  thumbnail?: string;
  /** Con estos dos datos se retira el borrador que este guardado deja sin efecto. */
  sessionId?: string;
  seq?: number;
  now?: number;
  versionIntervalMs?: number;
}

export type SaveResult =
  | { status: 'saved'; meta: ProjectMeta }
  /** Otra pestaña guardó antes: no se escribió nada. */
  | { status: 'conflict'; meta: ProjectMeta };

function totalObjects(doc: NoxaraDocument): number {
  return doc.pages.reduce((sum, page) => sum + page.objects.length, 0);
}

/** Decide si lo que había guardado merece una foto antes de sobrescribirlo. */
async function versionReasonFor(
  tx: ContentTx,
  meta: ProjectMeta,
  nextAssetIds: readonly string[],
  options: SaveOptions,
  now: number,
): Promise<VersionReason | null> {
  if (options.baseRevision === null) return 'conflict';
  // Una imagen propia del proyecto que sale del documento solo sigue viva mientras la
  // use una versión. Sin esto, deshacer devolvería un hueco.
  const kept = new Set(nextAssetIds);
  for (const assetId of meta.assetIds) {
    if (kept.has(assetId)) continue;
    const asset = await tx.objectStore('assets').get(assetId);
    // Una máscara o un parche viejos no merecen versión: cada paso crea uno y llenaría el
    // historial. Siguen guardados hasta que se cierra el proyecto (ver `releaseOrphanMasks`).
    if (asset?.origin === 'project' && asset.role === undefined) return 'auto';
  }
  const latest = await latestVersionAt(tx, meta.id);
  const interval = options.versionIntervalMs ?? VERSION_INTERVAL_MS;
  return latest === null || now - latest >= interval ? 'auto' : null;
}

/**
 * Guarda el documento y sus metadatos en una sola transacción. El nombre lo manda
 * `projects`: se puede cambiar desde otra pestaña sin que eso sea un conflicto.
 */
export async function saveDocument(doc: NoxaraDocument, options: SaveOptions): Promise<SaveResult> {
  const now = options.now ?? Date.now();
  const assetIds = collectAssetIds(doc);
  return runTx(CONTENT_STORES, 'readwrite', async (tx) => {
    const projects = tx.objectStore('projects');
    const documents = tx.objectStore('documents');
    const meta = await projects.get(doc.id);
    if (!meta) throw new NoxaraError('not-found');
    const revision = meta.revision ?? 0;
    if (options.baseRevision !== null && options.baseRevision !== revision) return { status: 'conflict', meta };

    const reason = await versionReasonFor(tx, meta, assetIds, options, now);
    if (reason) {
      const stored = await documents.get(doc.id);
      if (stored && (reason !== 'auto' || totalObjects(stored) > 0)) {
        await addVersionInTx(tx, {
          doc: upgradeStoredDocument(stored),
          reason,
          thumbnail: meta.thumbnail,
          createdAt: now,
        });
      }
    }

    const next: ProjectMeta = {
      ...meta,
      width: doc.width,
      height: doc.height,
      pageCount: doc.pages.length,
      updatedAt: now,
      thumbnail: options.thumbnail ?? renderThumbnail(doc),
      assetIds,
      revision: revision + 1,
    };
    await projects.put(next);
    await documents.put({ ...doc, schemaVersion: DOCUMENT_SCHEMA_VERSION, name: meta.name, updatedAt: now });

    // Solo se retira el borrador que este guardado cubre: uno más nuevo debe sobrevivir.
    const drafts = tx.objectStore('drafts');
    const draft = await drafts.get(doc.id);
    if (draft && (options.seq === undefined || (draft.sessionId === options.sessionId && draft.seq <= options.seq))) {
      await drafts.delete(doc.id);
    }
    return { status: 'saved', meta: next };
  });
}

/** Guarda un proyecto nuevo. Falla sin escribir nada si falta algún recurso. */
export async function createProject(doc: NoxaraDocument): Promise<ProjectMeta> {
  const meta = metaFromDocument(doc);
  await runTx(['projects', 'documents', 'assets'], 'readwrite', async (tx) => {
    for (const assetId of meta.assetIds) {
      const found = await tx.objectStore('assets').getKey(assetId);
      if (found === undefined) throw new NoxaraError('not-found');
    }
    await tx.objectStore('projects').add(meta);
    await tx.objectStore('documents').add(doc);
  });
  return meta;
}

/** Guarda de una vez un proyecto importado y sus recursos. */
export async function createProjectWithAssets(doc: NoxaraDocument, assets: AssetRecord[]): Promise<ProjectMeta> {
  const meta = metaFromDocument(doc);
  await runTx(['projects', 'documents', 'assets'], 'readwrite', async (tx) => {
    for (const asset of assets) await tx.objectStore('assets').add(asset);
    await tx.objectStore('projects').add(meta);
    await tx.objectStore('documents').add(doc);
  });
  return meta;
}

export async function listProjects(): Promise<ProjectMeta[]> {
  return runTx(['projects'], 'readonly', (tx) => tx.objectStore('projects').getAll());
}

export async function getProject(id: string): Promise<ProjectMeta | undefined> {
  return runTx(['projects'], 'readonly', (tx) => tx.objectStore('projects').get(id));
}

export async function getDocument(id: string): Promise<NoxaraDocument | undefined> {
  const doc = await runTx(['documents'], 'readonly', (tx) => tx.objectStore('documents').get(id));
  return doc ? upgradeStoredDocument(doc) : undefined;
}

/** Lee y modifica los metadatos dentro de una misma transacción. */
async function updateMeta(id: string, change: (meta: ProjectMeta) => ProjectMeta): Promise<ProjectMeta> {
  return runTx(['projects'], 'readwrite', async (tx) => {
    const store = tx.objectStore('projects');
    const meta = await store.get(id);
    if (!meta) throw new NoxaraError('not-found');
    const next = change(meta);
    await store.put(next);
    return next;
  });
}

export async function renameProject(id: string, name: string): Promise<ProjectMeta> {
  const clean = cleanName(name);
  return runTx(['projects', 'documents'], 'readwrite', async (tx) => {
    const projects = tx.objectStore('projects');
    const documents = tx.objectStore('documents');
    const [meta, doc] = [await projects.get(id), await documents.get(id)];
    if (!meta || !doc) throw new NoxaraError('not-found');
    const now = Date.now();
    const next = { ...meta, name: clean, updatedAt: now };
    await projects.put(next);
    await documents.put({ ...doc, name: clean, updatedAt: now });
    return next;
  });
}

export async function duplicateProject(id: string): Promise<ProjectMeta> {
  return runTx(['projects', 'documents'], 'readwrite', async (tx) => {
    const projects = tx.objectStore('projects');
    const documents = tx.objectStore('documents');
    const [meta, doc] = [await projects.get(id), await documents.get(id)];
    if (!meta || !doc) throw new NoxaraError('not-found');
    const copy = cloneDocument(upgradeStoredDocument(doc), fitName(t.projects.copyName(meta.name), meta.name));
    // La miniatura guardada ya lleva las imágenes: la copia la hereda.
    const copyMeta: ProjectMeta = { ...metaFromDocument(copy), ...(meta.mode ? { mode: meta.mode } : {}), folderId: meta.folderId, thumbnail: meta.thumbnail };
    await projects.add(copyMeta);
    await documents.add(copy);
    return copyMeta;
  });
}

export function setFavorite(id: string, favorite: boolean): Promise<ProjectMeta> {
  return updateMeta(id, (meta) => ({ ...meta, favorite }));
}

export function markOpened(id: string): Promise<ProjectMeta> {
  return updateMeta(id, (meta) => ({ ...meta, openedAt: Date.now() }));
}

export function trashProject(id: string): Promise<ProjectMeta> {
  return updateMeta(id, (meta) => ({ ...meta, trashedAt: Date.now() }));
}

export function restoreProject(id: string): Promise<ProjectMeta> {
  return updateMeta(id, (meta) => ({ ...meta, trashedAt: null }));
}

export async function moveToFolder(id: string, folderId: string | null): Promise<ProjectMeta> {
  return runTx(['projects', 'folders'], 'readwrite', async (tx) => {
    if (folderId !== null && !(await tx.objectStore('folders').getKey(folderId))) {
      throw new NoxaraError('folder-not-found');
    }
    const projects = tx.objectStore('projects');
    const meta = await projects.get(id);
    if (!meta) throw new NoxaraError('not-found');
    const next = { ...meta, folderId };
    await projects.put(next);
    return next;
  });
}

/** Borra el proyecto, su documento, sus versiones y los recursos que solo vivían para él. */
async function purge(tx: ContentTx, meta: ProjectMeta): Promise<void> {
  const versions = tx.objectStore('versions');
  const owned = await versions.index('by-project').getAll(projectRange(meta.id));
  for (const version of owned) await versions.delete(version.id);
  await tx.objectStore('projects').delete(meta.id);
  await tx.objectStore('documents').delete(meta.id);
  await tx.objectStore('drafts').delete(meta.id);
  await releaseAssets(tx, [...meta.assetIds, ...owned.flatMap((version) => version.assetIds)]);
}

export async function deleteProjectForever(id: string): Promise<void> {
  await runTx(CONTENT_STORES, 'readwrite', async (tx) => {
    const meta = await tx.objectStore('projects').get(id);
    if (!meta) throw new NoxaraError('not-found');
    await purge(tx, meta);
  });
  clearDraftSync(id);
}

/** Devuelve cuántos proyectos se borraron. */
export async function emptyTrash(): Promise<number> {
  const removed = await runTx(CONTENT_STORES, 'readwrite', async (tx) => {
    const trashed = await tx.objectStore('projects').index('by-trashed').getAll();
    for (const meta of trashed) await purge(tx, meta);
    return trashed.map((meta) => meta.id);
  });
  removed.forEach(clearDraftSync);
  return removed.length;
}
