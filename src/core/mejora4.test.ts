// Mejora, bloque 4: lógica pura de las correcciones tras la prueba de usuario.
import { describe, expect, it } from 'vitest';
import { smartStroke } from './erase/region';
import { bringIntoPage, checkMeasure, isOffPage, leavesPage, measureLimits, resizeBox } from './document/measures';
import { DOCUMENT_SCHEMA_VERSION, type DocumentObject, type NoxaraDocument, type ObjectAnimation, type Page, type RectObject, type VideoObject } from './document/model';
import { bringIntoPageOp } from './document/operations';
import { objectBounds } from './document/bounds';
import { parseDocument, upgradeStoredDocument } from './document/validate';
import { SIZE_PRESETS, presetPixels } from './document/sizes';
import { uniqueName } from './names';
import type { RGBAImage } from './photo/pipeline';
import { hasSafeZone, insideSafeZone, safeZone } from './video/safe-zone';
import { subtitleBox, subtitleText } from './video/subtitles';
import { appendTarget, clipEnd, clipStart, emptyTracks, placeClip, removeTrack, resolveTracks } from './video/tracks';

const span = (start: number, end: number | null): ObjectAnimation => ({ start, end, enter: null, exit: null, emphasis: null, keyframes: [] });

function rect(id: string, patch: Partial<RectObject> = {}): RectObject {
  return { id, name: id, type: 'rect', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null, fill: '#FF0000', stroke: null, strokeWidth: 0, gradient: null, cornerRadius: 0, ...patch };
}

function video(id: string, patch: Partial<VideoObject> = {}): VideoObject {
  return {
    id,
    name: id,
    type: 'video',
    x: 0,
    y: 0,
    width: 1080,
    height: 1920,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    src: 'asset:v',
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
  return { id: 'p', name: 'p', background: { type: 'solid', color: '#FFFFFF' }, objects, guides: [], transition: { type: 'none', duration: 600 }, notes: '', duration: 4000, ...patch };
}

function doc(pages: Page[], patch: Partial<NoxaraDocument> = {}): NoxaraDocument {
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, id: 'd', name: 'd', kind: 'custom', width: 1080, height: 1920, unit: 'px', dpi: 72, pages, audio: [], createdAt: 1, updatedAt: 1, ...patch };
}

const PAGE = { width: 1080, height: 1080 };

describe('medidas seguras', () => {
  it('límites razonables según la página', () => {
    const limits = measureLimits(PAGE);
    expect(limits.maxSize).toBe(5400);
    expect(limits.minSize).toBe(1);
    expect(limits.minX).toBe(-5400);
    expect(limits.maxX).toBe(1080 + 5400);
  });

  it('un ancho absurdo (648432) se ajusta al máximo y se avisa', () => {
    const checked = checkMeasure('width', 648432, PAGE);
    expect(checked).toEqual({ value: 5400, clamped: 'max', limit: 5400 });
    expect(checkMeasure('x', -647406, PAGE)).toMatchObject({ value: -5400, clamped: 'min' });
    expect(checkMeasure('height', 0, PAGE)).toMatchObject({ value: 1, clamped: 'min' });
    expect(checkMeasure('y', 300, PAGE)).toEqual({ value: 300, clamped: null, limit: null });
  });

  it('con el candado, el alto sigue al ancho y X e Y no se mueven', () => {
    const box = resizeBox({ x: 40, y: 60, width: 400, height: 300 }, 'width', 800, true, PAGE);
    expect(box).toMatchObject({ x: 40, y: 60, width: 800, height: 600, clamped: false });
    const tall = resizeBox({ x: 0, y: 0, width: 400, height: 300 }, 'height', 150, true, PAGE);
    expect(tall).toMatchObject({ width: 200, height: 150 });
  });

  it('con el candado y un número enorme, los dos lados quedan dentro sin deformar', () => {
    const box = resizeBox({ x: 0, y: 0, width: 400, height: 800 }, 'width', 648432, true, PAGE);
    expect(box.height).toBeLessThanOrEqual(5400);
    expect(box.width / box.height).toBeCloseTo(0.5, 5);
    expect(box.clamped).toBe(true);
  });

  it('sin candado solo cambia el lado escrito', () => {
    const box = resizeBox({ x: 0, y: 0, width: 400, height: 300 }, 'width', 900, false, PAGE);
    expect(box).toMatchObject({ width: 900, height: 300 });
  });

  it('fuera de la página: entero o en parte', () => {
    expect(isOffPage({ left: -700000, top: 0, right: -600000, bottom: 100 }, PAGE)).toBe(true);
    expect(isOffPage({ left: 10, top: 10, right: 50, bottom: 50 }, PAGE)).toBe(false);
    expect(leavesPage({ left: -20, top: 10, right: 50, bottom: 50 }, PAGE)).toBe(true);
  });

  it('«Traer a la página» mueve lo justo o achica lo que no cabe', () => {
    expect(bringIntoPage({ left: -500, top: 100, right: -300, bottom: 300 }, PAGE)).toEqual({ dx: 500, dy: 0, scale: 1 });
    const big = bringIntoPage({ left: -647406, top: 0, right: 1000, bottom: 1080 }, PAGE);
    expect(big.scale).toBeLessThan(0.01);
    const p = page([rect('a', { x: -647406, y: 100, width: 648432, height: 400 })]);
    const moved = bringIntoPageOp(p, ['a'], PAGE);
    const a = moved.objects[0] as RectObject;
    const bounds = objectBounds(a);
    expect(bounds.left).toBeGreaterThanOrEqual(-0.01);
    expect(bounds.right).toBeLessThanOrEqual(1080.01);
    expect(a.width).toBeCloseTo(1080 * 0.9, 1);
    // Ya dentro: no cambia nada.
    expect(bringIntoPageOp(page([rect('b', { x: 10, y: 10 })]), ['b'], PAGE).objects[0]).toEqual(rect('b', { x: 10, y: 10 }));
  });
});

describe('nombres de proyectos nuevos', () => {
  it('nunca repite: Historia → Historia 2 → Historia 3 (sin distinguir mayúsculas)', () => {
    expect(uniqueName('Historia', [])).toBe('Historia');
    expect(uniqueName('Historia', ['historia'])).toBe('Historia 2');
    expect(uniqueName('Historia', ['Historia', 'Historia 2'])).toBe('Historia 3');
    expect(uniqueName('Historia 2', ['Historia', 'Historia 2'])).toBe('Historia 3');
    expect(uniqueName('Promo', ['Historia'])).toBe('Promo');
  });
});

describe('formatos nuevos y esquema 11', () => {
  it('video vertical, video horizontal y publicación vertical con sus medidas', () => {
    const size = (id: string) => {
      const preset = SIZE_PRESETS.find((entry) => entry.id === id);
      return preset ? { ...presetPixels(preset), kind: preset.kind } : null;
    };
    expect(size('video-vertical')).toEqual({ width: 1080, height: 1920, kind: 'video' });
    expect(size('video-horizontal')).toEqual({ width: 1920, height: 1080, kind: 'video' });
    expect(size('post-portrait')).toEqual({ width: 1080, height: 1350, kind: 'post' });
  });

  it('10 → 11: se ve igual; los tipos nuevos valen desde el 11 y no antes', () => {
    // Mejora, bloque 5: el esquema actual es el 12 (lo de antes sube por todos los pasos).
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(11);
    const old = { ...doc([page([rect('a')])]), schemaVersion: 10, kind: 'story' };
    const parsed = parseDocument(old);
    expect(parsed.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(parsed.kind).toBe('story');
    expect(parsed.pages[0]?.objects[0]).toMatchObject({ id: 'a', type: 'rect' });
    expect(upgradeStoredDocument(old as unknown as NoxaraDocument).schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(parseDocument(doc([page([])], { kind: 'video' })).kind).toBe('video');
    expect(parseDocument(doc([page([])], { kind: 'post' })).kind).toBe('post');
    expect(() => parseDocument({ ...doc([page([])], { kind: 'video' }), schemaVersion: 10 })).toThrow();
    // Ida y vuelta por el validador.
    const round = parseDocument(JSON.parse(JSON.stringify(doc([page([rect('a')])], { kind: 'video' }))));
    expect(parseDocument(JSON.parse(JSON.stringify(round)))).toEqual(round);
  });
});

describe('zonas seguras', () => {
  it('solo en historias y videos verticales', () => {
    expect(hasSafeZone({ width: 1080, height: 1920 })).toBe(true);
    expect(hasSafeZone({ width: 1920, height: 1080 })).toBe(false);
    expect(hasSafeZone({ width: 1080, height: 1080 })).toBe(false);
    expect(safeZone({ width: 1080, height: 1920 })).toEqual({ left: 54, top: 250, right: 950, bottom: 1536 });
  });

  it('los subtítulos nuevos caen dentro de la zona segura en 9:16 y como antes en 16:9', () => {
    const vertical = { width: 1080, height: 1920 };
    const box = subtitleBox(vertical, 59, 1);
    expect(insideSafeZone(box, vertical)).toBe(true);
    const text = subtitleText({ id: 's', name: 's', rotation: 0, opacity: 1, locked: false, visible: true, shadow: null }, '', vertical);
    expect(insideSafeZone(text, vertical)).toBe(true);
    const wide = subtitleBox({ width: 1920, height: 1080 }, 59, 1);
    expect(wide.y + wide.height).toBe(Math.round(1080 * 0.9));
  });
});

describe('clips nuevos al final de su pista', () => {
  it('con el cabezal casi al final del clip A, el clip B va detrás de A en la misma pista', () => {
    const base = page([video('a', { animation: span(0, 4000), track: 'v1' })], { tracks: [{ id: 'v1', kind: 'video', name: '' }], duration: 4000 });
    const placed = placeClip(base, video('b'), 3900, 3000, { newTrackId: 'nueva', append: true });
    const b = placed.objects.find((object) => object.id === 'b') as VideoObject;
    expect(b.track).toBe('v1');
    expect(clipStart(b)).toBe(4000);
    expect(clipEnd(b, 0)).toBe(7000);
    expect(resolveTracks(placed)).toHaveLength(1);
    expect(placed.duration).toBe(7000);
    // En el cabezal (como antes) no cabe en v1: va a una pista nueva.
    const atHead = placeClip(base, video('c'), 3900, 3000, { newTrackId: 'nueva' });
    expect((atHead.objects.find((object) => object.id === 'c') as VideoObject).track).toBe('nueva');
  });

  it('pista vacía: el clip empieza en 0; sin pista de su tipo, se crea una', () => {
    const empty = page([], { tracks: [{ id: 'v1', kind: 'video', name: '' }] });
    expect(appendTarget(resolveTracks(empty), 'video', false, 4000)).toMatchObject({ start: 0 });
    expect(appendTarget(resolveTracks(empty), 'image', false, 4000)).toBeNull();
  });

  it('las pistas vacías se encuentran y se quitan', () => {
    const p = page([rect('a', { track: 't1' })], { tracks: [{ id: 't1', kind: 'elements', name: '' }, { id: 'v2', kind: 'video', name: 'Video 2' }] });
    expect(emptyTracks(p)).toEqual(['v2']);
    expect(emptyTracks(removeTrack(p, 'v2'))).toEqual([]);
  });
});

describe('Borrador semiautomático', () => {
  /** Fondo azul a la izquierda (x < 30) y sujeto rojo a la derecha, con otra zona azul aislada dentro del rojo. */
  const scene = (): RGBAImage => {
    const width = 60;
    const height = 30;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const blue = x < 30 || (x >= 44 && x < 48 && y >= 12 && y < 18);
        data.set(blue ? [30, 60, 200, 255] : [200, 30, 30, 255], (y * width + x) * 4);
      }
    }
    return { width, height, data };
  };
  const at = (out: Uint8Array, x: number, y: number) => out[y * 60 + x] as number;

  it('aunque el centro del pincel cruce el borde, solo se borra el lado del color de partida', () => {
    // Empieza sobre el azul y el trazo se mete en el rojo (el centro pasa a x = 40).
    const dabs = [10, 20, 28, 34, 40].map((x) => ({ x: x + 0.5, y: 15.5, radius: 6 }));
    const out = smartStroke(scene(), dabs, 100, 20);
    expect(at(out, 20, 15)).toBe(255);
    expect(at(out, 28, 15)).toBe(255);
    for (const x of [31, 34, 38, 40, 45]) expect(at(out, x, 15)).toBe(0);
  });

  it('un hueco del color de partida dentro del sujeto se borra solo si el centro del pincel pasa por él', () => {
    const passing = smartStroke(scene(), [26, 32, 38, 44, 46].map((x) => ({ x: x + 0.5, y: 15.5, radius: 5 })), 100, 20);
    expect(at(passing, 27, 15)).toBe(255);
    expect(at(passing, 45, 15)).toBe(255);
    // El rojo que lo rodea, no.
    for (const x of [34, 38, 42]) expect(at(passing, x, 15)).toBe(0);
    // Si el pincel solo lo roza con su borde (centro en el rojo), el hueco se queda.
    const grazing = smartStroke(scene(), [26, 32, 38, 41].map((x) => ({ x: x + 0.5, y: 15.5, radius: 5 })), 100, 20);
    expect(at(grazing, 45, 15)).toBe(0);
  });
});
