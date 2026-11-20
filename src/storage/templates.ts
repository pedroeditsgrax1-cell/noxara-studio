// Plantillas propias («Mis plantillas», Etapa 8). Viven en su almacén y cuentan como uso de sus
// recursos: borrar el proyecto del que salieron no les deja huecos. Las plantillas incluidas en
// la app no se tocan: son código, no datos.
import { cloneDocument } from '../core/document/create';
import { collectAssetIds, type NoxaraDocument } from '../core/document/model';
import { upgradeStoredDocument } from '../core/document/validate';
import { NoxaraError } from '../core/errors';
import { newId } from '../core/ids';
import { cleanName } from '../core/names';
import { runTx } from './db';
import type { TemplateRecord } from './types';
import { CONTENT_STORES, releaseAssets } from './versions';

export const MAX_TEMPLATES = 500;

function upgraded(record: TemplateRecord): TemplateRecord {
  return { ...record, doc: upgradeStoredDocument(record.doc) };
}

/** Guarda una copia del documento (con ids propios) como plantilla. */
export async function saveTemplate(input: { name: string; doc: NoxaraDocument; thumbnail: string; now?: number }): Promise<TemplateRecord> {
  const name = cleanName(input.name);
  const now = input.now ?? Date.now();
  const doc = cloneDocument(input.doc, name);
  const record: TemplateRecord = {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    doc,
    thumbnail: input.thumbnail,
    assetIds: collectAssetIds(doc),
  };
  await runTx(['templates', 'assets'], 'readwrite', async (tx) => {
    if ((await tx.objectStore('templates').count()) >= MAX_TEMPLATES) throw new NoxaraError('templates-full');
    for (const assetId of record.assetIds) {
      if ((await tx.objectStore('assets').getKey(assetId)) === undefined) throw new NoxaraError('not-found');
    }
    await tx.objectStore('templates').add(record);
  });
  return record;
}

/** Plantillas propias, de la más reciente a la más antigua. */
export async function listTemplates(): Promise<TemplateRecord[]> {
  const all = await runTx(['templates'], 'readonly', (tx) => tx.objectStore('templates').getAll());
  return all.map(upgraded).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getTemplate(id: string): Promise<TemplateRecord | undefined> {
  const record = await runTx(['templates'], 'readonly', (tx) => tx.objectStore('templates').get(id));
  return record ? upgraded(record) : undefined;
}

export async function renameTemplate(id: string, name: string): Promise<TemplateRecord> {
  const clean = cleanName(name);
  return runTx(['templates'], 'readwrite', async (tx) => {
    const store = tx.objectStore('templates');
    const record = await store.get(id);
    if (!record) throw new NoxaraError('not-found');
    const next = { ...record, name: clean, doc: { ...record.doc, name: clean }, updatedAt: Date.now() };
    await store.put(next);
    return next;
  });
}

/** Borra la plantilla y los recursos que ya solo vivían para ella. */
export async function deleteTemplate(id: string): Promise<void> {
  await runTx(CONTENT_STORES, 'readwrite', async (tx) => {
    const store = tx.objectStore('templates');
    const record = await store.get(id);
    if (!record) throw new NoxaraError('not-found');
    await store.delete(id);
    await releaseAssets(tx, record.assetIds);
  });
}
