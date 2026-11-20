// Borradores de recuperación: lo editado que aún no llegó a guardarse.
// Se escriben en IndexedDB tras cada cambio y, al cerrar la página, también en
// localStorage, que es la única escritura síncrona con garantía de terminar.
import { upgradeStoredDocument } from '../core/document/validate';
import { runTx } from './db';
import type { DraftRecord } from './types';

const SYNC_PREFIX = 'noxara-borrador:';

export async function writeDraft(draft: DraftRecord): Promise<void> {
  await runTx(['drafts'], 'readwrite', (tx) => tx.objectStore('drafts').put(draft));
}

/** Escritura síncrona de último momento. Falla en silencio si no hay espacio. */
export function writeDraftSync(draft: DraftRecord): void {
  try {
    localStorage.setItem(`${SYNC_PREFIX}${draft.projectId}`, JSON.stringify(draft));
  } catch {
    // Queda el borrador de IndexedDB.
  }
}

function readDraftSync(projectId: string): DraftRecord | undefined {
  try {
    const text = localStorage.getItem(`${SYNC_PREFIX}${projectId}`);
    return text ? (JSON.parse(text) as DraftRecord) : undefined;
  } catch {
    return undefined;
  }
}

export function clearDraftSync(projectId: string): void {
  try {
    localStorage.removeItem(`${SYNC_PREFIX}${projectId}`);
  } catch {
    // Nada que limpiar.
  }
}

/** El borrador más reciente de los dos almacenes. */
export async function readDraft(projectId: string): Promise<DraftRecord | undefined> {
  const stored = await runTx(['drafts'], 'readonly', (tx) => tx.objectStore('drafts').get(projectId));
  const sync = readDraftSync(projectId);
  const newest = stored && sync ? (sync.savedAt > stored.savedAt ? sync : stored) : (stored ?? sync);
  return newest ? { ...newest, doc: upgradeStoredDocument(newest.doc) } : undefined;
}

export async function discardDraft(projectId: string): Promise<void> {
  clearDraftSync(projectId);
  await runTx(['drafts'], 'readwrite', (tx) => tx.objectStore('drafts').delete(projectId));
}
