// Copia de seguridad de todo (versión 1.2.2): un ZIP con cada proyecto como archivo .noxara y las
// imágenes, fuentes, videos y audios de la Biblioteca. Se restaura en esta u otra computadora.
// Los proyectos que ya existen en esta cuenta no se duplican al restaurar.
import { strToU8, strFromU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { APP_VERSION } from '../core/app-info';
import { extensionForMime, isFontMime } from '../core/assets/types';
import { NoxaraError } from '../core/errors';
import { importProjectBytes } from './import';
import { exportProject } from './write';
import { noxaraFileName } from './format';

export const BACKUP_FORMAT = 'noxara-respaldo';
export const BACKUP_VERSION = 1;
export const BACKUP_INDEX = 'respaldo.json';
/** Más que esto no cabe con seguridad en la memoria del navegador. */
export const MAX_BACKUP_BYTES = 1536 * 1024 * 1024;

export interface BackupIndex {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  createdAt: string;
  proyectos: { archivo: string; id: string; nombre: string; favorito: boolean }[];
  biblioteca: { archivo: string; nombre: string; tipo: string; favorita: boolean }[];
  /** Versión 1.2.3 (opcional): pedidos y ajustes del negocio (precios, costos, stock). */
  pedidos?: unknown[];
  negocio?: unknown;
}

/** Lo mínimo que la copia necesita de cada proyecto y recurso (así se prueba sin base de datos). */
export interface BackupProject {
  id: string;
  name: string;
  favorite: boolean;
}

export interface BackupAsset {
  name: string;
  type: string;
  favorite: boolean;
  blob: Blob;
}

export interface BackupSource {
  projects: readonly BackupProject[];
  library: readonly BackupAsset[];
  /** El .noxara de un proyecto. */
  packProject: (id: string) => Promise<Uint8Array>;
  /** Versión 1.2.3: pedidos y ajustes del negocio, tal cual. */
  orders?: readonly unknown[];
  business?: unknown;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

function stopIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new NoxaraError('export-cancelled');
}

function pad(value: number, total: number): string {
  return String(value).padStart(String(total).length, '0');
}

/** Arma el ZIP. Lo que ya viene comprimido (proyectos, fotos) se guarda tal cual. */
export async function buildBackup(source: BackupSource): Promise<Uint8Array> {
  const total = source.projects.length + source.library.length;
  const files: Zippable = {};
  const index: BackupIndex = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    proyectos: [],
    biblioteca: [],
    ...(source.orders ? { pedidos: [...source.orders] } : {}),
    ...(source.business !== undefined ? { negocio: source.business } : {}),
  };
  let done = 0;
  for (const [position, project] of source.projects.entries()) {
    stopIfCancelled(source.signal);
    const archivo = `proyectos/${pad(position + 1, source.projects.length)} ${noxaraFileName(project.name)}`;
    files[archivo] = [await source.packProject(project.id), { level: 0 }];
    index.proyectos.push({ archivo, id: project.id, nombre: project.name, favorito: project.favorite });
    source.onProgress?.(++done, total);
  }
  for (const [position, asset] of source.library.entries()) {
    stopIfCancelled(source.signal);
    const extension = extensionForMime(asset.type) ?? 'bin';
    const archivo = `biblioteca/${pad(position + 1, source.library.length)}.${extension}`;
    files[archivo] = [new Uint8Array(await asset.blob.arrayBuffer()), { level: 0 }];
    index.biblioteca.push({ archivo, nombre: asset.name, tipo: asset.type, favorita: asset.favorite });
    source.onProgress?.(++done, total);
  }
  files[BACKUP_INDEX] = strToU8(JSON.stringify(index, null, 2));
  return zipSync(files);
}

export interface ReadBackup {
  index: BackupIndex;
  projects: { id: string; name: string; favorite: boolean; bytes: Uint8Array }[];
  library: { name: string; type: string; favorite: boolean; bytes: Uint8Array }[];
  orders: unknown[];
  business: unknown;
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

/** Lee y revisa una copia. Un archivo dañado o de otra app se rechaza entero. */
export function readBackup(bytes: Uint8Array): ReadBackup {
  if (bytes.length > MAX_BACKUP_BYTES) throw new NoxaraError('backup-invalid');
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new NoxaraError('backup-invalid');
  }
  const raw = entries[BACKUP_INDEX];
  if (!raw) throw new NoxaraError('backup-invalid');
  let index: BackupIndex;
  try {
    index = JSON.parse(strFromU8(raw)) as BackupIndex;
  } catch {
    throw new NoxaraError('backup-invalid');
  }
  if (index.format !== BACKUP_FORMAT || !Array.isArray(index.proyectos) || !Array.isArray(index.biblioteca)) {
    throw new NoxaraError('backup-invalid');
  }
  if (index.version > BACKUP_VERSION) throw new NoxaraError('backup-newer');
  const projects: ReadBackup['projects'] = [];
  for (const item of index.proyectos) {
    const file = isText(item?.archivo) ? entries[item.archivo] : undefined;
    if (!file) continue;
    projects.push({ id: String(item.id ?? ''), name: String(item.nombre ?? ''), favorite: item.favorito === true, bytes: file });
  }
  const library: ReadBackup['library'] = [];
  for (const item of index.biblioteca) {
    const file = isText(item?.archivo) ? entries[item.archivo] : undefined;
    if (!file || !isText(item.tipo)) continue;
    library.push({ name: String(item.nombre ?? ''), type: item.tipo, favorite: item.favorita === true, bytes: file });
  }
  return { index, projects, library, orders: Array.isArray(index.pedidos) ? index.pedidos : [], business: index.negocio };
}

/** Nombre del archivo de la copia: «Noxara - copia de seguridad 2026-12-08.zip». */
export function backupFileName(now = new Date()): string {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `Noxara - copia de seguridad ${day}.zip`;
}

// ---- Con la base de datos de la cuenta abierta ----

export interface BackupResult {
  blob: Blob;
  fileName: string;
  projects: number;
  library: number;
}

/** Copia de todos los proyectos (menos la papelera) y de toda la Biblioteca. */
export async function createFullBackup(onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<BackupResult> {
  const [{ listProjects }, { listLibraryAssets }] = await Promise.all([import('../storage/projects'), import('../storage/assets')]);
  const projects = (await listProjects()).filter((project) => project.trashedAt === null);
  // Los archivos internos (máscaras, parches) viajan dentro de cada proyecto.
  const library = await listLibraryAssets();
  const { listOrders, loadBusiness, markBackupDone } = await import('../storage/orders');
  const [orders, business] = await Promise.all([listOrders(), loadBusiness()]);
  const bytes = await buildBackup({
    projects,
    library,
    orders,
    business,
    packProject: async (id) => new Uint8Array(await (await exportProject(id)).blob.arrayBuffer()),
    ...(onProgress ? { onProgress } : {}),
    ...(signal ? { signal } : {}),
  });
  await markBackupDone();
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
    fileName: backupFileName(),
    projects: projects.length,
    library: library.length,
  };
}

export interface RestoreResult {
  projects: number;
  skippedProjects: number;
  library: number;
  skippedLibrary: number;
  failed: number;
}

/**
 * Restaura una copia en la cuenta abierta. Los proyectos que siguen aquí (mismo id) no se
 * repiten, y un recurso igual a uno de la Biblioteca (mismo nombre, tipo y peso) tampoco.
 * Restaurar dos veces la misma copia no duplica nada.
 */
export async function restoreFullBackup(bytes: Uint8Array, onProgress?: (done: number, total: number) => void): Promise<RestoreResult> {
  const backup = readBackup(bytes);
  const [{ getProject, setFavorite }, assets, { prepareAsset }, { mutate }] = await Promise.all([
    import('../storage/projects'),
    import('../storage/assets'),
    import('../features/library/prepare'),
    import('../state/data'),
  ]);
  const result: RestoreResult = { projects: 0, skippedProjects: 0, library: 0, skippedLibrary: 0, failed: 0 };
  const total = backup.projects.length + backup.library.length;
  let done = 0;

  const existing = await assets.listLibraryAssets();
  const known = new Set(existing.map((asset) => `${asset.name}|${asset.type}|${asset.size}`));
  for (const item of backup.library) {
    try {
      const key = `${item.name}|${item.type}|${item.bytes.length}`;
      if (known.has(key)) {
        result.skippedLibrary++;
      } else {
        const extension = extensionForMime(item.type) ?? 'bin';
        const record = await prepareAsset(new File([new Uint8Array(item.bytes)], `${item.name}.${extension}`, { type: item.type }));
        const font = isFontMime(record.type) && record.hash ? await assets.findFontByHash(record.hash) : undefined;
        if (font) {
          result.skippedLibrary++;
        } else {
          record.name = item.name || record.name;
          record.favorite = item.favorite;
          await mutate(() => assets.addAssets([record]));
          known.add(key);
          result.library++;
        }
      }
    } catch {
      result.failed++;
    }
    onProgress?.(++done, total);
  }

  for (const item of backup.projects) {
    try {
      const here = item.id ? await getProject(item.id) : undefined;
      if (here && here.trashedAt === null) {
        result.skippedProjects++;
      } else {
        // Si está en la papelera, vuelve como copia nueva; si no existe, con su id de siempre.
        const meta = await mutate(() => importProjectBytes(item.bytes, here || !item.id ? {} : { id: item.id }));
        if (item.favorite) await mutate(() => setFavorite(meta.id, true));
        result.projects++;
      }
    } catch {
      result.failed++;
    }
    onProgress?.(++done, total);
  }
  // Versión 1.2.3: pedidos que no estén aquí y, si aquí no hay ajustes del negocio, los de la copia.
  try {
    const orderStore = await import('../storage/orders');
    const here = new Set((await orderStore.listOrders()).map((order) => order.id));
    for (const raw of backup.orders) {
      const order = raw as { id?: unknown; items?: unknown };
      if (typeof order?.id === 'string' && Array.isArray(order.items) && !here.has(order.id)) await orderStore.saveOrder(raw as never);
    }
    if (backup.business !== undefined && (await orderStore.loadBusiness()).lastBackupAt === null) {
      await orderStore.saveBusiness(orderStore.parseBusiness(backup.business));
    }
  } catch {
    result.failed++;
  }
  return result;
}
