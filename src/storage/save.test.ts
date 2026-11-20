// Guardado del editor, versiones y borradores.
import { describe, expect, it } from 'vitest';
import { DOCUMENT_SCHEMA_VERSION, assetRef, type ImageObject, type NoxaraDocument, type RectObject } from '../core/document/model';
import { makeAsset, makeDocument } from '../test/helpers';
import { addAssets, getAsset, removeAsset } from './assets';
import { closeDb, getDb } from './db';
import { discardDraft, readDraft, writeDraft } from './drafts';
import {
  createProject,
  deleteProjectForever,
  duplicateProject,
  emptyTrash,
  getDocument,
  getProject,
  renameProject,
  saveDocument,
  setFavorite,
  trashProject,
} from './projects';
import type { DraftRecord } from './types';
import { MAX_VERSIONS_PER_PROJECT, addVersion, listVersions } from './versions';

function rect(id = 'r'): RectObject {
  return {
    id,
    type: 'rect',
    name: 'Caja',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fill: '#000000',
    stroke: null,
    strokeWidth: 0,
    cornerRadius: 0,
    gradient: null,
  };
}

function image(assetId: string, id = 'i'): ImageObject {
  return { ...rect(id), type: 'image', src: assetRef(assetId), fit: 'contain' } as unknown as ImageObject;
}

function withObjects(doc: NoxaraDocument, ...objects: NoxaraDocument['pages'][number]['objects']): NoxaraDocument {
  return { ...doc, pages: doc.pages.map((page, index) => (index === 0 ? { ...page, objects } : page)) };
}

function draftOf(doc: NoxaraDocument, overrides: Partial<DraftRecord> = {}): DraftRecord {
  return { projectId: doc.id, sessionId: 's', seq: 1, baseRevision: 0, savedAt: 1, doc, ...overrides };
}

describe('saveDocument', () => {
  it('actualiza documento y metadatos a la vez', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const doc = makeDocument('Mi diseño');
    await createProject(doc);
    const next = withObjects({ ...doc, width: 500, height: 400 }, image(asset.id));
    next.pages.push({ ...doc.pages[0]!, id: 'p2' });

    const result = await saveDocument(next, { baseRevision: 0, thumbnail: '<svg>con imagen</svg>', now: 5000 });

    expect(result.status).toBe('saved');
    expect(result.meta).toMatchObject({
      updatedAt: 5000,
      pageCount: 2,
      width: 500,
      height: 400,
      thumbnail: '<svg>con imagen</svg>',
      assetIds: [asset.id],
      revision: 1,
    });
    expect((await getDocument(doc.id))?.pages).toHaveLength(2);
    expect((await getDocument(doc.id))?.updatedAt).toBe(5000);
    expect((await getProject(doc.id))?.revision).toBe(1);
  });

  it('sin miniatura genera una de respaldo', async () => {
    const doc = makeDocument();
    await createProject(doc);
    const result = await saveDocument(withObjects(doc, rect()), { baseRevision: 0 });
    expect(result.meta.thumbnail).toContain('<svg');
    expect(result.meta.thumbnail).toContain('<rect');
  });

  it('falla sin escribir nada si el proyecto ya no existe', async () => {
    const doc = makeDocument();
    await expect(saveDocument(doc, { baseRevision: 0 })).rejects.toMatchObject({ code: 'not-found' });
    expect(await getDocument(doc.id)).toBeUndefined();
  });

  it('conserva el nombre que manda en los metadatos', async () => {
    const doc = makeDocument('Original');
    await createProject(doc);
    await renameProject(doc.id, 'Renombrado en otra pestaña');
    await saveDocument(withObjects(doc, rect()), { baseRevision: 0 });
    expect((await getDocument(doc.id))?.name).toBe('Renombrado en otra pestaña');
    expect((await getProject(doc.id))?.name).toBe('Renombrado en otra pestaña');
  });

  it('cambios de metadatos no cuentan como conflicto', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await setFavorite(doc.id, true);
    await renameProject(doc.id, 'Otro');
    const result = await saveDocument(withObjects(doc, rect()), { baseRevision: 0 });
    expect(result.status).toBe('saved');
    expect(result.meta.favorite).toBe(true);
  });

  it('un proyecto de la Etapa 1, sin revisión, se guarda como revisión 0', async () => {
    const doc = makeDocument();
    await createProject(doc);
    const db = await getDb();
    const meta = await db.get('projects', doc.id);
    const { revision: _revision, ...old } = meta!;
    await db.put('projects', old);
    const result = await saveDocument(withObjects(doc, rect()), { baseRevision: 0 });
    expect(result.status).toBe('saved');
    expect(result.meta.revision).toBe(1);
  });
});

describe('conflictos entre pestañas', () => {
  it('detecta que otra pestaña guardó y no pisa nada', async () => {
    const doc = makeDocument();
    await createProject(doc);
    const theirs = withObjects(doc, rect('suyo'));
    await saveDocument(theirs, { baseRevision: 0 });

    const result = await saveDocument(withObjects(doc, rect('mio')), { baseRevision: 0 });

    expect(result.status).toBe('conflict');
    expect((await getDocument(doc.id))?.pages[0]?.objects[0]?.id).toBe('suyo');
    expect((await getProject(doc.id))?.revision).toBe(1);
  });

  it('sobrescribir por elección guarda antes lo de la otra pestaña', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await saveDocument(withObjects(doc, rect('suyo')), { baseRevision: 0 });

    const result = await saveDocument(withObjects(doc, rect('mio')), { baseRevision: null });

    expect(result.status).toBe('saved');
    expect((await getDocument(doc.id))?.pages[0]?.objects[0]?.id).toBe('mio');
    const versions = await listVersions(doc.id);
    expect(versions.find((version) => version.reason === 'conflict')?.doc.pages[0]?.objects[0]?.id).toBe('suyo');
  });
});

describe('versiones', () => {
  async function saved(doc: NoxaraDocument, id: string, revision: number, now: number): Promise<void> {
    await saveDocument(withObjects(doc, rect(id)), { baseRevision: revision, now, versionIntervalMs: 1000 });
  }

  it('guarda lo anterior solo cuando pasó el intervalo', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await saved(doc, 'uno', 0, 1000); // El lienzo estaba vacío: no hay nada que conservar.
    await saved(doc, 'dos', 1, 1100); // Primera foto: lo que había antes de este cambio.
    await saved(doc, 'tres', 2, 1200); // Aún no pasó el intervalo.
    await saved(doc, 'cuatro', 3, 2200);

    const versions = await listVersions(doc.id);
    expect(versions.map((version) => version.doc.pages[0]?.objects[0]?.id)).toEqual(['tres', 'uno']);
  });

  it('la lista viene de la más nueva a la más antigua y conserva la miniatura', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await addVersion(doc, 'manual', '<svg>a</svg>');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await addVersion(doc, 'before-restore', '<svg>b</svg>');
    const versions = await listVersions(doc.id);
    expect(versions.map((version) => version.thumbnail)).toEqual(['<svg>b</svg>', '<svg>a</svg>']);
  });

  it('respeta el límite por proyecto y descarta las más antiguas', async () => {
    const doc = makeDocument();
    await createProject(doc);
    for (let index = 0; index < MAX_VERSIONS_PER_PROJECT + 3; index += 1) {
      await addVersion({ ...doc, name: `v${index}` }, 'manual', '');
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const versions = await listVersions(doc.id);
    expect(versions).toHaveLength(MAX_VERSIONS_PER_PROJECT);
    expect(versions[versions.length - 1]?.doc.name).toBe('v3');
  });

  it('no mezcla versiones de proyectos distintos', async () => {
    const [a, b] = [makeDocument('A'), makeDocument('B')];
    await createProject(a);
    await createProject(b);
    await addVersion(a, 'manual', '');
    expect(await listVersions(a.id)).toHaveLength(1);
    expect(await listVersions(b.id)).toHaveLength(0);
  });

  it('se borran con el proyecto, también al vaciar la papelera', async () => {
    const [a, b] = [makeDocument('A'), makeDocument('B')];
    await createProject(a);
    await createProject(b);
    await addVersion(a, 'manual', '');
    await addVersion(b, 'manual', '');
    await deleteProjectForever(a.id);
    expect(await listVersions(a.id)).toHaveLength(0);
    await trashProject(b.id);
    await emptyTrash();
    expect(await listVersions(b.id)).toHaveLength(0);
  });

  it('una copia del proyecto no hereda las versiones', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await addVersion(doc, 'manual', '');
    const copy = await duplicateProject(doc.id);
    expect(await listVersions(copy.id)).toHaveLength(0);
  });

  it('una imagen propia sigue viva mientras la use una versión', async () => {
    const asset = makeAsset({ origin: 'project' });
    await addAssets([asset]);
    const doc = withObjects(makeDocument(), image(asset.id));
    await createProject(doc);

    const result = await saveDocument(withObjects(doc, rect()), { baseRevision: 0, now: 1000, versionIntervalMs: 1e9 });

    expect(result.meta.assetIds).toEqual([]);
    expect(await getAsset(asset.id)).toBeDefined();
    const versions = await listVersions(doc.id);
    expect(versions[0]?.assetIds).toEqual([asset.id]);
    await deleteProjectForever(doc.id);
    expect(await getAsset(asset.id)).toBeUndefined();
  });

  it('una imagen de la biblioteca nunca se borra con las versiones', async () => {
    const asset = makeAsset({ origin: 'library' });
    await addAssets([asset]);
    const doc = withObjects(makeDocument(), image(asset.id));
    await createProject(doc);
    await addVersion(doc, 'manual', '');
    await deleteProjectForever(doc.id);
    expect(await getAsset(asset.id)).toBeDefined();
  });

  it('quitar de la biblioteca una imagen usada por una versión la conserva', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const doc = makeDocument();
    await createProject(doc);
    await addVersion(withObjects(doc, image(asset.id)), 'manual', '');
    expect(await removeAsset(asset.id)).toBe('kept');
    expect((await getAsset(asset.id))?.origin).toBe('project');
  });

  it('al salir una versión del límite libera las imágenes que solo ella usaba', async () => {
    const asset = makeAsset({ origin: 'project' });
    await addAssets([asset]);
    const doc = makeDocument();
    await createProject(doc);
    await addVersion(withObjects(doc, image(asset.id)), 'manual', '');
    await new Promise((resolve) => setTimeout(resolve, 2));
    for (let index = 0; index < MAX_VERSIONS_PER_PROJECT; index += 1) {
      await addVersion(doc, 'manual', '');
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    expect(await getAsset(asset.id)).toBeUndefined();
  });
});

describe('borradores', () => {
  it('guardar retira el borrador que cubre', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await writeDraft(draftOf(doc, { seq: 3, sessionId: 's' }));
    await saveDocument(doc, { baseRevision: 0, sessionId: 's', seq: 3 });
    expect(await readDraft(doc.id)).toBeUndefined();
  });

  it('un borrador más nuevo que lo guardado sobrevive', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await writeDraft(draftOf(doc, { seq: 5, sessionId: 's' }));
    await saveDocument(doc, { baseRevision: 0, sessionId: 's', seq: 4 });
    expect((await readDraft(doc.id))?.seq).toBe(5);
  });

  it('el borrador de otra sesión sobrevive a un guardado ajeno', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await writeDraft(draftOf(doc, { sessionId: 'otra' }));
    await saveDocument(doc, { baseRevision: 0, sessionId: 's', seq: 9 });
    expect(await readDraft(doc.id)).toBeDefined();
  });

  it('un conflicto no borra el borrador', async () => {
    const doc = makeDocument();
    await createProject(doc);
    await saveDocument(doc, { baseRevision: 0 });
    await writeDraft(draftOf(doc, { seq: 1, sessionId: 's' }));
    await saveDocument(doc, { baseRevision: 0, sessionId: 's', seq: 1 });
    expect(await readDraft(doc.id)).toBeDefined();
  });

  it('se borra con el proyecto y al descartarlo', async () => {
    const [a, b] = [makeDocument('A'), makeDocument('B')];
    await createProject(a);
    await createProject(b);
    await writeDraft(draftOf(a));
    await writeDraft(draftOf(b));
    await deleteProjectForever(a.id);
    await discardDraft(b.id);
    expect(await readDraft(a.id)).toBeUndefined();
    expect(await readDraft(b.id)).toBeUndefined();
  });
});

describe('migración de la base', () => {
  it('abre una base de la Etapa 1 conservando los proyectos', async () => {
    await closeDb();
    const doc = makeDocument('De la etapa 1');
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('noxara', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        const projects = db.createObjectStore('projects', { keyPath: 'id' });
        projects.createIndex('by-folder', 'folderId');
        projects.createIndex('by-trashed', 'trashedAt');
        projects.createIndex('by-asset', 'assetIds', { multiEntry: true });
        db.createObjectStore('documents', { keyPath: 'id' });
        const assets = db.createObjectStore('assets', { keyPath: 'id' });
        assets.createIndex('by-created', 'createdAt');
        db.createObjectStore('folders', { keyPath: 'id' });
        db.createObjectStore('settings', { keyPath: 'key' });
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['projects', 'documents'], 'readwrite');
        tx.objectStore('projects').put({ id: doc.id, name: doc.name, assetIds: [], trashedAt: null, folderId: null });
        tx.objectStore('documents').put({ ...doc, schemaVersion: 1 });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });

    const opened = await getDocument(doc.id);
    expect(opened?.name).toBe('De la etapa 1');
    expect(opened?.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(await listVersions(doc.id)).toEqual([]);
    const db = await getDb();
    expect(db.objectStoreNames.contains('versions')).toBe(true);
    expect(db.objectStoreNames.contains('drafts')).toBe(true);
  });
});
