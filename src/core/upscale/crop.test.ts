// Recorte libre de «Recortar, mejorar y ampliar» (cambio tras la Etapa 6).
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { neutralEdit } from '../photo/types';
import { aiRegion, planOnModelOutput } from './ai-plan';
import { boxAfterCrop, carryEdit } from './carry';
import { clampPixelCrop, cropAspectRatio, cropForAspect, cropFromFractions, cropPixels, croppedSize, normalizeCrop, resizeCropField } from './crop';
import { estimateMemory, upscaleIssues } from './limits';
import { baseSize, defaultSettings, needsFit, planFor, settingsKey, type UpscaleSettings } from './plan';
import { renderPlan } from './render';

const settings = (patch: Partial<UpscaleSettings>): UpscaleSettings => ({ ...defaultSettings(), ...patch });

/** Cada píxel guarda su posición: x en rojo, y en verde. */
function coords(width: number, height: number): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set([x, y, 7, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

describe('el rectángulo de recorte', () => {
  const source = { width: 1000, height: 800 };
  it('queda entero, dentro de la imagen y con un lado mínimo', () => {
    expect(clampPixelCrop({ x: -20.4, y: 10.6, width: 300.2, height: 5000 }, source)).toEqual({ x: 0, y: 0, width: 300, height: 800 });
    expect(clampPixelCrop({ x: 990, y: 790, width: 2, height: 2 }, source)).toEqual({ x: 990, y: 790, width: 8, height: 8 });
    expect(clampPixelCrop({ x: 996, y: 799, width: 2, height: 2 }, source)).toEqual({ x: 992, y: 792, width: 8, height: 8 });
    expect(normalizeCrop({ x: 0, y: 0, width: 1000, height: 800 }, source)).toBeNull();
    expect(croppedSize(source, { x: 100, y: 50, width: 400, height: 300 })).toEqual({ width: 400, height: 300 });
    expect(croppedSize(source, null)).toEqual(source);
  });

  it('las proporciones rápidas dan el mayor recorte posible, centrado', () => {
    expect(cropAspectRatio('free', source)).toBeNull();
    expect(cropAspectRatio('original', source)).toBe(1.25);
    expect(cropForAspect(source, 1, null)).toEqual({ x: 100, y: 0, width: 800, height: 800 });
    expect(cropForAspect(source, 16 / 9, null)).toEqual({ x: 0, y: 119, width: 1000, height: 563 });
    expect(cropForAspect(source, 9 / 16, null)).toEqual({ x: 275, y: 0, width: 450, height: 800 });
    const fourFive = cropForAspect(source, 4 / 5, null);
    expect(fourFive.width / fourFive.height).toBeCloseTo(0.8, 2);
  });

  it('los campos de píxeles cambian un lado y, con proporción fija, el otro', () => {
    const crop = { x: 100, y: 100, width: 400, height: 400 };
    expect(resizeCropField(crop, source, 'width', 500, null)).toEqual({ x: 100, y: 100, width: 500, height: 400 });
    expect(resizeCropField(crop, source, 'width', 600, 1)).toEqual({ x: 100, y: 100, width: 600, height: 600 });
    // Mover el borde izquierdo encoge lo que ya no cabe (sin proporción fija).
    expect(resizeCropField(crop, source, 'x', 900, null)).toEqual({ x: 900, y: 100, width: 100, height: 400 });
    // Con la foto entera, escribir primero «desde la izquierda» y «desde arriba» funciona.
    const full = { x: 0, y: 0, width: 1000, height: 800 };
    expect(resizeCropField(resizeCropField(full, source, 'x', 100, null), source, 'y', 50, null)).toEqual({ x: 100, y: 50, width: 900, height: 750 });
    // Con proporción fija, si no cabe se desliza hacia dentro.
    expect(resizeCropField(crop, source, 'x', 900, 1)).toEqual({ x: 600, y: 100, width: 400, height: 400 });
    // Con proporción fija y demasiado grande, se encoge sin deformarse.
    const big = resizeCropField(crop, source, 'width', 2000, 1);
    expect(big.width).toBe(big.height);
    expect(big.height).toBeLessThanOrEqual(800);
  });

  it('las fracciones del recuadro pasan a píxeles exactos', () => {
    expect(cropFromFractions({ x: 0.1, y: 0.25, width: 0.5, height: 0.5 }, source)).toEqual({ x: 100, y: 200, width: 500, height: 400 });
  });
});

describe('el plan con recorte', () => {
  const source = { width: 1024, height: 1024 };
  const crop = { x: 100, y: 200, width: 300, height: 150 };

  it('multiplicadores y resolución final sobre la zona recortada; 1x es solo recortar', () => {
    const one = planFor(source, settings({ crop, size: { kind: 'multiplier', factor: 1 } }));
    expect(one).toMatchObject({ width: 300, height: 150, crop, src: { x: 0, y: 0, width: 300, height: 150 }, moved: true });
    expect(planFor(source, settings({ crop, size: { kind: 'multiplier', factor: 2 } }))).toMatchObject({ width: 600, height: 300 });
    expect(planFor(source, settings({ crop, size: { kind: 'multiplier', factor: 1.5 } }))).toMatchObject({ width: 450, height: 225 });
    expect(baseSize(source, settings({ crop }))).toEqual({ width: 300, height: 150 });
  });

  it('las medidas propias y la proporción se miden sobre la zona', () => {
    expect(needsFit(source, settings({ crop, size: { kind: 'custom', width: 600, height: 300, keepRatio: true } }))).toBe(false);
    expect(needsFit(source, settings({ crop, size: { kind: 'custom', width: 600, height: 600, keepRatio: false } }))).toBe(true);
  });

  it('el recorte cambia la clave del resultado (lo anterior queda desactualizado)', () => {
    expect(settingsKey(source, settings({ crop }))).not.toBe(settingsKey(source, settings({ crop: null })));
  });

  it('1x sin recorte no hace nada y se avisa; con recorte, sí se puede', () => {
    expect(upscaleIssues(source, settings({ size: { kind: 'multiplier', factor: 1 } }))).toEqual(['same']);
    expect(upscaleIssues(source, settings({ crop, size: { kind: 'multiplier', factor: 1 } }))).toEqual([]);
  });

  it('con IA, el límite de 2 MP se mide sobre la zona recortada', () => {
    const large = { width: 4000, height: 3000 };
    expect(upscaleIssues(large, settings({ method: 'ai', size: { kind: 'multiplier', factor: 2 } }))).toContain('ai-size');
    const small = { x: 1000, y: 1000, width: 800, height: 600 };
    expect(upscaleIssues(large, settings({ crop: small, method: 'ai', size: { kind: 'multiplier', factor: 2 } }))).toEqual([]);
    const plan = planFor(large, settings({ crop: small, method: 'ai' }));
    expect(aiRegion({ width: 800, height: 600 }, plan!)).toEqual({ x: 0, y: 0, width: 800, height: 600 });
    expect(planOnModelOutput(plan!, { x: 0, y: 0, width: 800, height: 600 }, 4).crop).toBeNull();
  });

  it('la memoria estimada baja al recortar (el resultado es menor)', () => {
    const full = settings({ size: { kind: 'multiplier', factor: 2 } });
    const cropped = settings({ crop, size: { kind: 'multiplier', factor: 2 } });
    expect(estimateMemory(source, planFor(source, cropped)!, cropped)).toBeLessThan(estimateMemory(source, planFor(source, full)!, full));
  });
});

describe('aplicar el recorte a los píxeles', () => {
  it('1x copia exactamente la zona y 2x con vecino duplica cada píxel de la zona', async () => {
    const image = coords(64, 48);
    const crop = { x: 10, y: 20, width: 12, height: 8 };
    const exact = cropPixels(image, crop);
    expect(exact.width).toBe(12);
    expect(Array.from(exact.data.slice(0, 4))).toEqual([10, 20, 7, 255]);
    const one = await renderPlan(image, planFor(image, settings({ crop, size: { kind: 'multiplier', factor: 1 } }))!, 'lanczos');
    expect(Array.from(one.data)).toEqual(Array.from(exact.data));
    const two = await renderPlan(image, planFor(image, settings({ crop, size: { kind: 'multiplier', factor: 2 } }))!, 'nearest');
    expect([two.width, two.height]).toEqual([24, 16]);
    for (const [x, y] of [[0, 0], [1, 1], [23, 15], [10, 5]] as const) {
      const i = (y * 24 + x) * 4;
      expect([two.data[i], two.data[i + 1]]).toEqual([10 + Math.floor(x / 2), 20 + Math.floor(y / 2)]);
    }
  });

  it('extender bordes con recorte repite el borde de la zona, no lo de fuera', async () => {
    const image = coords(64, 48);
    const crop = { x: 10, y: 20, width: 10, height: 10 };
    const plan = planFor(image, settings({ crop, size: { kind: 'custom', width: 20, height: 10, keepRatio: false }, fit: 'fit', fill: 'edge' }))!;
    const out = await renderPlan(image, plan, 'nearest');
    // A la izquierda del todo se repite la primera columna de la zona (x = 10).
    expect(out.data[(5 * 20 + 0) * 4]).toBe(10);
    expect(out.data[(5 * 20 + 19) * 4]).toBe(19);
  });
});

describe('la foto del diseño tras recortar', () => {
  it('la edición pierde recorte, perspectiva y máscara y conserva la luz', () => {
    const plan = planFor({ width: 100, height: 100 }, settings({ crop: { x: 0, y: 0, width: 50, height: 50 } }))!;
    expect(plan.moved).toBe(true);
    const edit = { ...neutralEdit(), crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, adjust: { ...neutralEdit().adjust, exposure: 20 } };
    expect(carryEdit(edit, plan)).toMatchObject({ crop: { x: 0, y: 0, width: 1, height: 1 }, adjust: { exposure: 20 } });
  });

  it('una imagen suelta ajusta su caja: la zona queda donde estaba y a la misma escala', () => {
    // Foto de 1000 × 500 en una caja de 400 × 200 en (100, 100): 0,4 de documento por píxel.
    const box = { x: 100, y: 100, width: 400, height: 200, rotation: 0, fit: 'cover' as const };
    const crop = { x: 500, y: 0, width: 500, height: 250 };
    const next = boxAfterCrop(box, { width: 1000, height: 500 }, null, null, crop, { width: 1000, height: 500 });
    // La mitad derecha de arriba: x de 300 a 500, y de 100 a 200.
    expect(next).toEqual({ x: 300, y: 100, width: 200, height: 100 });
  });

  it('con un giro de 90° la zona también queda en su sitio', () => {
    const box = { x: 0, y: 0, width: 500, height: 1000, rotation: 0, fit: 'cover' as const };
    // Foto de 1000 × 500 girada: se ve de 500 × 1000. La zona de la izquierda del original
    // (x de 0 a 500) queda arriba al girar en el sentido del reloj.
    const edit = { ...neutralEdit(), quarterTurns: 1 };
    const crop = { x: 0, y: 0, width: 500, height: 500 };
    const next = boxAfterCrop(box, { width: 1000, height: 500 }, edit, edit, crop, { width: 500, height: 500 });
    expect(next).toEqual({ x: 0, y: 0, width: 500, height: 500 });
  });
});
