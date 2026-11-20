// Dimensiones, proporción y los tres modos (recortar, ajustar, deformar), y la edición que se conserva.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { neutralEdit } from '../photo/types';
import { aiRegion, isExactOutput, planOnModelOutput } from './ai-plan';
import { carryEdit, carryLosses } from './carry';
import { resultFileName } from './file-name';
import { defaultSettings, heightForWidth, needsFit, planFor, sameRatio, settingsKey, targetSize, type UpscaleSettings } from './plan';
import { renderPlan } from './render';

const settings = (patch: Partial<UpscaleSettings>): UpscaleSettings => ({ ...defaultSettings(), ...patch });
const custom = (width: number, height: number, keepRatio = false) => ({ kind: 'custom' as const, width, height, keepRatio });

function image(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(pixel(x, y), (y * width + x) * 4);
  return { width, height, data };
}
const at = (img: RGBAImage, x: number, y: number) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

describe('tamaño final', () => {
  it('1024 × 1024 da 1536, 2048, 3072 y 4096 exactos', () => {
    const source = { width: 1024, height: 1024 };
    expect([1.5, 2, 3, 4].map((factor) => targetSize(source, { kind: 'multiplier', factor: factor as 2 }))).toEqual([
      { width: 1536, height: 1536 },
      { width: 2048, height: 2048 },
      { width: 3072, height: 3072 },
      { width: 4096, height: 4096 },
    ]);
  });

  it('1,5x de lados impares redondea al píxel más cercano', () => {
    expect(targetSize({ width: 333, height: 101 }, { kind: 'multiplier', factor: 1.5 })).toEqual({ width: 500, height: 152 });
  });

  it('conservar la proporción calcula el otro lado', () => {
    expect(heightForWidth({ width: 1600, height: 900 }, 1920)).toBe(1080);
    expect(sameRatio({ width: 1024, height: 768 }, { width: 2000, height: 1500 })).toBe(true);
    expect(sameRatio({ width: 333, height: 101 }, { width: 500, height: 152 })).toBe(true);
    expect(sameRatio({ width: 1024, height: 768 }, { width: 2000, height: 1000 })).toBe(false);
  });
});

describe('proporción distinta', () => {
  const source = { width: 1000, height: 500 };

  it('si no coincide hay que elegir: sin modo no hay plan', () => {
    expect(needsFit(source, settings({ size: custom(600, 600) }))).toBe(true);
    expect(planFor(source, settings({ size: custom(600, 600) }))).toBeNull();
    expect(needsFit(source, settings({ size: custom(2000, 1000) }))).toBe(false);
    expect(planFor(source, settings({ size: custom(2000, 1000) }))?.reshaped).toBe(false);
  });

  it('recortar toma el centro con la proporción pedida', () => {
    const plan = planFor(source, settings({ size: custom(600, 600), fit: 'crop' }))!;
    expect(plan.src).toEqual({ x: 250, y: 0, width: 500, height: 500 });
    expect(plan.place).toBeNull();
    expect(plan.moved).toBe(true);
  });

  it('ajustar coloca la imagen entera, centrada, con el relleno elegido', () => {
    const transparent = planFor(source, settings({ size: custom(600, 600), fit: 'fit', fill: 'transparent' }))!;
    expect(transparent.place).toEqual({ x: 0, y: 150, width: 600, height: 300 });
    expect(transparent.fill).toEqual([0, 0, 0, 0]);
    const color = planFor(source, settings({ size: custom(600, 600), fit: 'fit', fill: 'color', fillColor: '#102030' }))!;
    expect(color.fill).toEqual([16, 32, 48, 255]);
    const edge = planFor(source, settings({ size: custom(600, 600), fit: 'fit', fill: 'edge' }))!;
    expect(edge.place).toBeNull();
    expect(edge.src.x).toBeCloseTo(0);
    expect(edge.src.y).toBeCloseTo(-250);
    expect(edge.src.width).toBeCloseTo(1000);
    expect(edge.src.height).toBeCloseTo(1000);
  });

  it('deformar usa la imagen entera y no mueve el contenido', () => {
    const plan = planFor(source, settings({ size: custom(600, 600), fit: 'stretch' }))!;
    expect(plan.src).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(plan).toMatchObject({ reshaped: true, moved: false, place: null });
  });

  it('los tres modos dan píxeles correctos', async () => {
    // Mitad izquierda roja y derecha azul, 8 × 4.
    const src = image(8, 4, (x) => (x < 4 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
    const s = { width: 8, height: 4 };
    const crop = await renderPlan(src, planFor(s, settings({ size: custom(8, 8), fit: 'crop' }))!, 'nearest');
    expect([at(crop, 0, 0), at(crop, 7, 7)]).toEqual([
      [255, 0, 0, 255],
      [0, 0, 255, 255],
    ]);
    const fit = await renderPlan(src, planFor(s, settings({ size: custom(8, 8), fit: 'fit', fill: 'color', fillColor: '#00FF00' }))!, 'nearest');
    expect(at(fit, 0, 0)).toEqual([0, 255, 0, 255]);
    expect(at(fit, 0, 2)).toEqual([255, 0, 0, 255]);
    expect(at(fit, 7, 5)).toEqual([0, 0, 255, 255]);
    expect(at(fit, 7, 7)).toEqual([0, 255, 0, 255]);
    const clear = await renderPlan(src, planFor(s, settings({ size: custom(8, 8), fit: 'fit', fill: 'transparent' }))!, 'nearest');
    expect(at(clear, 3, 0)[3]).toBe(0);
    const edge = await renderPlan(src, planFor(s, settings({ size: custom(8, 8), fit: 'fit', fill: 'edge' }))!, 'nearest');
    expect([at(edge, 0, 0), at(edge, 7, 7)]).toEqual([
      [255, 0, 0, 255],
      [0, 0, 255, 255],
    ]);
    const stretch = await renderPlan(src, planFor(s, settings({ size: custom(4, 8), fit: 'stretch' }))!, 'nearest');
    expect([stretch.width, stretch.height, at(stretch, 0, 7)[0], at(stretch, 3, 0)[2]]).toEqual([4, 8, 255, 255]);
  });

  it('la clave cambia si cambia lo que produce el resultado', () => {
    const base = settings({});
    expect(settingsKey(source, base)).toBe(settingsKey(source, { ...base, aiQuality: 'high' }));
    expect(settingsKey(source, base)).not.toBe(settingsKey(source, { ...base, method: 'bicubic' }));
    expect(settingsKey(source, { ...base, method: 'ai' })).not.toBe(settingsKey(source, { ...base, method: 'ai', aiQuality: 'high' }));
  });
});

describe('nombre del PNG descargado', () => {
  it('lleva la medida exacta y no tiene caracteres prohibidos', () => {
    expect(resultFileName('Mi foto', 2048, 2048)).toBe('Mi foto-2048x2048.png');
    expect(resultFileName('a/b:c?.', 10, 20)).toBe('a-b-c--10x20.png');
    expect(resultFileName('   ', 4096, 4096)).toBe('imagen-4096x4096.png');
  });
});

describe('plan del modelo', () => {
  it('pasa por el modelo solo la zona recortada, con margen', () => {
    const source = { width: 1000, height: 500 };
    const plan = planFor(source, settings({ size: custom(600, 600), fit: 'crop' }))!;
    expect(aiRegion(source, plan)).toEqual({ x: 242, y: 0, width: 516, height: 500 });
  });

  it('a 4x con un modelo ×4 la salida ya es el resultado exacto', () => {
    const source = { width: 100, height: 80 };
    const plan = planFor(source, settings({ size: { kind: 'multiplier', factor: 4 } }))!;
    const onModel = planOnModelOutput(plan, aiRegion(source, plan), 4);
    expect(isExactOutput(onModel, { width: 400, height: 320 })).toBe(true);
    const half = planOnModelOutput(planFor(source, settings({}))!, aiRegion(source, plan), 4);
    expect(isExactOutput(half, { width: 400, height: 320 })).toBe(false);
    expect(half.src).toEqual({ x: 0, y: 0, width: 400, height: 320 });
  });
});

describe('edición que se conserva al aplicar', () => {
  const edited = { ...neutralEdit(), crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, adjust: { ...neutralEdit().adjust, exposure: 20 }, mask: { src: 'asset:m1', inverted: false, mode: 'hide' as const }, retouch: { src: 'asset:p1', rect: { x: 0, y: 0, width: 0.5, height: 0.5 }, format: 2 as const } };

  it('sin mover el contenido se conserva todo menos el parche, que ya va dentro', () => {
    const next = carryEdit(edited, { moved: false })!;
    expect(next.retouch).toBeNull();
    expect(next.crop).toEqual(edited.crop);
    expect(next.mask).toEqual(edited.mask);
    expect(next.adjust.exposure).toBe(20);
    expect(carryLosses(edited, { moved: false })).toEqual({ geometry: false, mask: false });
  });

  it('al recortar o ajustar se quitan recorte, perspectiva y máscara, y se conserva la luz', () => {
    const next = carryEdit(edited, { moved: true })!;
    expect(next.crop).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(next.mask).toBeNull();
    expect(next.adjust.exposure).toBe(20);
    expect(carryLosses(edited, { moved: true })).toEqual({ geometry: true, mask: true });
  });

  it('una edición que solo tenía el parche queda en nada', () => {
    expect(carryEdit({ ...neutralEdit(), retouch: edited.retouch }, { moved: false })).toBeNull();
    expect(carryEdit(null, { moved: true })).toBeNull();
  });
});
