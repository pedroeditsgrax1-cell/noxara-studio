// Etapa 4: la edición fotográfica y su máscara viajan en el .noxara y se guardan bien.
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { assetIdFromRef, assetRef, collectAssetIds, type FrameObject, type ImageObject, type NoxaraDocument } from '../core/document/model';
import { neutralEdit, type PhotoEdit } from '../core/photo/types';
import { addAssets, getAsset, listLibraryAssets, releaseOrphanMasks } from '../storage/assets';
import { getDb } from '../storage/db';
import { writeDraft } from '../storage/drafts';
import { createProject, getDocument, getProject, saveDocument } from '../storage/projects';
import { listVersions } from '../storage/versions';
import { makeAsset, makeImageDocument } from '../test/helpers';
import { importProjectBytes } from './import';
import { exportProject } from './write';

function editWith(maskId: string | null): PhotoEdit {
  return {
    ...neutralEdit(),
    crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.6 },
    aspect: '4:3',
    quarterTurns: 3,
    straighten: 4.5,
    flipY: true,
    perspective: [0.05, 0.02, 0.97, 0, 1, 1, 0, 0.95],
    adjust: { ...neutralEdit().adjust, contrast: 30, saturation: -100, vignette: -40, levelsWhite: 230 },
    filter: { id: 'cobre', amount: 70 },
    mask: maskId ? { src: assetRef(maskId), inverted: true, mode: 'hide' } : null,
  };
}

function maskAsset(owner: string) {
  return makeAsset({ name: 'Máscara de foto', origin: 'project', category: 'other', role: 'mask', ownerId: owner });
}

async function editedProject(): Promise<{ doc: NoxaraDocument; photoId: string; maskId: string }> {
  const photo = makeAsset();
  const doc = makeImageDocument(photo.id);
  const mask = maskAsset(doc.id);
  await addAssets([photo, mask]);
  const page = doc.pages[0];
  if (!page) throw new Error('sin página');
  const image = page.objects[0] as ImageObject;
  image.edit = editWith(mask.id);
  page.objects.push({
    ...image,
    id: 'marco',
    type: 'frame',
    shape: 'circle',
    fill: '#FFFFFF',
    stroke: null,
    strokeWidth: 0,
    edit: { ...neutralEdit(), adjust: { ...neutralEdit().adjust, exposure: 40 } },
  } as FrameObject);
  page.background = { type: 'image', src: assetRef(photo.id), fit: 'cover', scale: 1, edit: { ...neutralEdit(), flipX: true } };
  await createProject(doc);
  return { doc, photoId: photo.id, maskId: mask.id };
}

describe('edición fotográfica en .noxara', () => {
  it('las ediciones y la máscara hacen la ida y vuelta, y el original queda igual', async () => {
    const { doc, photoId, maskId } = await editedProject();
    const before = new Uint8Array(await ((await getAsset(photoId))?.blob as Blob).arrayBuffer());
    const { blob } = await exportProject(doc.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const files = Object.keys(unzipSync(bytes));
    expect(files).toContain(`assets/${maskId}.png`);
    expect(files).toContain(`assets/${photoId}.png`);

    const meta = await importProjectBytes(bytes);
    const copy = (await getDocument(meta.id)) as NoxaraDocument;
    const [image, frame] = copy.pages[0]?.objects ?? [];
    const edit = (image as ImageObject).edit as PhotoEdit;
    expect({ ...edit, mask: null }).toEqual({ ...editWith(null) });
    expect(edit.mask).toMatchObject({ inverted: true, mode: 'hide' });
    const newMask = assetIdFromRef(edit.mask?.src ?? '') as string;
    expect(newMask).not.toBe(maskId);
    expect((frame as FrameObject).edit?.adjust.exposure).toBe(40);
    expect(copy.pages[0]?.background).toMatchObject({ type: 'image', edit: { flipX: true } });

    // La máscara importada es del proyecto nuevo: no sale en la biblioteca.
    const stored = await getAsset(newMask);
    expect(stored).toMatchObject({ role: 'mask', ownerId: meta.id, origin: 'project' });
    expect((await listLibraryAssets()).some((asset) => asset.id === newMask)).toBe(false);
    expect(meta.assetIds).toContain(newMask);
    for (const id of collectAssetIds(copy)) expect(await getAsset(id)).toBeDefined();

    // El archivo original sigue intacto byte a byte.
    const after = new Uint8Array(await ((await getAsset(photoId))?.blob as Blob).arrayBuffer());
    expect(after).toEqual(before);
  });

  it('un archivo sin la máscara que usa se rechaza', async () => {
    const { doc, maskId } = await editedProject();
    await (await getDb()).delete('assets', maskId);
    await expect(exportProject(doc.id)).rejects.toMatchObject({ code: 'noxara-missing-asset' });
  });
});

describe('vida de las máscaras', () => {
  it('cambiar de máscara no crea una versión por cada trazo', async () => {
    const { doc, maskId } = await editedProject();
    const second = maskAsset(doc.id);
    await addAssets([second]);
    const next = structuredClone(doc);
    const image = next.pages[0]?.objects[0] as ImageObject;
    image.edit = editWith(second.id);
    const meta = await getProject(doc.id);
    const now = (meta?.updatedAt ?? 0) + 1000;
    // El primer guardado crea la versión automática; el segundo llega antes de 5 minutos.
    await saveDocument(doc, { baseRevision: 0, now });
    const before = (await listVersions(doc.id)).length;
    await saveDocument(next, { baseRevision: 1, now: now + 1000 });
    expect((await listVersions(doc.id)).length).toBe(before);
    // La máscara anterior sigue guardada mientras el proyecto está abierto (deshacer la necesita).
    expect(await getAsset(maskId)).toBeDefined();
  });

  it('al cerrar se borran solo las máscaras que ya no usa nadie', async () => {
    const { doc, maskId } = await editedProject();
    const orphan = maskAsset(doc.id);
    const inDraft = maskAsset(doc.id);
    const otherProject = maskAsset('otro-proyecto');
    await addAssets([orphan, inDraft, otherProject]);
    const draftDoc = structuredClone(doc);
    (draftDoc.pages[0]?.objects[0] as ImageObject).edit = editWith(inDraft.id);
    await writeDraft({ projectId: doc.id, sessionId: 's', seq: 1, baseRevision: 0, savedAt: 1, doc: draftDoc });

    expect(await releaseOrphanMasks(doc.id)).toBe(1);
    expect(await getAsset(orphan.id)).toBeUndefined();
    expect(await getAsset(maskId)).toBeDefined();
    expect(await getAsset(inDraft.id)).toBeDefined();
    expect(await getAsset(otherProject.id)).toBeDefined();
  });

  it('al abrir se respeta la máscara que hay en pantalla aunque aún no esté guardada', async () => {
    const { doc } = await editedProject();
    const onScreen = maskAsset(doc.id);
    await addAssets([onScreen]);
    expect(await releaseOrphanMasks(doc.id, [onScreen.id])).toBe(0);
    expect(await getAsset(onScreen.id)).toBeDefined();
  });

  it('una máscara que solo conserva una versión no se borra', async () => {
    const { doc, maskId } = await editedProject();
    const next = structuredClone(doc);
    (next.pages[0]?.objects[0] as ImageObject).edit = null;
    // Con baseRevision null se guarda lo anterior como versión de conflicto.
    await saveDocument(next, { baseRevision: null });
    expect(await releaseOrphanMasks(doc.id)).toBe(0);
    expect(await getAsset(maskId)).toBeDefined();
  });
});
