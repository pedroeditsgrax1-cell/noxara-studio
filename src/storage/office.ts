// Archivos de Oficina (versión 1.2.3): Excel y Word se guardan en su propio formato (.xlsx y
// .docx), así se descargan tal cual y abren en Microsoft Office.
import { newId } from '../core/ids';
import { NoxaraError } from '../core/errors';
import { runTx } from './db';
import type { OfficeFile, OfficeKind } from './types';

export async function listOfficeFiles(): Promise<OfficeFile[]> {
  const all = await runTx(['office'], 'readonly', (tx) => tx.objectStore('office').getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getOfficeFile(id: string): Promise<OfficeFile> {
  const file = await runTx(['office'], 'readonly', (tx) => tx.objectStore('office').get(id));
  if (!file) throw new NoxaraError('not-found');
  return file;
}

export async function createOfficeFile(name: string, kind: OfficeKind, bytes: ArrayBuffer, now = Date.now()): Promise<OfficeFile> {
  const file: OfficeFile = { id: newId(), name, kind, bytes, size: bytes.byteLength, createdAt: now, updatedAt: now, openedAt: now, trashedAt: null };
  await runTx(['office'], 'readwrite', (tx) => tx.objectStore('office').add(file));
  return file;
}

/** Guarda los bytes nuevos (y el nombre, si cambió). */
export async function saveOfficeFile(id: string, bytes: ArrayBuffer, name?: string, now = Date.now()): Promise<OfficeFile> {
  return runTx(['office'], 'readwrite', async (tx) => {
    const store = tx.objectStore('office');
    const file = await store.get(id);
    if (!file) throw new NoxaraError('not-found');
    const next: OfficeFile = { ...file, bytes, size: bytes.byteLength, updatedAt: now, ...(name ? { name } : {}) };
    await store.put(next);
    return next;
  });
}

export async function updateOfficeFile(id: string, change: (file: OfficeFile) => OfficeFile): Promise<OfficeFile> {
  return runTx(['office'], 'readwrite', async (tx) => {
    const store = tx.objectStore('office');
    const file = await store.get(id);
    if (!file) throw new NoxaraError('not-found');
    const next = change(file);
    await store.put(next);
    return next;
  });
}

export async function deleteOfficeFile(id: string): Promise<void> {
  await runTx(['office'], 'readwrite', (tx) => tx.objectStore('office').delete(id));
}
