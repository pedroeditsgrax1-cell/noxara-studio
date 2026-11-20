import { describe, expect, it } from 'vitest';
import { NoxaraError } from '../core/errors';
import { makeAsset, makeDocument, makeImageDocument } from '../test/helpers';
import {
  addAssets,
  assetUsage,
  countAssetUsage,
  findFontByHash,
  getAsset,
  listLibraryAssets,
  moveAssetToFolder,
  removeAsset,
  renameAsset,
} from './assets';
import { createFolder, deleteAssetFolder, deleteFolder, listFolders, renameFolder } from './folders';
import {
  createProject,
  createProjectWithAssets,
  deleteProjectForever,
  duplicateProject,
  emptyTrash,
  getDocument,
  getProject,
  listProjects,
  markOpened,
  moveToFolder,
  renameProject,
  restoreProject,
  setFavorite,
  trashProject,
} from './projects';

function code(error: unknown): string | undefined {
  return error instanceof NoxaraError ? error.code : undefined;
}

describe('proyectos', () => {
  it('crea un proyecto con metadatos y documento separados', async () => {
    const doc = makeDocument('Mi cartel');
    const meta = await createProject(doc);
    expect(meta).toMatchObject({ name: 'Mi cartel', pageCount: 1, favorite: false, trashedAt: null, folderId: null });
    expect(meta.thumbnail).toContain('<svg');
    expect(await getDocument(meta.id)).toEqual(doc);
    expect(await listProjects()).toHaveLength(1);
  });

  it('no crea el proyecto si falta un recurso y no deja restos', async () => {
    await expect(createProject(makeImageDocument('inexistente'))).rejects.toMatchObject({ code: 'not-found' });
    expect(await listProjects()).toHaveLength(0);
  });

  it('renombra metadatos y documento a la vez', async () => {
    const meta = await createProject(makeDocument());
    await renameProject(meta.id, '  Nuevo   nombre ');
    expect((await getProject(meta.id))?.name).toBe('Nuevo nombre');
    expect((await getDocument(meta.id))?.name).toBe('Nuevo nombre');
  });

  it('rechaza nombres vacíos o demasiado largos', async () => {
    const meta = await createProject(makeDocument());
    expect(code(await renameProject(meta.id, '   ').catch((e: unknown) => e))).toBe('name-required');
    expect(code(await renameProject(meta.id, 'x'.repeat(121)).catch((e: unknown) => e))).toBe('name-too-long');
  });

  it('duplica con ids nuevos y conserva la carpeta', async () => {
    const folder = await createFolder('Clientes');
    const original = await createProject(makeDocument('Original'));
    await moveToFolder(original.id, folder.id);
    await setFavorite(original.id, true);

    const copy = await duplicateProject(original.id);
    const [sourceDoc, copyDoc] = [await getDocument(original.id), await getDocument(copy.id)];

    expect(copy.id).not.toBe(original.id);
    expect(copy.name).toBe('Copia de Original');
    expect(copy.folderId).toBe(folder.id);
    expect(copy.favorite).toBe(false);
    expect(copyDoc?.id).toBe(copy.id);
    expect(copyDoc?.pages[0]?.id).not.toBe(sourceDoc?.pages[0]?.id);
  });

  it('marca favoritos y registra la apertura sin tocar la modificación', async () => {
    const meta = await createProject(makeDocument());
    const favorite = await setFavorite(meta.id, true);
    expect(favorite.favorite).toBe(true);
    const opened = await markOpened(meta.id);
    expect(opened.updatedAt).toBe(meta.updatedAt);
  });

  it('falla con un error propio si el proyecto no existe', async () => {
    await expect(duplicateProject('no-existe')).rejects.toMatchObject({ code: 'not-found' });
    await expect(trashProject('no-existe')).rejects.toMatchObject({ code: 'not-found' });
  });
});

describe('papelera', () => {
  it('envía y recupera sin perder datos', async () => {
    const meta = await createProject(makeDocument());
    const trashed = await trashProject(meta.id);
    expect(trashed.trashedAt).not.toBeNull();
    expect(await getDocument(meta.id)).toBeDefined();

    const restored = await restoreProject(meta.id);
    expect(restored.trashedAt).toBeNull();
  });

  it('borra para siempre metadatos y documento', async () => {
    const meta = await createProject(makeDocument());
    await trashProject(meta.id);
    await deleteProjectForever(meta.id);
    expect(await getProject(meta.id)).toBeUndefined();
    expect(await getDocument(meta.id)).toBeUndefined();
  });

  it('borra los recursos que solo pertenecían al proyecto', async () => {
    const asset = makeAsset({ origin: 'project' });
    const meta = await createProjectWithAssets(makeImageDocument(asset.id), [asset]);
    await deleteProjectForever(meta.id);
    expect(await getAsset(asset.id)).toBeUndefined();
  });

  it('conserva un recurso de proyecto mientras otra copia lo use', async () => {
    const asset = makeAsset({ origin: 'project' });
    const meta = await createProjectWithAssets(makeImageDocument(asset.id), [asset]);
    const copy = await duplicateProject(meta.id);

    await deleteProjectForever(meta.id);
    expect(await getAsset(asset.id)).toBeDefined();

    await deleteProjectForever(copy.id);
    expect(await getAsset(asset.id)).toBeUndefined();
  });

  it('nunca borra un recurso de la biblioteca al borrar un proyecto', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const meta = await createProject(makeImageDocument(asset.id));
    await deleteProjectForever(meta.id);
    expect(await getAsset(asset.id)).toBeDefined();
  });

  it('vacía solo lo que está en la papelera', async () => {
    const kept = await createProject(makeDocument('Se queda'));
    const first = await createProject(makeDocument('Uno'));
    const second = await createProject(makeDocument('Dos'));
    await trashProject(first.id);
    await trashProject(second.id);

    expect(await emptyTrash()).toBe(2);
    expect((await listProjects()).map((project) => project.id)).toEqual([kept.id]);
    expect(await getDocument(first.id)).toBeUndefined();
    expect(await emptyTrash()).toBe(0);
  });
});

describe('carpetas', () => {
  it('crea, renombra y lista', async () => {
    const folder = await createFolder(' Clientes ');
    expect(folder.name).toBe('Clientes');
    await renameFolder(folder.id, 'Marcas');
    expect((await listFolders()).map((item) => item.name)).toEqual(['Marcas']);
  });

  it('valida el nombre y la existencia', async () => {
    await expect(createFolder('  ')).rejects.toMatchObject({ code: 'name-required' });
    await expect(renameFolder('no-existe', 'Algo')).rejects.toMatchObject({ code: 'folder-not-found' });
    await expect(deleteFolder('no-existe')).rejects.toMatchObject({ code: 'folder-not-found' });
  });

  it('mueve proyectos y rechaza carpetas inexistentes', async () => {
    const folder = await createFolder('Clientes');
    const meta = await createProject(makeDocument());
    expect((await moveToFolder(meta.id, folder.id)).folderId).toBe(folder.id);
    expect((await moveToFolder(meta.id, null)).folderId).toBeNull();
    await expect(moveToFolder(meta.id, 'no-existe')).rejects.toMatchObject({ code: 'folder-not-found' });
    expect((await getProject(meta.id))?.folderId).toBeNull();
  });

  it('al eliminar una carpeta sus proyectos pasan a la raíz, también los de la papelera', async () => {
    const folder = await createFolder('Temporal');
    const active = await createProject(makeDocument('Activo'));
    const trashed = await createProject(makeDocument('En papelera'));
    await moveToFolder(active.id, folder.id);
    await moveToFolder(trashed.id, folder.id);
    await trashProject(trashed.id);

    expect(await deleteFolder(folder.id)).toBe(2);
    expect(await listFolders()).toHaveLength(0);
    expect((await getProject(active.id))?.folderId).toBeNull();
    expect((await getProject(trashed.id))?.folderId).toBeNull();
    expect((await getProject(trashed.id))?.trashedAt).not.toBeNull();
  });
});

describe('recursos', () => {
  it('guarda el Blob y lo recupera con sus bytes', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const stored = await getAsset(asset.id);
    expect(new Uint8Array(await stored!.blob.arrayBuffer())).toEqual(new Uint8Array(await asset.blob.arrayBuffer()));
  });

  it('borra de verdad un recurso sin usar', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    expect(await removeAsset(asset.id)).toBe('deleted');
    expect(await getAsset(asset.id)).toBeUndefined();
  });

  it('un recurso en uso sale de la biblioteca pero se conserva', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const meta = await createProject(makeImageDocument(asset.id));
    await trashProject(meta.id);

    expect(await countAssetUsage(asset.id)).toBe(1);
    expect(await removeAsset(asset.id)).toBe('kept');
    expect(await listLibraryAssets()).toHaveLength(0);
    expect(await getAsset(asset.id)).toBeDefined();

    await deleteProjectForever(meta.id);
    expect(await getAsset(asset.id)).toBeUndefined();
  });
});

describe('carpetas y uso de recursos', () => {
  it('mueve un recurso a una carpeta y lo devuelve a la raíz al borrarla', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const folder = await createFolder('Clientes', 'assets');
    await moveAssetToFolder(asset.id, folder.id);
    expect((await getAsset(asset.id))?.folderId).toBe(folder.id);
    expect(await deleteAssetFolder(folder.id)).toBe(1);
    expect((await getAsset(asset.id))?.folderId).toBeNull();
    expect(await listFolders('assets')).toEqual([]);
  });

  it('las carpetas de recursos no se mezclan con las de proyectos', async () => {
    await createFolder('Recursos', 'assets');
    await createFolder('Trabajo');
    expect((await listFolders()).map((item) => item.name)).toEqual(['Trabajo']);
    expect((await listFolders('assets')).map((item) => item.name)).toEqual(['Recursos']);
  });

  it('no mueve a una carpeta que no existe', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    await expect(moveAssetToFolder(asset.id, 'nada')).rejects.toMatchObject({ code: 'folder-not-found' });
  });

  it('dice qué proyectos usan un recurso', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const doc = makeImageDocument(asset.id);
    await createProject(doc);
    await trashProject(doc.id);
    expect(await assetUsage(asset.id)).toEqual({ projects: [{ id: doc.id, name: doc.name, trashed: true }], versions: 0, templates: 0 });
  });

  it('renombra un recurso y encuentra una fuente por su huella', async () => {
    const asset = makeAsset({ hash: 'abc' });
    await addAssets([asset]);
    await renameAsset(asset.id, 'Nuevo');
    expect((await getAsset(asset.id))?.name).toBe('Nuevo');
    expect((await findFontByHash('abc'))?.id).toBe(asset.id);
    expect(await findFontByHash('otra')).toBeUndefined();
  });
});
