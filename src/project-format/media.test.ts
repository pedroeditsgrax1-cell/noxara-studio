import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { assetIdFromRef, assetRef, collectAssetIds, type NoxaraDocument, type VideoObject } from '../core/document/model';
import { addAssets, getAsset } from '../storage/assets';
import { createProject, getDocument } from '../storage/projects';
import { makeAsset, makeDocument } from '../test/helpers';
import { importProjectBytes } from './import';
import { parseNoxara } from './read';
import { exportProject } from './write';

/** Cabeceras reales de cada contenedor y relleno: basta para reconocerlos (no se reproducen aquí). */
const MP4_BYTES = new Uint8Array([0, 0, 0, 0x18, ...[...'ftypisom'].map((c) => c.charCodeAt(0)), 0, 0, 2, 0, 1, 2, 3, 4]);
const WAV_BYTES = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([36, 0, 0, 0], [...'WAVEfmt '].map((c) => c.charCodeAt(0)), [16, 0, 0, 0]));

function mediaDocument(videoId: string, audioId: string): NoxaraDocument {
  const doc = makeDocument('Con vídeo');
  const video: VideoObject = {
    id: 'v1',
    name: 'Clip',
    type: 'video',
    x: 10,
    y: 20,
    width: 640,
    height: 360,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    src: assetRef(videoId),
    fit: 'cover',
    trimStart: 500,
    trimEnd: 2500,
    sourceDuration: 3000,
    muted: false,
    volume: 0.7,
    loop: true,
    animation: {
      start: 250,
      end: null,
      enter: { type: 'zoom', direction: 'left', duration: 600, easing: 'ease-out' },
      exit: null,
      emphasis: { type: 'pulse', duration: 1200 },
      keyframes: [{ id: 'k1', time: 1000, dx: 30, dy: 0, scale: 1.2, rotation: 5, opacity: 1, easing: 'linear' }],
    },
  };
  const page = doc.pages[0] as NoxaraDocument['pages'][number];
  return {
    ...doc,
    pages: [{ ...page, duration: 4200, objects: [video] }],
    audio: [{ id: 'a1', name: 'Música', src: assetRef(audioId), start: 100, trimStart: 0, length: 4000, sourceDuration: 9000, volume: 0.6, fadeIn: 300, fadeOut: 800 }],
  };
}

describe('.noxara con vídeo, audio y animación (Etapa 9)', () => {
  it('todo viaja, con ids nuevos, y el vídeo y el audio son obligatorios', async () => {
    const videoAsset = makeAsset({ type: 'video/mp4', category: 'video', blob: new Blob([MP4_BYTES], { type: 'video/mp4' }), size: MP4_BYTES.length, duration: 3000 });
    const audioAsset = makeAsset({ type: 'audio/wav', category: 'audio', blob: new Blob([WAV_BYTES], { type: 'audio/wav' }), size: WAV_BYTES.length, width: null, height: null, duration: 9000 });
    await addAssets([videoAsset, audioAsset]);
    const meta = await createProject(mediaDocument(videoAsset.id, audioAsset.id));
    expect([...meta.assetIds].sort()).toEqual([videoAsset.id, audioAsset.id].sort());

    const { blob } = await exportProject(meta.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const names = Object.keys(unzipSync(bytes)).sort();
    expect(names).toEqual(['assets/' + audioAsset.id + '.wav', 'assets/' + videoAsset.id + '.mp4', 'document.json', 'manifest.json'].sort());
    const parsed = parseNoxara(bytes);
    expect(parsed.assets.map((asset) => asset.type).sort()).toEqual(['audio/wav', 'video/mp4']);

    const copy = await importProjectBytes(bytes);
    const doc = (await getDocument(copy.id)) as NoxaraDocument;
    const video = doc.pages[0]?.objects[0] as VideoObject;
    expect(doc.pages[0]?.duration).toBe(4200);
    expect(video).toMatchObject({ type: 'video', trimStart: 500, trimEnd: 2500, loop: true, volume: 0.7 });
    expect(video.animation?.keyframes[0]).toMatchObject({ dx: 30, scale: 1.2 });
    expect(video.animation?.emphasis).toEqual({ type: 'pulse', duration: 1200 });
    expect(doc.audio?.[0]).toMatchObject({ name: 'Música', fadeOut: 800 });
    expect(doc.audio?.[0]?.id).not.toBe('a1');
    expect(assetIdFromRef(video.src)).not.toBe(videoAsset.id);
    for (const id of collectAssetIds(doc)) expect(await getAsset(id)).toBeDefined();
    const newVideo = await getAsset(assetIdFromRef(video.src) as string);
    expect(newVideo).toMatchObject({ type: 'video/mp4', category: 'video', origin: 'project' });
  });

  it('rechaza un vídeo que no está en el archivo o cuyo contenido no es un vídeo', async () => {
    const videoAsset = makeAsset({ type: 'video/mp4', category: 'video', blob: new Blob([MP4_BYTES], { type: 'video/mp4' }), size: MP4_BYTES.length });
    const audioAsset = makeAsset({ type: 'audio/wav', category: 'audio', blob: new Blob([WAV_BYTES], { type: 'audio/wav' }), size: WAV_BYTES.length });
    await addAssets([videoAsset, audioAsset]);
    const meta = await createProject(mediaDocument(videoAsset.id, audioAsset.id));
    const { blob } = await exportProject(meta.id);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const { zipSync } = await import('fflate');
    const withoutVideo = { ...files };
    delete withoutVideo[`assets/${videoAsset.id}.mp4`];
    expect(() => parseNoxara(zipSync(withoutVideo))).toThrow(expect.objectContaining({ code: 'noxara-missing-asset' }));
    const fake = { ...files, [`assets/${videoAsset.id}.mp4`]: WAV_BYTES };
    expect(() => parseNoxara(zipSync(fake))).toThrow(expect.objectContaining({ code: 'noxara-damaged' }));
  });
});
