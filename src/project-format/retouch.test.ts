// Etapa 5: el parche de los objetos eliminados viaja en el .noxara y vive como las máscaras.
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { assetIdFromRef, assetRef, collectAssetIds, type ImageObject, type NoxaraDocument } from '../core/document/model';
import { neutralEdit, type PhotoEdit } from '../core/photo/types';
import { addAssets, getAsset, listLibraryAssets, releaseOrphanMasks } from '../storage/assets';
import { getDb } from '../storage/db';
import { createProject, getDocument, getProject, saveDocument } from '../storage/projects';
import { listVersions } from '../storage/versions';
import { makeAsset, makeImageDocument } from '../test/helpers';
import { importProjectBytes } from './import';
import { exportProject } from './write';

const RECT = { x: 0.2, y: 0.3, width: 0.4, height: 0.25 };

function editWith(patchId: string, maskId: string | null = null): PhotoEdit {
  return {
    ...neutralEdit(),
    crop: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
    adjust: { ...neutralEdit().adjust, exposure: 25 },
    filter: { id: 'jade', amount: 50 },
    mask: maskId ? { src: assetRef(maskId), inverted: false, mode: 'limit' } : null,
    retouch: { src: assetRef(patchId), rect: RECT, format: 2 },
  };
}

function patchAsset(owner: string) {
  return makeAsset({ name: 'Objetos eliminados', origin: 'project', category: 'other', role: 'retouch', ownerId: owner });
}

async function retouchedProject(): Promise<{ doc: NoxaraDocument; photoId: string; patchId: string; maskId: string }> {
  const photo = makeAsset();
  const doc = makeImageDocument(photo.id);
  const patch = patchAsset(doc.id);
  const mask = makeAsset({ name: 'Máscara de foto', origin: 'project', category: 'other', role: 'mask', ownerId: doc.id });
  await addAssets([photo, patch, mask]);
  const image = doc.pages[0]?.objects[0] as ImageObject;
  image.edit = editWith(patch.id, mask.id);
  await createProject(doc);
  return { doc, photoId: photo.id, patchId: patch.id, maskId: mask.id };
}

describe('objetos eliminados en .noxara', () => {
  it('el parche hace la ida y vuelta con id nuevo, junto a la máscara, y el original no cambia', async () => {
    const { doc, photoId, patchId, maskId } = await retouchedProject();
    const before = new Uint8Array(await ((await getAsset(photoId))?.blob as Blob).arrayBuffer());
    const { blob } = await exportProject(doc.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const files = Object.keys(unzipSync(bytes));
    expect(files).toContain(`assets/${patchId}.png`);
    expect(files).toContain(`assets/${maskId}.png`);

    const meta = await importProjectBytes(bytes);
    const copy = (await getDocument(meta.id)) as NoxaraDocument;
    const edit = (copy.pages[0]?.objects[0] as ImageObject).edit as PhotoEdit;
    expect(edit.retouch?.rect).toEqual(RECT);
    expect(edit.adjust.exposure).toBe(25);
    const newPatch = assetIdFromRef(edit.retouch?.src ?? '') as string;
    const newMask = assetIdFromRef(edit.mask?.src ?? '') as string;
    expect(newPatch).not.toBe(patchId);
    expect(await getAsset(newPatch)).toMatchObject({ role: 'retouch', ownerId: meta.id, origin: 'project', name: 'Objetos eliminados' });
    expect(await getAsset(newMask)).toMatchObject({ role: 'mask', ownerId: meta.id });
    expect((await listLibraryAssets()).some((asset) => asset.id === newPatch)).toBe(false);
    expect(meta.assetIds).toContain(newPatch);
    for (const id of collectAssetIds(copy)) expect(await getAsset(id)).toBeDefined();
    // Los bytes del parche viajan tal cual.
    const sent = new Uint8Array(await ((await getAsset(patchId))?.blob as Blob).arrayBuffer());
    const received = new Uint8Array(await ((await getAsset(newPatch))?.blob as Blob).arrayBuffer());
    expect(received).toEqual(sent);

    const after = new Uint8Array(await ((await getAsset(photoId))?.blob as Blob).arrayBuffer());
    expect(after).toEqual(before);
  });

  it('un archivo sin el parche que usa no se exporta a medias', async () => {
    const { doc, patchId } = await retouchedProject();
    await (await getDb()).delete('assets', patchId);
    await expect(exportProject(doc.id)).rejects.toMatchObject({ code: 'noxara-missing-asset' });
  });
});

describe('vida de los parches', () => {
  it('aceptar otra eliminación no crea una versión y el parche anterior sigue para deshacer', async () => {
    const { doc, patchId } = await retouchedProject();
    const second = patchAsset(doc.id);
    await addAssets([second]);
    const next = structuredClone(doc);
    (next.pages[0]?.objects[0] as ImageObject).edit = editWith(second.id);
    const meta = await getProject(doc.id);
    const now = (meta?.updatedAt ?? 0) + 1000;
    await saveDocument(doc, { baseRevision: 0, now });
    const before = (await listVersions(doc.id)).length;
    await saveDocument(next, { baseRevision: 1, now: now + 1000 });
    expect((await listVersions(doc.id)).length).toBe(before);
    expect(await getAsset(patchId)).toBeDefined();
  });

  it('al cerrar se borran los parches que ya no usa nadie, como las máscaras', async () => {
    const { doc, patchId } = await retouchedProject();
    const orphan = patchAsset(doc.id);
    const otherProject = patchAsset('otro-proyecto');
    await addAssets([orphan, otherProject]);
    expect(await releaseOrphanMasks(doc.id)).toBe(1);
    expect(await getAsset(orphan.id)).toBeUndefined();
    expect(await getAsset(patchId)).toBeDefined();
    expect(await getAsset(otherProject.id)).toBeDefined();
  });

  it('quitar lo eliminado: el parche sigue mientras una versión lo use (restaurarla no deja hueco)', async () => {
    const { doc, patchId } = await retouchedProject();
    const next = structuredClone(doc);
    (next.pages[0]?.objects[0] as ImageObject).edit = { ...editWith(patchId), retouch: null };
    await saveDocument(next, { baseRevision: 0 });
    // El primer guardado fotografía lo anterior como versión automática, que usa el parche.
    expect((await listVersions(doc.id)).length).toBe(1);
    expect((await getProject(doc.id))?.assetIds).not.toContain(patchId);
    expect(await releaseOrphanMasks(doc.id)).toBe(0);
    expect(await getAsset(patchId)).toBeDefined();
  });
});
