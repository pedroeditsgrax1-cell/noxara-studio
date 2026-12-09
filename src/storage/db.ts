// Base de datos IndexedDB con migraciones versionadas.
import type { Order } from '../core/orders/model';
import { deleteDB, openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { NoxaraError } from '../core/errors';
import type {
  AssetRecord,
  DocumentVersion,
  DraftRecord,
  Folder,
  ProjectMeta,
  SettingRecord,
  StoredDocument,
  OfficeFile,
  TemplateRecord,
} from './types';

export const DB_NAME = 'noxara';

/**
 * Versión 1.2.2: cada cuenta tiene su propia base en este equipo (y el invitado una que se
 * borra). Se elige al arrancar, antes de abrir la base; por omisión, la de siempre.
 */
let databaseName = DB_NAME;

export function setDatabaseName(name: string): void {
  if (connection && name !== databaseName) throw new Error('La base ya está abierta: el nombre se elige al arrancar.');
  databaseName = name;
}

export function currentDatabaseName(): string {
  return databaseName;
}

/** Borra una base completa (la del invitado). Si otra pestaña la tiene abierta, espera a que la suelte. */
export async function deleteDatabase(name: string): Promise<void> {
  if (name === databaseName) await closeDb();
  await deleteDB(name);
}

export interface NoxaraSchema extends DBSchema {
  projects: {
    key: string;
    value: ProjectMeta;
    indexes: { 'by-folder': string; 'by-trashed': number; 'by-asset': string };
  };
  documents: { key: string; value: StoredDocument };
  assets: { key: string; value: AssetRecord; indexes: { 'by-created': number } };
  folders: { key: string; value: Folder };
  settings: { key: string; value: SettingRecord };
  versions: {
    key: string;
    value: DocumentVersion;
    indexes: { 'by-project': [string, number]; 'by-asset': string };
  };
  drafts: { key: string; value: DraftRecord };
  /** Etapa 8: plantillas propias («Mis plantillas»). */
  templates: { key: string; value: TemplateRecord; indexes: { 'by-asset': string } };
  /** Versión 1.2.3: archivos de Oficina (Excel y Word), guardados en su propio formato. */
  office: { key: string; value: OfficeFile };
  /** Versión 1.2.3: pedidos y clientes del negocio. */
  orders: { key: string; value: Order };
}

type Database = IDBPDatabase<NoxaraSchema>;

// Cada posición es una versión de la base. Nunca se editan las ya publicadas: se añade otra.
const MIGRATIONS: ReadonlyArray<(db: Database) => void> = [
  (db) => {
    const projects = db.createObjectStore('projects', { keyPath: 'id' });
    projects.createIndex('by-folder', 'folderId');
    projects.createIndex('by-trashed', 'trashedAt');
    projects.createIndex('by-asset', 'assetIds', { multiEntry: true });
    db.createObjectStore('documents', { keyPath: 'id' });
    const assets = db.createObjectStore('assets', { keyPath: 'id' });
    assets.createIndex('by-created', 'createdAt');
    db.createObjectStore('folders', { keyPath: 'id' });
    db.createObjectStore('settings', { keyPath: 'key' });
  },
  // Etapa 2: historial de versiones y borradores de recuperación.
  (db) => {
    const versions = db.createObjectStore('versions', { keyPath: 'id' });
    versions.createIndex('by-project', ['projectId', 'createdAt']);
    versions.createIndex('by-asset', 'assetIds', { multiEntry: true });
    db.createObjectStore('drafts', { keyPath: 'projectId' });
  },
  // Etapa 8: plantillas propias. El índice dice qué plantillas usan cada recurso.
  (db) => {
    const templates = db.createObjectStore('templates', { keyPath: 'id' });
    templates.createIndex('by-asset', 'assetIds', { multiEntry: true });
  },
  // Versión 1.2.3: archivos de Oficina (.xlsx y .docx), con sus bytes tal cual.
  (db) => {
    db.createObjectStore('office', { keyPath: 'id' });
  },
  // Versión 1.2.3: pedidos (cliente, qué pidió, si pagó y en qué va).
  (db) => {
    db.createObjectStore('orders', { keyPath: 'id' });
  },
];

let connection: Promise<Database> | null = null;

function open(): Promise<Database> {
  return openDB<NoxaraSchema>(databaseName, MIGRATIONS.length, {
    upgrade(db, oldVersion) {
      for (let version = oldVersion; version < MIGRATIONS.length; version += 1) {
        MIGRATIONS[version]?.(db);
      }
    },
    // Otra pestaña necesita migrar: cerramos para no bloquearla.
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
      connection = null;
    },
    terminated() {
      connection = null;
    },
  });
}

export function getDb(): Promise<Database> {
  if (!connection) {
    const attempt = open().catch((error: unknown) => {
      connection = null;
      throw translateStorageError(error, 'storage-unavailable');
    });
    connection = attempt;
  }
  return connection;
}

/** Solo para pruebas: cierra la conexión actual. */
export async function closeDb(): Promise<void> {
  const current = connection;
  connection = null;
  if (current) (await current).close();
}

function translateStorageError(error: unknown, fallback?: 'storage-unavailable'): unknown {
  if (error instanceof NoxaraError) return error;
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new NoxaraError('storage-full');
  }
  return fallback ? new NoxaraError(fallback) : error;
}

/**
 * Ejecuta `work` en una sola transacción: o se aplica todo o no se aplica nada.
 * Dentro de `work` solo se puede esperar a IndexedDB.
 */
export async function runTx<
  Names extends ArrayLike<StoreNames<NoxaraSchema>>,
  Mode extends IDBTransactionMode,
  Result,
>(
  stores: Names,
  mode: Mode,
  work: (tx: IDBPTransaction<NoxaraSchema, Names, Mode>) => Promise<Result>,
): Promise<Result> {
  const db = await getDb();
  const tx = db.transaction(stores, mode);
  try {
    const result = await work(tx);
    await tx.done;
    return result;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Ya estaba terminada.
    }
    await tx.done.catch(() => undefined);
    throw translateStorageError(error);
  }
}
