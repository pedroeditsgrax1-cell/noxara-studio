// Mejora, bloque 7: efectos por clip, transiciones nuevas, golpes y ducking viajan en el .noxara.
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

describe('.noxara del esquema 14', () => {
  it('efectos, transición nueva, golpes, ducking y su nivel van y vuelven', async () => {
    const videoAsset = makeAsset({ type: 'video/mp4', category: 'video', blob: new Blob([MP4_BYTES], { type: 'video/mp4' }), size: MP4_BYTES.length, duration: 4000 });
    const audioAsset = makeAsset({ type: 'audio/wav', category: 'audio', blob: new Blob([WAV_BYTES], { type: 'audio/wav' }), size: WAV_BYTES.length, width: null, height: null, duration: 9000 });
    await addAssets([videoAsset, audioAsset]);
    const doc = makeDocument('Video pro');
    const clip = (id: string, start: number, patch: Partial<VideoObject> = {}): VideoObject => ({
      id, name: id, type: 'video', x: 0, y: 0, width: 640, height: 360, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null,
      src: assetRef(videoAsset.id), fit: 'cover', trimStart: 0, trimEnd: 2000, sourceDuration: 4000, muted: false, volume: 1, loop: false, track: 'V',
      animation: { start, end: start + 2000, enter: null, exit: null, emphasis: null, keyframes: [] }, ...patch,
    });
    const page = doc.pages[0] as NoxaraDocument['pages'][number];
    const meta = await createProject({
      ...doc,
      duckLevel: 0.25,
      pages: [{ ...page, duration: 4000, tracks: [{ id: 'V', kind: 'video', name: '' }], objects: [clip('a', 0, { effects: [{ type: 'glitch', intensity: 80, start: 100, duration: 900 }] }), clip('b', 2000, { transition: { type: 'flash', duration: 600 }, effects: [{ type: 'vignette', intensity: 40, start: 0, duration: null }] })] }],
      audio: [{ id: 'm', name: 'Música', src: assetRef(audioAsset.id), start: 0, trimStart: 0, length: 4000, sourceDuration: 9000, volume: 0.8, fadeIn: 0, fadeOut: 500, beats: [0, 484, 968], duck: true }],
    });
    const { blob } = await exportProject(meta.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(parseNoxara(bytes).document.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const copy = (await getDocument((await importProjectBytes(bytes)).id)) as NoxaraDocument;
    const [a, b] = copy.pages[0]?.objects as VideoObject[];
    expect(a?.effects).toEqual([{ type: 'glitch', intensity: 80, start: 100, duration: 900 }]);
    expect(b?.transition).toEqual({ type: 'flash', duration: 600 });
    expect(b?.effects?.[0]?.type).toBe('vignette');
    expect(copy.duckLevel).toBe(0.25);
    expect(copy.audio?.[0]?.beats).toEqual([0, 484, 968]);
    expect(copy.audio?.[0]?.duck).toBe(true);
  });
});
