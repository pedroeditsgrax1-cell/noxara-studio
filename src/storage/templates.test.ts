// Etapa 8: plantillas propias. Guardan una copia con ids propios y cuentan como uso de sus
// recursos: borrar el proyecto de origen no les deja huecos; borrar la plantilla los libera.
import { describe, expect, it } from 'vitest';
import { NoxaraError } from '../core/errors';
import { makeAsset, makeDocument, makeImageDocument } from '../test/helpers';
import { addAssets, assetUsage, getAsset, releaseOrphanMasks, removeAsset } from './assets';
import { createProject, deleteProjectForever } from './projects';
import { deleteTemplate, getTemplate, listTemplates, renameTemplate, saveTemplate } from './templates';

describe('plantillas propias', () => {
  it('guarda una copia con ids propios y se lista de la más reciente a la más antigua', async () => {
    const doc = makeDocument('Origen');
    const first = await saveTemplate({ name: '  Portada  ', doc, thumbnail: '<svg/>', now: 1 });
    const second = await saveTemplate({ name: 'Cierre', doc, thumbnail: '', now: 2 });
    expect(first.name).toBe('Portada');
    expect(first.doc.id).not.toBe(doc.id);
    expect(first.doc.pages[0]?.id).not.toBe(doc.pages[0]?.id);
    expect(first.doc.name).toBe('Portada');
    expect((await listTemplates()).map((record) => record.name)).toEqual(['Cierre', 'Portada']);
    expect((await getTemplate(second.id))?.doc.pages).toHaveLength(1);
  });

  it('renombra y rechaza nombres vacíos', async () => {
    const record = await saveTemplate({ name: 'A', doc: makeDocument(), thumbnail: '' });
    expect((await renameTemplate(record.id, 'B')).name).toBe('B');
    expect((await getTemplate(record.id))?.doc.name).toBe('B');
    await expect(renameTemplate(record.id, '   ')).rejects.toBeInstanceOf(NoxaraError);
    await expect(renameTemplate('no-existe', 'C')).rejects.toBeInstanceOf(NoxaraError);
  });

  it('no se guarda si le falta una imagen', async () => {
    await expect(saveTemplate({ name: 'Rota', doc: makeImageDocument('fantasma'), thumbnail: '' })).rejects.toBeInstanceOf(NoxaraError);
    expect(await listTemplates()).toEqual([]);
  });

  it('conserva la imagen del proyecto borrado y la libera al borrar la plantilla', async () => {
    const asset = makeAsset({ origin: 'project' });
    await addAssets([asset]);
    const doc = makeImageDocument(asset.id);
    await createProject(doc);
    const record = await saveTemplate({ name: 'Con foto', doc, thumbnail: '' });
    expect(record.assetIds).toEqual([asset.id]);
    expect((await assetUsage(asset.id)).templates).toBe(1);

    await deleteProjectForever(doc.id);
    expect(await getAsset(asset.id)).toBeDefined();

    await deleteTemplate(record.id);
    expect(await getAsset(asset.id)).toBeUndefined();
    await expect(deleteTemplate(record.id)).rejects.toBeInstanceOf(NoxaraError);
  });

  it('quitar de la biblioteca una imagen que usa una plantilla la conserva', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    await saveTemplate({ name: 'Logo', doc: makeImageDocument(asset.id), thumbnail: '' });
    expect(await removeAsset(asset.id)).toBe('kept');
    expect((await getAsset(asset.id))?.origin).toBe('project');
  });

  it('una máscara que usa una plantilla no se limpia al cerrar el proyecto', async () => {
    const photo = makeAsset();
    const mask = makeAsset({ origin: 'project', role: 'mask', ownerId: 'proyecto-1' });
    await addAssets([photo, mask]);
    const doc = makeImageDocument(photo.id);
    const image = doc.pages[0]?.objects[0];
    if (image?.type !== 'image') throw new Error('sin imagen');
    image.edit = { ...(await import('../core/photo/types')).neutralEdit(), mask: { src: `asset:${mask.id}`, mode: 'hide', invert: false } } as never;
    await saveTemplate({ name: 'Máscara', doc, thumbnail: '' });
    expect(await releaseOrphanMasks('proyecto-1')).toBe(0);
    expect(await getAsset(mask.id)).toBeDefined();
  });
});
