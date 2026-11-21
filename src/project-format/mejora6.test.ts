// Mejora, bloque 6: «Conservar el tono» desactivado viaja en el .noxara (video y audio).
import { describe, expect, it } from 'vitest';
import { assetRef, DOCUMENT_SCHEMA_VERSION, type NoxaraDocument, type VideoObject } from '../core/document/model';
import { addAssets } from '../storage/assets';
import { createProject, getDocument } from '../storage/projects';
import { makeAsset, makeDocument } from '../test/helpers';
import { importProjectBytes } from './import';
import { parseNoxara } from './read';
import { exportProject } from './write';

const MP4_BYTES = new Uint8Array([0, 0, 0, 0x18, ...[...'ftypisom'].map((c) => c.charCodeAt(0)), 0, 0, 2, 0, 1, 2, 3, 4]);
const WAV_BYTES = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([36, 0, 0, 0], [...'WAVEfmt '].map((c) => c.charCodeAt(0)), [16, 0, 0, 0]));

describe('.noxara con «Conservar el tono»', () => {
  it('el valor desactivado va y vuelve; el activado no se guarda', async () => {
    const videoAsset = makeAsset({ type: 'video/mp4', category: 'video', blob: new Blob([MP4_BYTES], { type: 'video/mp4' }), size: MP4_BYTES.length, duration: 4000 });
    const audioAsset = makeAsset({ type: 'audio/wav', category: 'audio', blob: new Blob([WAV_BYTES], { type: 'audio/wav' }), size: WAV_BYTES.length, width: null, height: null, duration: 9000 });
    await addAssets([videoAsset, audioAsset]);
    const doc = makeDocument('Tono');
    const video: VideoObject = {
      id: 'v1',
      name: 'Clip',
      type: 'video',
      x: 0,
      y: 0,
      width: 640,
      height: 360,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      shadow: null,
      src: assetRef(videoAsset.id),
      fit: 'cover',
      trimStart: 0,
      trimEnd: 4000,
      sourceDuration: 4000,
      muted: false,
      volume: 1,
      loop: false,
      speed: 2,
      keepPitch: false,
    };
    const page = doc.pages[0] as NoxaraDocument['pages'][number];
    const meta = await createProject({
      ...doc,
      pages: [{ ...page, duration: 2000, objects: [video] }],
      audio: [
        { id: 'a1', name: 'Agudo', src: assetRef(audioAsset.id), start: 0, trimStart: 0, length: 2000, sourceDuration: 9000, volume: 1, fadeIn: 0, fadeOut: 0, speed: 2, keepPitch: false },
        { id: 'a2', name: 'Natural', src: assetRef(audioAsset.id), start: 0, trimStart: 0, length: 4000, sourceDuration: 9000, volume: 1, fadeIn: 0, fadeOut: 0, speed: 0.5 },
      ],
    });
    const { blob } = await exportProject(meta.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(parseNoxara(bytes).document.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const copy = (await getDocument((await importProjectBytes(bytes)).id)) as NoxaraDocument;
    expect((copy.pages[0]?.objects[0] as VideoObject).keepPitch).toBe(false);
    const byName = new Map((copy.audio ?? []).map((clip) => [clip.name, clip]));
    expect(byName.get('Agudo')?.keepPitch).toBe(false);
    expect(byName.get('Natural')).not.toHaveProperty('keepPitch');
  });
});
