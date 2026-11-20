// Mejora, bloque 2: edición de video por pistas (lógica pura).
import { describe, expect, it } from 'vitest';
import { pagePoses } from '../animation/evaluate';
import { documentAudioItems, itemSourceTime, mixAudio, pageVideoItems, timelineAudioItems, videoMediaTime, type PlayItem } from '../animation/media';
import { buildTimeline } from '../animation/timeline';
import {
  DOCUMENT_SCHEMA_VERSION,
  type AudioClip,
  type DocumentObject,
  type NoxaraDocument,
  type ObjectAnimation,
  type Page,
  type RectObject,
  type TextObject,
  type VideoObject,
} from '../document/model';
import { parseDocument, upgradeStoredDocument } from '../document/validate';
import { neutralAdjustments } from '../photo/types';
import { deleteAudio, duplicateAudio, moveAudio, normalizeAudio, resolveAudioTracks, separateAudio, setAudioSpeed, splitAudio, trimAudio } from './audio-tracks';
import { mediaAtLocal } from './clip-media';
import { clipTransitionPoses, transitionLinks } from './clip-transitions';
import { applyFraming, changeFormat, formatSize, matchFormat, zoomCrop } from './format';
import { applyChroma, applyLook, defaultChroma, lookIsNeutral, neutralLook, parseHexColor } from './look';
import { snapMove, snapPoints, snapTime } from './snap';
import { formatSrt, formatSrtTime, parseSrt, subtitleText } from './subtitles';
import {
  addTrack,
  clipEnd,
  clipStart,
  deleteClip,
  duplicateClip,
  fitDuration,
  freeStart,
  freezeClip,
  moveClip,
  moveTrack,
  normalizeTracks,
  placeClip,
  previousClip,
  removeTrack,
  resolveTracks,
  setClipSpeed,
  setClipTransition,
  setTrackClips,
  splitClip,
  trimClip,
} from './tracks';

const span = (start: number, end: number | null): ObjectAnimation => ({ start, end, enter: null, exit: null, emphasis: null, keyframes: [] });

function rect(id: string, patch: Partial<RectObject> = {}): RectObject {
  return {
    id,
    name: id,
    type: 'rect',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fill: '#FF0000',
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    cornerRadius: 0,
    ...patch,
  };
}

function video(id: string, patch: Partial<VideoObject> = {}): VideoObject {
  return {
    id,
    name: id,
    type: 'video',
    x: 0,
    y: 0,
    width: 160,
    height: 90,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    src: 'asset:vid',
    fit: 'contain',
    trimStart: 0,
    trimEnd: 4000,
    sourceDuration: 4000,
    muted: false,
    volume: 1,
    loop: false,
    ...patch,
  };
}

function page(objects: DocumentObject[], patch: Partial<Page> = {}): Page {
  return { id: 'p', name: 'p', background: { type: 'solid', color: '#FFFFFF' }, objects, guides: [], transition: { type: 'none', duration: 600 }, notes: '', duration: 10000, ...patch };
}

function doc(pages: Page[], patch: Partial<NoxaraDocument> = {}): NoxaraDocument {
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, id: 'd', name: 'd', kind: 'custom', width: 1000, height: 500, unit: 'px', dpi: 72, pages, audio: [], createdAt: 1, updatedAt: 1, ...patch };
}

const ids = (p: Page) => p.objects.map((object) => object.id);
const spanOf = (p: Page, id: string) => {
  const object = p.objects.find((item) => item.id === id) as DocumentObject;
  return [clipStart(object), clipEnd(object, p.duration ?? 5000)];
};

describe('pistas: cómo se resuelven', () => {
  it('un objeto sin pista va en una propia, en el orden de capas', () => {
    const p = page([rect('a'), rect('b')]);
    const tracks = resolveTracks(p);
    expect(tracks.map((entry) => entry.track.id)).toEqual(['t-a', 't-b']);
    expect(tracks.every((entry) => entry.implicit)).toBe(true);
    expect(tracks[0]?.track.kind).toBe('elements');
  });

  it('varios clips en una pista; uno que se pisa va aparte', () => {
    const p = page([rect('a', { track: 'T', animation: span(0, 2000) }), rect('b', { track: 'T', animation: span(2000, 4000) }), rect('c', { track: 'T', animation: span(1000, 3000) })], {
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });
    const tracks = resolveTracks(p);
    expect(tracks).toHaveLength(2);
    expect(tracks[0]?.clips.map((clip) => clip.id)).toEqual(['a', 'b']);
    expect(tracks[1]?.track.id).toBe('t-c');
  });

  it('la pista va donde está su capa más alta; una pista vacía se queda tras la anterior', () => {
    const p = page([rect('a', { track: 'A' }), rect('b', { track: 'B' })], {
      tracks: [
        { id: 'B', kind: 'elements', name: '' },
        { id: 'vacia', kind: 'video', name: '' },
        { id: 'A', kind: 'elements', name: '' },
      ],
    });
    expect(resolveTracks(p).map((entry) => entry.track.id)).toEqual(['A', 'B', 'vacia']);
  });

  it('normalizar guarda las pistas implícitas y ordena las capas por pistas', () => {
    const p = page([rect('a', { track: 'T', animation: span(3000, 5000) }), rect('x'), rect('b', { track: 'T', animation: span(0, 2000) })], {
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });
    const n = normalizeTracks(p);
    expect(n.tracks?.map((track) => track.id)).toEqual(['t-x', 'T']);
    expect(ids(n)).toEqual(['x', 'b', 'a']);
    expect(n.objects.every((object) => object.track)).toBe(true);
    expect(normalizeTracks(n)).toBe(n);
  });
});

describe('clips: cortar, recortar, mover, duplicar y borrar', () => {
  it('cortar un video en el cabezal parte también el recorte del archivo', () => {
    const p = page([video('v', { animation: span(1000, 5000), speed: 2, trimEnd: 8000, sourceDuration: 8000 })]);
    const result = splitClip(p, 'v', 2000);
    expect(result).not.toBeNull();
    const [left, right] = result?.page.objects as VideoObject[];
    expect(left?.animation?.end).toBe(2000);
    expect(left?.trimEnd).toBe(2000);
    expect(right?.id).toBe(result?.id);
    expect(right?.animation?.start).toBe(2000);
    expect(right?.trimStart).toBe(2000);
    expect(right?.track).toBe(left?.track);
    expect(splitClip(p, 'v', 1050)).toBeNull();
  });

  it('cortar un video al revés: la izquierda se queda con el final del archivo', () => {
    const p = page([video('v', { animation: span(0, 4000), reverse: true })]);
    const [left, right] = splitClip(p, 'v', 1000)?.page.objects as VideoObject[];
    expect(left?.trimStart).toBe(2998);
    expect(left?.trimEnd).toBe(4000);
    expect(right?.trimEnd).toBe(2998);
  });

  it('recortar no pisa al vecino ni se sale del archivo', () => {
    const p = page([video('a', { track: 'T', animation: span(0, 3000) }), video('b', { track: 'T', animation: span(3000, 4000), trimStart: 1000, trimEnd: 2000 })], {
      tracks: [{ id: 'T', kind: 'video', name: '' }],
    });
    expect(spanOf(trimClip(p, 'a', 'end', 3500), 'a')).toEqual([0, 3000]);
    let next = trimClip(p, 'b', 'start', 2000);
    expect(spanOf(next, 'b')).toEqual([3000, 4000]);
    next = trimClip(p, 'b', 'start', 3500);
    expect(spanOf(next, 'b')).toEqual([3500, 4000]);
    expect((next.objects.find((o) => o.id === 'b') as VideoObject).trimStart).toBe(1500);
    next = trimClip(p, 'b', 'end', 9000);
    expect(spanOf(next, 'b')).toEqual([3000, 6000]);
    expect((next.objects.find((o) => o.id === 'b') as VideoObject).trimEnd).toBe(4000);
  });

  it('mover va al hueco libre más cercano y lleva sus fotogramas clave', () => {
    const key = { id: 'k', time: 4500, dx: 10, dy: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' as const };
    const p = page([rect('a', { track: 'T', animation: span(0, 2000) }), rect('b', { track: 'T', animation: { ...span(4000, 5000), keyframes: [key] } })], {
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });
    let next = moveClip(p, 'b', 1500);
    expect(spanOf(next, 'b')).toEqual([2000, 3000]);
    expect(next.objects.find((o) => o.id === 'b')?.animation?.keyframes[0]?.time).toBe(2500);
    next = moveClip(p, 'b', 6000);
    expect(spanOf(next, 'b')).toEqual([6000, 7000]);
  });

  it('mover a otra pista cambia su capa; más allá del final la página crece', () => {
    const p = page([rect('a', { track: 'A', animation: span(0, 1000) }), rect('b', { track: 'B', animation: span(0, 1000) })], {
      duration: 1000,
      tracks: [
        { id: 'A', kind: 'elements', name: '' },
        { id: 'B', kind: 'elements', name: '' },
      ],
    });
    const next = moveClip(p, 'a', 1000, 'B');
    expect(next.objects.find((o) => o.id === 'a')?.track).toBe('B');
    expect(spanOf(next, 'a')).toEqual([1000, 2000]);
    expect(next.duration).toBe(2000);
  });

  it('un clip «hasta el final» se mueve sin salirse de la página (como en la Etapa 9)', () => {
    const p = page([rect('a', { animation: span(1000, null) })], { duration: 5000 });
    expect(spanOf(moveClip(p, 'a', 3000), 'a')).toEqual([1000, 5000]);
    const left = moveClip(p, 'a', 0);
    expect(left.objects[0]?.animation?.start).toBe(0);
    expect(left.objects[0]?.animation?.end).toBe(4000);
  });

  it('duplicar pone la copia detrás y corre lo demás; borrar cierra el hueco o lo deja', () => {
    const p = page([rect('a', { track: 'T', animation: span(0, 1000) }), rect('b', { track: 'T', animation: span(1000, 3000) })], {
      duration: 3000,
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });
    const dup = duplicateClip(p, 'a');
    expect(dup).not.toBeNull();
    expect(spanOf(dup?.page as Page, dup?.id as string)).toEqual([1000, 2000]);
    expect(spanOf(dup?.page as Page, 'b')).toEqual([2000, 4000]);
    expect(dup?.page.duration).toBe(4000);
    const gap = deleteClip(p, 'a', false);
    expect(spanOf(gap, 'b')).toEqual([1000, 3000]);
    const closed = deleteClip(p, 'a', true);
    expect(spanOf(closed, 'b')).toEqual([0, 2000]);
    expect(closed.duration).toBe(2000);
  });

  it('la duración de la página sigue al contenido solo si estaba pegada a él', () => {
    const before = page([rect('a', { animation: span(0, 3000) })], { duration: 8000 });
    expect(fitDuration(before, { ...before, objects: [rect('a', { animation: span(0, 2000) })] }).duration).toBe(8000);
    const tight = { ...before, duration: 3000 };
    expect(fitDuration(tight, { ...tight, objects: [rect('a', { animation: span(0, 2000) })] }).duration).toBe(2000);
  });

  it('el hueco libre más cercano', () => {
    expect(freeStart([{ start: 0, end: 1000 }, { start: 2000, end: 3000 }], 900, 500)).toBe(1000);
    expect(freeStart([{ start: 0, end: 1000 }, { start: 1200, end: 3000 }], 900, 500)).toBe(3000);
  });
});

describe('velocidad, al revés y congelar', () => {
  it('el instante del archivo con velocidad, al revés y congelado', () => {
    expect(mediaAtLocal(video('v', { speed: 2 }), 1000)).toBe(2000);
    expect(mediaAtLocal(video('v', { speed: 0.5 }), 1000)).toBe(500);
    expect(mediaAtLocal(video('v', { reverse: true }), 0)).toBe(3998);
    expect(mediaAtLocal(video('v', { reverse: true }), 1000)).toBe(2998);
    expect(mediaAtLocal(video('v', { reverse: true }), 99999)).toBe(0);
    expect(mediaAtLocal(video('v', { freezeAt: 1234 }), 3000)).toBe(1234);
    expect(videoMediaTime(video('v', { animation: span(1000, 3000), speed: 4 }), 1500)).toBe(2000);
  });

  it('cambiar la velocidad cambia la duración del clip y corre lo de detrás', () => {
    const p = page([video('v', { track: 'T', animation: span(0, 4000) }), rect('r', { track: 'T', animation: span(4000, 5000) })], {
      tracks: [{ id: 'T', kind: 'video', name: '' }],
    });
    const fast = setClipSpeed(p, 'v', 2);
    expect(spanOf(fast, 'v')).toEqual([0, 2000]);
    expect(spanOf(fast, 'r')).toEqual([2000, 3000]);
    const slow = setClipSpeed(p, 'v', 0.5);
    expect(spanOf(slow, 'v')).toEqual([0, 8000]);
    expect(spanOf(slow, 'r')).toEqual([8000, 9000]);
    expect(setClipSpeed(p, 'v', 9).objects.find((o) => o.id === 'v')?.animation?.end).toBe(1000);
  });

  it('congelar mete un clip quieto sin sonido y corre lo demás', () => {
    const p = page([video('v', { track: 'T', animation: span(0, 4000) })], { tracks: [{ id: 'T', kind: 'video', name: '' }], duration: 4000 });
    const result = freezeClip(p, 'v', 1500, 2000, 'Congelado');
    expect(result).not.toBeNull();
    const objects = result?.page.objects as VideoObject[];
    expect(objects.map((o) => [o.animation?.start, o.animation?.end])).toEqual([
      [0, 1500],
      [1500, 3500],
      [3500, 6000],
    ]);
    expect(objects[1]?.freezeAt).toBe(1500);
    expect(objects[1]?.muted).toBe(true);
    expect(objects[2]?.trimStart).toBe(1500);
    expect(result?.page.duration).toBe(6000);
    expect(pageVideoItems({ objects: [objects[1] as VideoObject], duration: 6000 })).toEqual([]);
  });

  it('el sonido del video sigue su velocidad y su sentido', () => {
    const items = pageVideoItems({ objects: [video('v', { animation: span(0, 2000), speed: 2, trimStart: 0, trimEnd: 4000 })], duration: 2000 });
    expect(items).toHaveLength(1);
    expect(items[0]?.length).toBe(2000);
    expect(items[0]?.rate).toBe(2);
    expect(itemSourceTime(items[0] as PlayItem, 500)).toBe(1000);
    const back = pageVideoItems({ objects: [video('v', { reverse: true })], duration: 4000 });
    expect(itemSourceTime(back[0] as PlayItem, 0)).toBe(4000);
    expect(itemSourceTime(back[0] as PlayItem, 1000)).toBe(3000);
  });

  it('la mezcla al revés lee el archivo de atrás hacia adelante', () => {
    const ramp = new Float32Array(1000).map((_, index) => index / 1000);
    const sources = new Map([['asset:a', { sampleRate: 1000, channels: [ramp] }]]);
    const item: PlayItem = { src: 'asset:a', start: 0, trimStart: 0, length: 1000, volume: 1, fadeIn: 0, fadeOut: 0, clipOffset: 0, clipLength: 1000, reverse: true };
    const [left] = mixAudio([item], sources, 0, 1000, 1000, 1);
    expect(left?.[0]).toBe(0);
    expect(left?.[100]).toBeCloseTo(0.9, 2);
    expect(left?.[900]).toBeCloseTo(0.1, 2);
  });

  it('cortar por páginas un trozo al revés conserva lo que suena', () => {
    const d = doc([page([], { duration: 1000 }), page([], { id: 'q', duration: 1000 })], {
      audio: [{ id: 'a', name: 'a', src: 'asset:a', start: 0, trimStart: 1000, length: 2000, sourceDuration: 5000, volume: 1, fadeIn: 0, fadeOut: 0, reverse: true }],
    });
    const [second] = timelineAudioItems(d, buildTimeline(d, [1]));
    expect(second?.length).toBe(1000);
    expect(itemSourceTime(second as PlayItem, 0)).toBe(2000);
    expect(itemSourceTime(second as PlayItem, 1000)).toBe(1000);
  });
});

describe('transiciones entre clips', () => {
  const pair = (type: 'fade' | 'push' | 'dip') =>
    page([rect('a', { track: 'T', animation: span(0, 2000) }), rect('b', { track: 'T', animation: span(2000, 4000), transition: { type, duration: 1000 } })], {
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });

  it('solo cuenta si el clip está pegado al anterior de su pista', () => {
    expect(transitionLinks(pair('fade'))).toEqual([{ from: 'a', to: 'b', start: 2000, duration: 1000, type: 'fade' }]);
    const apart = page([rect('a', { track: 'T', animation: span(0, 1500) }), rect('b', { track: 'T', animation: span(2000, 4000), transition: { type: 'fade', duration: 1000 } })], {
      tracks: [{ id: 'T', kind: 'elements', name: '' }],
    });
    expect(transitionLinks(apart)).toEqual([]);
    expect(previousClip(pair('fade'), 'b')?.id).toBe('a');
  });

  it('fundido: el que sale sigue visible y el que entra aparece', () => {
    const poses = pagePoses(pair('fade'), 2500, { pageWidth: 1000, pageHeight: 500 });
    expect(poses.get('a')?.opacity).toBe(1);
    expect(poses.get('b')?.opacity).toBeCloseTo(0.5);
    const after = pagePoses(pair('fade'), 3000, { pageWidth: 1000, pageHeight: 500 });
    expect(after.get('a')?.opacity).toBe(0);
    expect(after.get('b')?.opacity).toBe(1);
  });

  it('empujar mueve los dos; pasar por el fondo los apaga por turnos; reducir movimiento deja fundidos', () => {
    const poses = pagePoses(pair('push'), 2500, { pageWidth: 1000, pageHeight: 500 });
    expect(poses.get('b')?.dx).toBeGreaterThan(0);
    expect(poses.get('a')?.dx).toBeLessThan(0);
    const dip = clipTransitionPoses('dip', 0.25, 1000);
    expect(dip.outgoing.opacity).toBeCloseTo(0.5);
    expect(dip.incoming.opacity).toBe(0);
    expect(clipTransitionPoses('push', 0.5, 1000, true).incoming.dx).toBe(0);
  });

  it('poner y quitar una transición', () => {
    const base = pair('fade');
    const off = setClipTransition(base, 'b', null);
    expect(off.objects.find((o) => o.id === 'b')?.transition).toBeNull();
  });
});

describe('pistas: añadir, quitar, subir, ocultar y poner clips', () => {
  it('subir una pista sube sus clips de capa', () => {
    const p = page([rect('a', { track: 'A' }), rect('b', { track: 'B' })], {
      tracks: [
        { id: 'A', kind: 'elements', name: '' },
        { id: 'B', kind: 'elements', name: '' },
      ],
    });
    expect(ids(moveTrack(p, 'A', 1))).toEqual(['b', 'a']);
    expect(moveTrack(p, 'B', 1)).toBe(p);
  });

  it('añadir, quitar (con sus clips) y ocultar o bloquear una pista', () => {
    const p = page([rect('a', { track: 'A' })], { tracks: [{ id: 'A', kind: 'elements', name: '' }] });
    const added = addTrack(p, { id: 'N', kind: 'text', name: '' });
    expect(added.tracks?.map((track) => track.id)).toEqual(['A', 'N']);
    expect(removeTrack(added, 'A').objects).toEqual([]);
    const hidden = setTrackClips(p, 'A', { visible: false, locked: true });
    expect(hidden.objects[0]?.visible).toBe(false);
    expect(hidden.objects[0]?.locked).toBe(true);
  });

  it('poner un clip nuevo: en su pista si hay sitio, si no en una nueva arriba', () => {
    const p = page([video('v', { track: 'T', animation: span(0, 4000) })], { tracks: [{ id: 'T', kind: 'video', name: '' }], duration: 4000 });
    const after = placeClip(p, video('w'), 4000, 2000, { newTrackId: 'N' });
    expect(after.objects.find((o) => o.id === 'w')?.track).toBe('T');
    expect(after.duration).toBe(6000);
    const over = placeClip(p, video('w'), 1000, 2000, { newTrackId: 'N' });
    expect(over.objects.find((o) => o.id === 'w')?.track).toBe('N');
    expect(ids(over)).toEqual(['v', 'w']);
  });
});

describe('pistas de audio', () => {
  const clip = (id: string, patch: Partial<AudioClip> = {}): AudioClip => ({ id, name: id, src: 'asset:a', start: 0, trimStart: 0, length: 2000, sourceDuration: 10000, volume: 1, fadeIn: 300, fadeOut: 300, ...patch });

  it('un clip sin pista o que se pisa va en una propia', () => {
    const d = doc([page([])], { audio: [clip('a', { track: 'M' }), clip('b', { track: 'M', start: 1000 })], audioTracks: [{ id: 'M', name: '', muted: false, locked: false }] });
    const tracks = resolveAudioTracks(d);
    expect(tracks.map((entry) => entry.clips.map((item) => item.id))).toEqual([['a'], ['b']]);
    expect(normalizeAudio(d).audioTracks).toHaveLength(2);
  });

  it('cortar, mover, recortar, duplicar y borrar', () => {
    let d = doc([page([])], { audio: [clip('a', { track: 'M' })], audioTracks: [{ id: 'M', name: '', muted: false, locked: false }] });
    d = splitAudio(d, 'a', 500, 'b') as NoxaraDocument;
    const [a, b] = d.audio ?? [];
    expect([a?.length, a?.fadeOut, b?.start, b?.trimStart, b?.length, b?.fadeIn, b?.fadeOut]).toEqual([500, 0, 500, 500, 1500, 0, 300]);
    d = moveAudio(d, 'b', 300);
    expect(d.audio?.find((item) => item.id === 'b')?.start).toBe(500);
    d = trimAudio(d, 'b', 'end', 1000);
    expect(d.audio?.find((item) => item.id === 'b')?.length).toBe(500);
    d = duplicateAudio(d, 'a', 'c') as NoxaraDocument;
    expect(d.audio?.find((item) => item.id === 'c')?.start).toBe(500);
    expect(d.audio?.find((item) => item.id === 'b')?.start).toBe(1000);
    d = deleteAudio(d, 'c', true);
    expect(d.audio?.find((item) => item.id === 'b')?.start).toBe(500);
  });

  it('cortar un audio al revés', () => {
    const d = splitAudio(doc([page([])], { audio: [clip('a', { reverse: true })] }), 'a', 500, 'b') as NoxaraDocument;
    const [a, b] = d.audio ?? [];
    expect(a?.trimStart).toBe(1500);
    expect(b?.trimStart).toBe(0);
    expect(b?.length).toBe(1500);
  });

  it('la velocidad cambia la duración; una pista silenciada no suena; un clip silenciado tampoco', () => {
    let d = doc([page([])], { audio: [clip('a', { track: 'M' })], audioTracks: [{ id: 'M', name: '', muted: false, locked: false }] });
    d = setAudioSpeed(d, 'a', 2);
    expect(d.audio?.[0]?.length).toBe(1000);
    expect(documentAudioItems(d)[0]?.rate).toBe(2);
    expect(documentAudioItems({ ...d, audioTracks: [{ id: 'M', name: '', muted: true, locked: false }] })).toEqual([]);
    expect(documentAudioItems({ ...d, audio: [{ ...(d.audio?.[0] as AudioClip), muted: true }] })).toEqual([]);
  });

  it('separar el audio de un video', () => {
    const v = video('v', { name: 'Toma', animation: span(1000, 3000), speed: 2, trimStart: 0, trimEnd: 4000 });
    const result = separateAudio(doc([page([v])]), v, { start: 1000, end: 3000 }, 5000, { clip: 'sep', track: 'NA' });
    expect(result).not.toBeNull();
    const separated = result?.doc.audio?.[0] as AudioClip;
    expect([separated.start, separated.trimStart, separated.length, separated.speed, separated.track]).toEqual([6000, 0, 2000, 2, 'NA']);
    expect(separateAudio(doc([page([v])]), { ...v, muted: true }, { start: 0, end: 1 }, 0, { clip: 'x', track: 'y' })).toBeNull();
  });
});

describe('imán', () => {
  it('se pega al punto más cercano dentro del umbral, por el inicio o por el final', () => {
    expect(snapTime(1030, [1000, 2000], 50)).toBe(1000);
    expect(snapTime(1100, [1000, 2000], 50)).toBe(1100);
    expect(snapMove(1030, 500, [1000], 50)).toEqual({ start: 1000, point: 1000 });
    expect(snapMove(1480, 500, [2000], 50)).toEqual({ start: 1500, point: 2000 });
    expect(snapPoints([{ id: 'a', start: 0, end: 1000 }, { id: 'b', start: 2000, end: 3000 }], 'b', [500])).toEqual([500, 0, 1000]);
  });
});

describe('formato y encuadre', () => {
  it('cambia el formato conservando el lado corto, con lados pares', () => {
    expect(formatSize({ width: 1080, height: 1920 }, '16:9')).toEqual({ width: 1920, height: 1080 });
    expect(formatSize({ width: 1920, height: 1080 }, '4:5')).toEqual({ width: 1080, height: 1350 });
    expect(formatSize({ width: 1080, height: 1080 }, '3:4')).toEqual({ width: 1080, height: 1440 });
    expect(matchFormat(1080, 1920)).toBe('9:16');
    expect(matchFormat(1000, 700)).toBeNull();
  });

  it('los clips con encuadre llenan la página nueva; lo demás se adapta sin deformarse', () => {
    const framed = video('v', { framing: { mode: 'fill', crop: { x: 0, y: 0, width: 1, height: 1 } } });
    const d = doc([page([framed, rect('r', { x: 400, y: 200, width: 200, height: 100 })])], { width: 1920, height: 1080 });
    const next = changeFormat(d, '9:16');
    expect([next.width, next.height]).toEqual([1080, 1920]);
    const [v, r] = next.pages[0]?.objects ?? [];
    expect(v && [v.x, v.y, v.width, v.height, (v as VideoObject).fit]).toEqual([0, 0, 1080, 1920, 'cover']);
    expect(r && r.width / r.height).toBeCloseTo(2);
    expect(applyFraming(rect('x'), { width: 10, height: 10 })).toEqual(rect('x'));
  });

  it('el recorte con zoom respeta la proporción y no se sale', () => {
    const crop = zoomCrop(2, 0.9, 0.5, 1);
    expect(crop).toEqual({ x: 0.5, y: 0.25, width: 0.5, height: 0.5 });
  });
});

describe('croma y ajustes', () => {
  const pixels = (...colors: [number, number, number][]) => new Uint8ClampedArray(colors.flatMap(([r, g, b]) => [r, g, b, 255]));

  it('el verde del telón se vuelve transparente; la piel y el blanco se quedan', () => {
    const data = pixels([0, 177, 64], [10, 160, 70], [230, 180, 150], [255, 255, 255]);
    applyChroma(data, defaultChroma());
    expect(data[3]).toBe(0);
    expect(data[7]).toBe(0);
    expect(data[11]).toBe(255);
    expect(data[15]).toBe(255);
  });

  it('el borde suave deja alfas intermedias y quitar el reflejo baja el verde', () => {
    const soft = pixels([60, 170, 90]);
    applyChroma(soft, { ...defaultChroma(), similarity: 20, smoothness: 60, spill: 0 });
    expect(soft[3]).toBeGreaterThan(0);
    expect(soft[3]).toBeLessThan(255);
    const spill = pixels([200, 230, 180]);
    applyChroma(spill, { ...defaultChroma(), spill: 100 });
    expect(spill[1]).toBe(200);
  });

  it('mejora, bloque 3: sin filo verde en el borde de lo recortado', () => {
    // Fila de 8: telón, telón, mezcla 50 % telón y blanco (el borde), y blanco con un 25 % de reflejo.
    const key: [number, number, number] = [0, 177, 64];
    const white: [number, number, number] = [230, 230, 230];
    const mixWith = (amount: number): [number, number, number] => [0, 1, 2].map((c) => Math.round((key[c] as number) * amount + (white[c] as number) * (1 - amount))) as [number, number, number];
    const row = [key, key, mixWith(0.5), mixWith(0.25), mixWith(0.25), mixWith(0.25), mixWith(0.25), mixWith(0.25)];
    const data = pixels(...row, ...row);
    applyChroma(data, defaultChroma(), 8);
    const at = (x: number, y = 0) => [...data.slice((y * 8 + x) * 4, (y * 8 + x) * 4 + 4)] as [number, number, number, number];
    const greenExcess = ([r, g, b]: number[]) => (g as number) - Math.max(r as number, b as number);
    expect(at(0)[3]).toBe(0);
    // El borde queda semitransparente y, al descontar el telón, sin verde de más.
    expect(at(2)[3]).toBeGreaterThan(0);
    expect(at(2)[3]).toBeLessThan(255);
    expect(greenExcess(at(2))).toBeLessThanOrEqual(0);
    // Anillo de 2 px junto al borde: todo el reflejo fuera. Más adentro, la fuerza elegida (40 %).
    expect(greenExcess(at(3))).toBeLessThanOrEqual(0);
    expect(greenExcess(at(4))).toBeLessThanOrEqual(0);
    const inside = greenExcess(mixWith(0.25));
    expect(greenExcess(at(6))).toBeCloseTo(inside * 0.6, -0.5);
    expect(at(6)[3]).toBe(255);
    // Igual en la segunda fila (la dilatación es en las dos direcciones).
    expect(greenExcess(at(3, 1))).toBeLessThanOrEqual(0);
    // Sin ancho (un píxel suelto) se comporta como antes: solo la fuerza elegida.
    const loose = pixels(mixWith(0.25));
    applyChroma(loose, defaultChroma());
    expect(greenExcess([...loose])).toBeGreaterThan(0);
    // Compuesto sobre azul, el borde no es más verde que el sujeto ni que el fondo.
    const over = (p: number[], bg: number[]) => [0, 1, 2].map((c) => ((p[c] as number) * (p[3] as number) + (bg[c] as number) * (255 - (p[3] as number))) / 255);
    const blue = [20, 40, 220];
    expect(greenExcess(over(at(2), blue))).toBeLessThanOrEqual(greenExcess(over(at(6), blue)) + 1);
  });

  it('los ajustes son los de las fotos', () => {
    expect(lookIsNeutral(neutralLook())).toBe(true);
    const image = { width: 1, height: 1, data: pixels([100, 100, 100]) };
    const brighter = applyLook(image, { ...neutralLook(), adjust: { ...neutralAdjustments(), brightness: 50 } });
    expect(brighter.data[0]).toBeGreaterThan(100);
    expect(parseHexColor('#0F0')).toEqual([0, 255, 0]);
  });
});

describe('subtítulos', () => {
  it('lee y escribe .srt (con coma o punto, quitando etiquetas)', () => {
    const cues = parseSrt('1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hola</i>\r\n\r\n2\n00:00:03.2 --> 00:00:04.000\nAdiós\nmundo\n\nbasura');
    expect(cues).toEqual([
      { start: 1000, end: 2500, text: 'Hola' },
      { start: 3200, end: 4000, text: 'Adiós\nmundo' },
    ]);
    expect(formatSrtTime(3723004)).toBe('01:02:03,004');
    expect(parseSrt(formatSrt(cues))).toEqual(cues);
  });

  it('el texto de un subtítulo va abajo, centrado y con contorno', () => {
    const text: TextObject = subtitleText({ id: 's', name: 's', rotation: 0, opacity: 1, locked: false, visible: true, shadow: null }, 'Hola', { width: 1080, height: 1920 });
    expect(text.align).toBe('center');
    expect(text.y + text.height).toBeLessThanOrEqual(1920 * 0.9);
    expect(text.stroke).not.toBeNull();
  });
});

describe('esquema 10: migración, validación y guardado', () => {
  const v9 = () => ({
    ...doc([page([rect('a'), video('v', { animation: span(0, 3000) })], { duration: 5000 })]),
    schemaVersion: 9,
    audio: [{ id: 'm', name: 'm', src: 'asset:a', start: 0, trimStart: 0, length: 1000, sourceDuration: 2000, volume: 1, fadeIn: 0, fadeOut: 0 }],
  });

  it('9 → 10: cada objeto y cada audio reciben su pista; se ve igual', () => {
    const parsed = parseDocument(v9());
    // Mejora, bloque 4: el esquema actual ya no es 10 sino 11; la migración 9 → 10 sigue igual.
    expect(parsed.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(10);
    const p = parsed.pages[0] as Page;
    expect(p.tracks?.map((track) => [track.id, track.kind])).toEqual([
      ['t-a', 'elements'],
      ['t-v', 'video'],
    ]);
    expect(p.objects.map((object) => object.track)).toEqual(['t-a', 't-v']);
    expect(parsed.audioTracks).toEqual([{ id: 'a-m', name: '', muted: false, locked: false }]);
    expect(parsed.audio?.[0]?.track).toBe('a-m');
    expect(normalizeTracks(p)).toBe(p);
    const stored = upgradeStoredDocument(v9() as never);
    expect(stored.pages[0]?.tracks).toHaveLength(2);
  });

  it('los campos nuevos van y vuelven por el validador', () => {
    const d = doc([
      page(
        [
          video('v', {
            track: 'T',
            transition: { type: 'push', duration: 800 },
            speed: 1.5,
            reverse: true,
            freezeAt: 1000,
            framing: { mode: 'crop', crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } },
            look: { adjust: { ...neutralAdjustments(), contrast: 20 }, filter: { id: 'jade', amount: 50 }, chroma: defaultChroma() },
          }),
        ],
        { tracks: [{ id: 'T', kind: 'video', name: 'Principal', subtitles: false }] },
      ),
    ], { audioTracks: [{ id: 'M', name: 'Música', muted: true, locked: false }], audio: [{ id: 'a', name: 'a', src: 'asset:a', start: 0, trimStart: 0, length: 4000, sourceDuration: 2000, volume: 1, fadeIn: 0, fadeOut: 0, speed: 0.5, track: 'M', muted: true, reverse: true }] });
    const parsed = parseDocument(JSON.parse(JSON.stringify(d)));
    const v = parsed.pages[0]?.objects[0] as VideoObject;
    expect([v.track, v.transition?.type, v.speed, v.reverse, v.freezeAt, v.framing?.mode, v.look?.chroma?.color]).toEqual(['T', 'push', 1.5, true, 1000, 'crop', '#00B140']);
    expect(parsed.pages[0]?.tracks?.[0]).toEqual({ id: 'T', kind: 'video', name: 'Principal' });
    expect(parsed.audioTracks?.[0]?.muted).toBe(true);
    expect(parsed.audio?.[0]?.speed).toBe(0.5);
  });

  it('rechaza lo que no cuadra; una pista que no existe no rompe nada', () => {
    const bad: DocumentObject[][] = [
      [video('v', { speed: 8 })],
      [video('v', { freezeAt: 9000 })],
      [video('v', { transition: { type: 'teleport', duration: 500 } as never })],
      [video('v', { transition: { type: 'fade', duration: 50 } })],
      [video('v', { framing: { mode: 'stretch', crop: { x: 0, y: 0, width: 1, height: 1 } } as never })],
      [video('v', { framing: { mode: 'fit', crop: { x: 0.8, y: 0, width: 0.5, height: 1 } } })],
      [video('v', { look: { adjust: neutralAdjustments(), filter: null, chroma: { color: 'verde', similarity: 1, smoothness: 1, spill: 1 } } })],
      [video('v', { track: '../x' })],
    ];
    for (const objects of bad) expect(() => parseDocument(JSON.parse(JSON.stringify(doc([page(objects)]))))).toThrow();
    expect(() => parseDocument(doc([page([], { tracks: [{ id: 'T', kind: 'video', name: '' }, { id: 'T', kind: 'text', name: '' }] })]))).toThrow();
    expect(() => parseDocument(doc([page([], { tracks: [{ id: 'T', kind: 'sound' as never, name: '' }] })]))).toThrow();
    const dangling = parseDocument(doc([page([rect('a', { track: 'no-existe' })])]));
    expect(resolveTracks(dangling.pages[0] as Page)[0]?.implicit).toBe(true);
  });
});
