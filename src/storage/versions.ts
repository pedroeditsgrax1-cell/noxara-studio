// Historial persistente de versiones de un proyecto. Las fotos viven en su propio almacén:
// se borran con el proyecto y nunca viajan en el .noxara.
import type { IDBPTransaction, StoreNames } from 'idb';
import { collectAssetIds, type NoxaraDocument } from '../core/document/model';
import { upgradeStoredDocument } from '../core/document/validate';
import { newId } from '../core/ids';
import { runTx, type NoxaraSchema } from './db';
import type { DocumentVersion, VersionReason } from './types';

/** Tiempo mínimo entre versiones automáticas. */
export const VERSION_INTERVAL_MS = 5 * 60 * 1000;
export const MAX_VERSIONS_PER_PROJECT = 30;

export type ContentStores = ('projects' | 'documents' | 'assets' | 'versions' | 'drafts' | 'templates')[] &
  ArrayLike<StoreNames<NoxaraSchema>>;
export type ContentTx = IDBPTransaction<NoxaraSchema, ContentStores, 'readwrite'>;

/**
 * Toda operación que toca varios de estos almacenes usa esta única lista. Desde la Etapa 8
 * incluye las plantillas propias: también conservan los recursos que usan.
 */
export const CONTENT_STORES: ContentStores = ['projects', 'documents', 'assets', 'versions', 'drafts', 'templates'];

export function projectRange(projectId: string): IDBKeyRange {
  return IDBKeyRange.bound([projectId, 0], [projectId, Number.MAX_SAFE_INTEGER]);
}

export interface NewVersion {
  doc: NoxaraDocument;
  reason: VersionReason;
  thumbnail: string;
  createdAt: number;
}

/** Fecha de la versión más reciente, o null si no hay ninguna. */
export async function latestVersionAt(tx: ContentTx, projectId: string): Promise<number | null> {
  const cursor = await tx.objectStore('versions').index('by-project').openKeyCursor(projectRange(projectId), 'prev');
  return cursor ? (cursor.key[1] as number) : null;
}

/** Borra un recurso de origen `project` si ya nadie lo necesita. */
export async function releaseAssets(tx: ContentTx, assetIds: Iterable<string>): Promise<void> {
  const projects = tx.objectStore('projects').index('by-asset');
  const versions = tx.objectStore('versions').index('by-asset');
  const templates = tx.objectStore('templates').index('by-asset');
  const assets = tx.objectStore('assets');
  for (const assetId of new Set(assetIds)) {
    if ((await projects.count(assetId)) > 0 || (await versions.count(assetId)) > 0 || (await templates.count(assetId)) > 0) continue;
    const asset = await assets.get(assetId);
    if (asset?.origin === 'project') await assets.delete(assetId);
  }
}

/** Añade una versión y descarta las más antiguas por encima del límite. */
export async function addVersionInTx(tx: ContentTx, version: NewVersion, max = MAX_VERSIONS_PER_PROJECT): Promise<DocumentVersion> {
  const store = tx.objectStore('versions');
  const record: DocumentVersion = {
    id: newId(),
    projectId: version.doc.id,
    createdAt: version.createdAt,
    reason: version.reason,
    doc: version.doc,
    thumbnail: version.thumbnail,
    assetIds: collectAssetIds(version.doc),
  };
  await store.add(record);
  const existing = await store.index('by-project').getAll(projectRange(record.projectId));
  const excess = existing.slice(0, Math.max(0, existing.length - max));
  for (const old of excess) await store.delete(old.id);
  await releaseAssets(tx, excess.flatMap((old) => old.assetIds));
  return record;
}

/** Guarda una foto del documento indicado: restaurar la usa para no perder lo actual. */
export async function addVersion(doc: NoxaraDocument, reason: VersionReason, thumbnail: string): Promise<DocumentVersion> {
  return runTx(CONTENT_STORES, 'readwrite', (tx) =>
    addVersionInTx(tx, { doc, reason, thumbnail, createdAt: Date.now() }),
  );
}

/** Versiones de un proyecto, de la más nueva a la más antigua. */
export async function listVersions(projectId: string): Promise<DocumentVersion[]> {
  const versions = await runTx(['versions'], 'readonly', (tx) =>
    tx.objectStore('versions').index('by-project').getAll(projectRange(projectId)),
  );
  return versions.reverse().map((version) => ({ ...version, doc: upgradeStoredDocument(version.doc) }));
}
