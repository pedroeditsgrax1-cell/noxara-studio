// Mejora, bloque 7: efectos de video, transiciones nuevas, evaluador, fotogramas listos, momentos
// recomendados, esquema 14 y «modo video».
import { describe, expect, it } from 'vitest';
import { pageFrame } from '../animation/evaluate';
import { DOCUMENT_SCHEMA_VERSION, type DocumentObject, type NoxaraDocument, type Page, type RectObject, type VideoObject } from '../document/model';
import { parseDocument, upgradeStoredDocument } from '../document/validate';
import { clipTransitionFrame } from './clip-transitions';
import { clipEffectsAt, defaultEffect, effectAmount, hasPixelWork, NO_FX } from './effects';
import { applyPixelFx, blurPixels, grayscale, splitChannels, type Pixels } from './fx-pixels';
import { colorHistogram, histogramDistance, planMoments, sceneCuts, scoreMoments, type MomentFeatures } from './moments';
import { isVideoProject } from './video-mode';
import { momentsPage, presetKeyframes } from '../../state/editor/pro';

const CONTEXT = { pageWidth: 1000, pageHeight: 1000 };

function rect(id: string, patch: Partial<RectObject> = {}): RectObject {
  return { id, name: id, type: 'rect', x: 0, y: 0, width: 1000, height: 1000, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null, fill: '#ff0000', stroke: null, strokeWidth: 0, gradient: null, cornerRadius: 0, ...patch } as RectObject;
}

function page(objects: DocumentObject[], duration = 4000): Page {
  return { id: 'p', name: 'p', background: { type: 'solid', color: '#000000' }, objects, guides: [], transition: { type: 'none', duration: 600 }, notes: '', duration };
}

function solid(width: number, height: number, rgba: [number, number, number, number]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return { data, width, height };
}

describe('efectos de video por clip', () => {
  it('fuerza en el tiempo: golpes que suben y bajan, continuos con bordes suaves y nada fuera de su tramo', () => {
    const impact = { ...defaultEffect('impact'), intensity: 100 };
    expect(effectAmount(impact, 0, 3000)).toBe(0);
    expect(effectAmount(impact, 72, 3000)).toBeCloseTo(1, 5);
    expect(effectAmount(impact, 599, 3000)).toBeLessThan(0.01);
    expect(effectAmount(impact, 700, 3000)).toBe(0);
    const bw = { ...defaultEffect('bw'), intensity: 50 };
    expect(effectAmount(bw, 1500, 3000)).toBeCloseTo(0.5, 5);
    expect(effectAmount(bw, 10, 3000)).toBeLessThan(0.1);
    expect(effectAmount({ ...bw, start: 2000 }, 1500, 3000)).toBe(0);
  });

  it('movimiento (sacudida, impacto) y píxeles (destello, VHS, grano…) por tipo; repetible', () => {
    const shake = clipEffectsAt([{ ...defaultEffect('shake'), intensity: 100 }], 100, 3000, CONTEXT);
    expect(Math.abs(shake.motion.dx) + Math.abs(shake.motion.dy)).toBeGreaterThan(0);
    expect(clipEffectsAt([{ ...defaultEffect('shake'), intensity: 100 }], 100, 3000, CONTEXT)).toEqual(shake);
    expect(hasPixelWork(shake.fx)).toBe(false);
    const impact = clipEffectsAt([{ ...defaultEffect('impact'), intensity: 100 }], 72, 3000, CONTEXT);
    expect(impact.motion.scale).toBeCloseTo(1.28, 2);
    const reduced = clipEffectsAt([{ ...defaultEffect('impact'), intensity: 100 }], 72, 3000, { ...CONTEXT, reducedMotion: true });
    expect(reduced.motion.scale).toBe(1);
    const vhs = clipEffectsAt([{ ...defaultEffect('vhs'), intensity: 100 }], 1000, 3000, CONTEXT);
    expect(vhs.fx.vhs).toBeGreaterThan(0.9);
    expect(vhs.fx.grain).toBeGreaterThan(0);
    for (const type of ['flash', 'glitch', 'rgb', 'motion-blur', 'vignette', 'grain', 'bw', 'slowmo'] as const) {
      const at = type === 'flash' ? 40 : 300;
      expect(hasPixelWork(clipEffectsAt([{ ...defaultEffect(type), intensity: 100 }], at, 3000, CONTEXT).fx), type).toBe(true);
    }
  });

  it('píxeles: gris, canales corridos, desenfoque sin bordes oscuros y todo junto sin salirse de rango', () => {
    const red = solid(4, 1, [200, 50, 50, 255]);
    grayscale(red, 1);
    expect(red.data[0]).toBe(red.data[1]);
    // Media caja transparente: al desenfocar, el color no se oscurece (alfa premultiplicado).
    const half = solid(20, 1, [255, 255, 255, 255]);
    for (let x = 10; x < 20; x += 1) half.data[x * 4 + 3] = 0;
    blurPixels(half, 4, 0);
    expect(half.data[11 * 4]).toBe(255);
    expect(half.data[11 * 4 + 3]).toBeGreaterThan(0);
    expect(half.data[11 * 4 + 3]).toBeLessThan(255);
    const stripe = solid(10, 1, [0, 0, 0, 255]);
    stripe.data.set([255, 255, 255, 255], 5 * 4);
    splitChannels(stripe, 2);
    expect(stripe.data[7 * 4]).toBe(255);
    expect(stripe.data[7 * 4 + 2]).toBe(0);
    expect(stripe.data[3 * 4 + 2]).toBe(255);
    const image = solid(64, 36, [120, 80, 200, 255]);
    applyPixelFx(image, { ...NO_FX, bw: 0.3, glitch: 0.8, rgb: 2, motionBlur: 4, blur: 2, glow: 0.5, vhs: 1, vignette: 1, grain: 1, flash: 0.2, seed: 7 }, 1, { x: 0, y: 0, width: 64, height: 36 });
    // La esquina queda más oscura que el centro (viñeta) y nada es NaN.
    expect([...image.data].every((value) => Number.isFinite(value))).toBe(true);
    const corner = image.data[0] as number;
    const center = image.data[(18 * 64 + 32) * 4] as number;
    expect(corner).toBeLessThan(center);
  });
});

describe('transiciones nuevas', () => {
  it('barridos en cuatro direcciones recortan el clip que entra', () => {
    expect(clipTransitionFrame('wipe-left', 0.5, 1000, 1000).incomingFx?.clip?.left).toBeGreaterThan(0);
    expect(clipTransitionFrame('wipe-right', 1, 1000, 1000).incomingFx?.clip?.right).toBeCloseTo(1, 5);
    expect(clipTransitionFrame('wipe-up', 0, 1000, 1000).incomingFx?.clip?.top).toBeCloseTo(1, 5);
    expect(clipTransitionFrame('wipe-down', 0.5, 1000, 1000).incomingFx?.clip?.bottom).toBeLessThan(1);
  });

  it('giro, desenfoque, destello, zoom rápido y rebote; con «reducir movimiento», fundido', () => {
    expect(clipTransitionFrame('spin', 0.3, 1000, 1000).incoming.rotation).toBeLessThan(0);
    expect(clipTransitionFrame('blur', 0.5, 1000, 1000).outgoingFx?.blur).toBeGreaterThan(0);
    const flash = clipTransitionFrame('flash', 0.5, 1000, 1000);
    expect(flash.incoming.opacity).toBe(1);
    expect(flash.incomingFx?.flash).toBeCloseTo(1, 5);
    expect(clipTransitionFrame('zoom-in', 0.5, 1000, 1000).outgoing.scale).toBeGreaterThan(1.2);
    // El rebote se pasa un poco del sitio antes de llegar.
    const overshoot = [0.6, 0.7, 0.8, 0.9].some((p) => clipTransitionFrame('bounce', p, 1000, 1000).incoming.dx < 0);
    expect(overshoot).toBe(true);
    const reduced = clipTransitionFrame('spin', 0.5, 1000, 1000, true);
    expect(reduced.incoming.rotation).toBe(0);
    expect(reduced.incomingFx).toBeNull();
  });

  it('el evaluador único da poses y píxeles de efectos y transiciones', () => {
    const a = rect('a', { track: 't', animation: { start: 0, end: 2000, enter: null, exit: null, emphasis: null, keyframes: [] } });
    const b = rect('b', {
      track: 't',
      transition: { type: 'wipe-right', duration: 1000 },
      effects: [{ type: 'bw', intensity: 100, start: 0, duration: null }],
      animation: { start: 2000, end: 4000, enter: null, exit: null, emphasis: null, keyframes: [] },
    });
    const target = { ...page([a, b]), tracks: [{ id: 't', kind: 'elements' as const, name: '' }] };
    const during = pageFrame(target, 2500, CONTEXT);
    expect(during.looks.get('b')?.clip?.right).toBeGreaterThan(0);
    expect(during.looks.get('b')?.bw).toBeGreaterThan(0.9);
    const after = pageFrame(target, 3500, CONTEXT);
    expect(after.looks.get('b')?.clip).toBeNull();
    expect(after.poses.get('a')?.opacity).toBe(0);
  });
});

describe('fotogramas clave listos', () => {
  it('acercamiento lento, paneo y aparecer: dos fotogramas en el tramo del clip', () => {
    let n = 0;
    const ids = () => `k${(n += 1)}`;
    const zoom = presetKeyframes('zoom-in', 1000, 5000, 1080, ids);
    expect(zoom.map((frame) => [frame.time, frame.scale])).toEqual([
      [1000, 1],
      [5000, 1.25],
    ]);
    const pan = presetKeyframes('pan-right', 0, 3000, 1000, ids);
    expect((pan[0]?.dx ?? 0) < 0 && (pan[1]?.dx ?? 0) > 0).toBe(true);
    const fade = presetKeyframes('fade-in', 0, 3000, 1000, ids);
    expect(fade[0]?.opacity).toBe(0);
    expect(fade[1]?.time).toBe(1000);
  });
});

describe('momentos recomendados', () => {
  // 40 s a pasos de 500 ms: escenas nuevas en 10 s y 25 s, un pico de sonido en 26–28 s y voz en 5–9 s.
  const step = 500;
  const n = 80;
  const features: MomentFeatures = {
    duration: n * step,
    step,
    sceneDiff: Array.from({ length: n }, (_, i) => (i === 20 || i === 50 ? 0.8 : 0.02)),
    energy: Array.from({ length: n }, (_, i) => (i >= 52 && i < 56 ? 0.6 : i >= 10 && i < 18 ? 0.15 : 0.03)),
    voice: Array.from({ length: n }, (_, i) => (i >= 10 && i < 18 ? 1 : 0)),
    phrases: [{ start: 5200, end: 8800, text: 'esto es lo importante' }],
  };

  it('cortes de escena por diferencia de histogramas', () => {
    expect(sceneCuts(features)).toEqual([10000, 25000]);
    const black = colorHistogram(new Uint8ClampedArray(64 * 4).fill(0));
    const white = colorHistogram(new Uint8ClampedArray(64 * 4).fill(255));
    expect(histogramDistance(black, black)).toBe(0);
    expect(histogramDistance(black, white)).toBeCloseTo(1, 5);
  });

  it('puntúa con razones y elige lo mejor para 15 s, sin pisarse y en orden', () => {
    const scored = scoreMoments(features);
    const peak = scored.find((moment) => moment.start <= 26000 && moment.end >= 27000);
    expect(peak?.reasons).toContain('peak');
    const voice = scored.find((moment) => moment.reasons.includes('voice'));
    expect(voice?.reasons).toContain('phrase');
    const plan = planMoments(features, 15);
    expect(plan.total).toBeLessThanOrEqual(15000);
    expect(plan.total).toBeGreaterThan(12000);
    expect(plan.moments.some((moment) => moment.start <= 26000 && moment.end >= 26500)).toBe(true);
    expect(plan.moments.some((moment) => moment.start <= 6000 && moment.end >= 8000)).toBe(true);
    for (let i = 1; i < plan.moments.length; i += 1) expect((plan.moments[i] as { start: number }).start).toBeGreaterThanOrEqual((plan.moments[i - 1] as { end: number }).end);
    expect(planMoments(features, 60).total).toBe(40000);
  });

  it('el borrador pone los tramos seguidos en una página nueva con sus subtítulos', () => {
    const video = { id: 'v', name: 'Clip', type: 'video', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null, src: 'asset:x', fit: 'cover', trimStart: 1000, trimEnd: 41000, sourceDuration: 50000, muted: false, volume: 1, loop: false, track: 'V', animation: { start: 0, end: 40000, enter: null, exit: null, emphasis: null, keyframes: [] } } as VideoObject;
    const sub = { ...rect('s'), type: 'text', text: 'hola', track: 'S', animation: { start: 6000, end: 8000, enter: null, exit: null, emphasis: null, keyframes: [] } } as unknown as DocumentObject;
    const source = { ...page([video, sub], 40000), tracks: [{ id: 'V', kind: 'video' as const, name: '' }, { id: 'S', kind: 'text' as const, name: '', subtitles: true }] };
    let k = 0;
    const draft = momentsPage(source, video, [
      { start: 6000, end: 9000, score: 80, reasons: ['voice'], phrase: null },
      { start: 26000, end: 28000, score: 70, reasons: ['peak'], phrase: null },
    ], 'Borrador', () => `id${(k += 1)}`);
    expect(draft.duration).toBe(5000);
    const clips = draft.objects.filter((object): object is VideoObject => object.type === 'video');
    expect(clips.map((clip) => [clip.trimStart, clip.trimEnd, clip.animation?.start, clip.animation?.end])).toEqual([
      [6000, 9000, 0, 3000],
      [26000, 28000, 3000, 5000],
    ]);
    const text = draft.objects.find((object) => object.type === 'text');
    // El subtítulo estaba en 6–8 s de la página = 7–9 s del archivo → 1–3 s del borrador.
    expect([text?.animation?.start, text?.animation?.end]).toEqual([1000, 3000]);
  });
});

describe('esquema 14', () => {
  const base = (patch: Partial<NoxaraDocument> = {}, objects: DocumentObject[] = []): NoxaraDocument => ({ schemaVersion: DOCUMENT_SCHEMA_VERSION, id: 'd', name: 'd', kind: 'video', width: 1080, height: 1920, unit: 'px', dpi: 72, pages: [page(objects)], createdAt: 1, updatedAt: 1, ...patch });

  it('efectos, transiciones nuevas, golpes y ducking van y vuelven por el validador', () => {
    const doc = base(
      {
        duckLevel: 0.4,
        audio: [{ id: 'm', name: 'Música', src: 'asset:abc', start: 0, trimStart: 0, length: 4000, sourceDuration: 8000, volume: 1, fadeIn: 0, fadeOut: 0, beats: [0, 500, 1000], duck: true }],
      },
      [rect('a', { effects: [{ type: 'vhs', intensity: 70, start: 0, duration: null }, { type: 'impact', intensity: 50, start: 200, duration: 600 }], transition: { type: 'wipe-up', duration: 800 } })],
    );
    expect(DOCUMENT_SCHEMA_VERSION).toBe(14);
    const parsed = parseDocument(JSON.parse(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
  });

  it('rechaza valores raros y los campos nuevos en archivos de antes del esquema 14', () => {
    expect(() => parseDocument(base({}, [rect('a', { effects: [{ type: 'humo' as 'vhs', intensity: 10, start: 0, duration: null }] })]))).toThrow();
    expect(() => parseDocument(base({}, [rect('a', { effects: [{ type: 'vhs', intensity: 400, start: 0, duration: null }] })]))).toThrow();
    expect(() => parseDocument(base({ duckLevel: 0 }))).toThrow();
    expect(() => parseDocument(base({ audio: [{ id: 'm', name: 'm', src: 'asset:abc', start: 0, trimStart: 0, length: 1000, sourceDuration: 2000, volume: 1, fadeIn: 0, fadeOut: 0, beats: [500, 100] }] }))).toThrow();
    const old = { ...base({}, [rect('a', { transition: { type: 'spin', duration: 500 } })]), schemaVersion: 13, kind: 'square' };
    expect(() => parseDocument(old)).toThrow();
    const oldEffects = { ...base({}, [rect('a', { effects: [{ type: 'bw', intensity: 10, start: 0, duration: null }] })]), schemaVersion: 13, kind: 'square' };
    expect(() => parseDocument(oldEffects)).toThrow();
  });

  it('13 → 14: sube de versión y todo queda igual', () => {
    const old = { ...base({}, [rect('a', { transition: { type: 'fade', duration: 500 } })]), schemaVersion: 13, kind: 'square' as const };
    const parsed = parseDocument(JSON.parse(JSON.stringify(old)));
    expect(parsed.schemaVersion).toBe(14);
    expect(parsed.pages[0]?.objects[0]).toEqual(old.pages[0]?.objects[0]);
    expect(upgradeStoredDocument(old as NoxaraDocument).schemaVersion).toBe(14);
  });
});

describe('modo video', () => {
  it('formato de video, o con clips de video o audio', () => {
    const doc = { kind: 'square' as const, pages: [page([])], audio: [] };
    expect(isVideoProject(doc)).toBe(false);
    expect(isVideoProject({ ...doc, kind: 'video' })).toBe(true);
    expect(isVideoProject({ ...doc, audio: [{ id: 'a', name: 'a', src: 'asset:a', start: 0, trimStart: 0, length: 1, sourceDuration: 1, volume: 1, fadeIn: 0, fadeOut: 0 }] })).toBe(true);
    expect(isVideoProject({ ...doc, pages: [page([{ ...rect('v'), type: 'video' } as unknown as DocumentObject])] })).toBe(true);
  });
});
