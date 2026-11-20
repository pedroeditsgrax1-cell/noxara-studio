import { describe, expect, it } from 'vitest';
import { mediaMatches, sniffMedia, isImageMime, isMediaMime, maxBytesFor, MAX_VIDEO_BYTES, MAX_AUDIO_BYTES } from '../assets/types';
import { renderPageSvg } from '../preview/svg';
import { DOCUMENT_SCHEMA_VERSION, MAX_AUDIO_CLIPS, collectAssetIds, collectMediaIds, pageDuration, type NoxaraDocument } from './model';
import { parseDocument, upgradeStoredDocument } from './validate';

const rect = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: id,
  type: 'rect',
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
  gradient: null,
  cornerRadius: 0,
  ...extra,
});

const videoObject = (extra: Record<string, unknown> = {}) => ({
  ...rect('v'),
  type: 'video',
  src: 'asset:vid',
  fit: 'cover',
  trimStart: 0,
  trimEnd: 2000,
  sourceDuration: 2000,
  muted: false,
  volume: 1,
  loop: true,
  ...extra,
});

/** Un documento guardado con el esquema 7 (Etapa 8). */
function v7(objects: unknown[] = [rect('r')]): Record<string, unknown> {
  return {
    schemaVersion: 7,
    id: 'd',
    name: 'Diseño',
    kind: 'custom',
    width: 100,
    height: 100,
    unit: 'px',
    dpi: 72,
    pages: [{ id: 'p', name: 'P', background: { type: 'solid', color: '#FFFFFF' }, objects, guides: [], transition: { type: 'fade', duration: 600 }, notes: '' }],
    createdAt: 1,
    updatedAt: 2,
  };
}

function v8(patch: Record<string, unknown> = {}, objects: unknown[] = [rect('r')]): Record<string, unknown> {
  const base = v7(objects);
  return { ...base, schemaVersion: 8, audio: [], ...patch };
}

const animation = (extra: Record<string, unknown> = {}) => ({
  start: 500,
  end: 4000,
  enter: { type: 'slide', direction: 'up', duration: 700, easing: 'back' },
  exit: { type: 'fade', direction: 'left', duration: 300, easing: 'linear' },
  emphasis: { type: 'pulse', duration: 900 },
  keyframes: [
    { id: 'k2', time: 3000, dx: 10, dy: -20, scale: 1.5, rotation: 30, opacity: 0.5, easing: 'ease-in-out' },
    { id: 'k1', time: 1000, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' },
  ],
  ...extra,
});

describe('migración 7 → 8 (animación y vídeo)', () => {
  it('cada página dura 5 s, el diseño no tiene audio y nada se anima: se ve igual', () => {
    // Desde la mejora (bloque 1) el esquema sigue subiendo (9, Borrador): lo de la 8 se conserva igual.
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(8);
    const doc = parseDocument(v7());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(doc.audio).toEqual([]);
    expect(doc.pages[0]?.duration).toBe(5000);
    expect(doc.pages[0]?.transition.type).toBe('fade');
    expect(doc.pages[0]?.objects[0] && 'animation' in (doc.pages[0].objects[0] as object)).toBe(false);
  });

  it('lo guardado en esta base también sube, y sin duración la página dura 5 s', () => {
    const upgraded = upgradeStoredDocument(v7() as never);
    expect(upgraded.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(upgraded.pages[0]?.duration).toBe(5000);
    expect(pageDuration({})).toBe(5000);
    const current = parseDocument(v8());
    expect(current.pages[0] && 'duration' in current.pages[0]).toBe(false);
  });
});

describe('validación del esquema 8', () => {
  it('acepta animación, fotogramas clave (ordenados), vídeo y audio válidos', () => {
    const doc = parseDocument(
      v8({ audio: [{ id: 'a1', name: 'Música', src: 'asset:aud', start: 0, trimStart: 1000, length: 3000, sourceDuration: 60000, volume: 0.8, fadeIn: 500, fadeOut: 500 }] }, [
        rect('r', { animation: animation() }),
        videoObject({ animation: { ...animation(), keyframes: [] } }),
      ]),
    );
    const [first, second] = doc.pages[0]?.objects ?? [];
    expect(first?.animation?.keyframes.map((frame) => frame.id)).toEqual(['k1', 'k2']);
    expect(first?.animation?.enter).toEqual({ type: 'slide', direction: 'up', duration: 700, easing: 'back' });
    expect(second).toMatchObject({ type: 'video', trimEnd: 2000, loop: true });
    expect(doc.audio?.[0]).toMatchObject({ name: 'Música', volume: 0.8 });
    expect(collectMediaIds(doc).sort()).toEqual(['aud', 'vid']);
    expect(collectAssetIds(doc).sort()).toEqual(['aud', 'vid']);
  });

  it('rechaza lo que no cuadra', () => {
    const bad = [
      [rect('r', { animation: animation({ end: 500 }) })],
      [rect('r', { animation: animation({ enter: { type: 'teleport', direction: 'up', duration: 700, easing: 'back' } }) })],
      [rect('r', { animation: animation({ enter: { type: 'fade', direction: 'up', duration: 50, easing: 'back' } }) })],
      [rect('r', { animation: animation({ enter: { type: 'fade', direction: 'up', duration: 500, easing: 'wobbly' } }) })],
      [rect('r', { animation: animation({ emphasis: { type: 'dance', duration: 900 } }) })],
      [rect('r', { animation: animation({ keyframes: [{ id: 'k', time: 0, dx: 0, dy: 0, scale: 0, rotation: 0, opacity: 1, easing: 'linear' }] }) })],
      [rect('r', { animation: animation({ keyframes: [animation().keyframes[0], { ...animation().keyframes[0], time: 10 }] }) })],
      [rect('r', { animation: animation({ keyframes: Array.from({ length: 101 }, (_, i) => ({ ...animation().keyframes[1], id: `k${i}` })) }) })],
      [videoObject({ trimStart: 2000, trimEnd: 1000 })],
      [videoObject({ trimEnd: 9000 })],
      [videoObject({ src: 'https://example.com/v.mp4' })],
      [videoObject({ volume: 2 })],
    ];
    for (const objects of bad) expect(() => parseDocument(v8({}, objects))).toThrow();
    expect(() => parseDocument(v8({ audio: [{ id: 'a', name: 'a', src: 'asset:a', start: 0, trimStart: 0, length: 5000, sourceDuration: 1000, volume: 1, fadeIn: 0, fadeOut: 0 }] }))).toThrow();
    const clipOk = { id: 'a', name: 'a', src: 'asset:a', start: 0, trimStart: 0, length: 100, sourceDuration: 1000, volume: 1, fadeIn: 0, fadeOut: 0 };
    expect(() => parseDocument(v8({ audio: [clipOk, clipOk] }))).toThrow();
    // Mejora, bloque 2: el máximo pasó de 20 a MAX_AUDIO_CLIPS.
    expect(() => parseDocument(v8({ audio: Array.from({ length: MAX_AUDIO_CLIPS + 1 }, (_, i) => ({ ...clipOk, id: `a${i}` })) }))).toThrow();
    const longPage = v8();
    (longPage.pages as Record<string, unknown>[])[0] = { ...(longPage.pages as Record<string, unknown>[])[0], duration: 200 };
    expect(() => parseDocument(longPage)).toThrow();
  });

  it('un vídeo se ve en la miniatura (fondo y triángulo de reproducir)', () => {
    const doc = parseDocument(v8({}, [videoObject()])) as NoxaraDocument;
    const svg = renderPageSvg(doc, doc.pages[0] as NoxaraDocument['pages'][number]);
    expect(svg).toContain('#111111');
    expect(svg).toMatch(/<path d="M[^"]+Z" fill="#FFFFFF"\/>/);
  });
});

describe('archivos de vídeo y audio', () => {
  const bytes = (...values: number[]) => Uint8Array.from([...values, ...new Array(16).fill(0)]);
  const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

  it('reconoce el contenedor por su contenido', () => {
    expect(sniffMedia(bytes(0, 0, 0, 0x20, ...ascii('ftypisom')))).toBe('mp4');
    expect(sniffMedia(bytes(0, 0, 0, 0x20, ...ascii('ftypM4A ')))).toBe('mp4');
    expect(sniffMedia(bytes(0, 0, 0, 0x20, ...ascii('ftypavif')))).toBeNull();
    expect(sniffMedia(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe('webm');
    expect(sniffMedia(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE')))).toBe('wav');
    expect(sniffMedia(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')))).toBeNull();
    expect(sniffMedia(bytes(...ascii('OggS')))).toBe('ogg');
    expect(sniffMedia(bytes(...ascii('ID3'), 4)))
      .toBe('mp3');
    expect(sniffMedia(bytes(0xff, 0xfb, 0x90))).toBe('mp3');
    expect(sniffMedia(bytes(0xff, 0xd8, 0xff))).toBeNull();
    expect(sniffMedia(bytes(0x89, 0x50, 0x4e, 0x47))).toBeNull();
  });

  it('el tipo declarado debe encajar con el contenido; cada uno con su límite', () => {
    expect(mediaMatches('mp4', 'video/mp4')).toBe(true);
    expect(mediaMatches('mp4', 'audio/mp4')).toBe(true);
    expect(mediaMatches('mp3', 'video/mp4')).toBe(false);
    expect(mediaMatches(null, 'audio/wav')).toBe(false);
    expect(isMediaMime('video/webm')).toBe(true);
    expect(isImageMime('video/webm')).toBe(false);
    expect(isImageMime('image/png')).toBe(true);
    expect(maxBytesFor('video/mp4')).toBe(MAX_VIDEO_BYTES);
    expect(maxBytesFor('audio/mpeg')).toBe(MAX_AUDIO_BYTES);
  });
});
