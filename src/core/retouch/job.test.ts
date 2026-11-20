// Eliminación completa sobre una «foto» sintética: el resultado es un parche que, puesto sobre
// el original, quita el objeto y no cambia nada fuera de la selección.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { classicEngine } from './classic';
import { runRetouch, selectionAreas, workRegion, EmptySelection, type FillEngine } from './job';
import { compositePatch, extractPatch, rectToPixels } from './patch';
import { createSelection, fillRect, paintDabs } from './selection';

function texture(width: number, height: number): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const on = (Math.floor(x / 6) + Math.floor(y / 6)) % 2 === 0;
      data[i] = on ? 40 : 210;
      data[i + 1] = on ? 140 : 200;
      data[i + 2] = on ? 90 : 120;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Pinta un objeto rojo en el rectángulo dado. */
function withObject(image: RGBAImage, x0: number, y0: number, x1: number, y1: number): RGBAImage {
  const data = new Uint8ClampedArray(image.data);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * image.width + x) * 4;
      data[i] = 230;
      data[i + 1] = 20;
      data[i + 2] = 20;
    }
  }
  return { ...image, data };
}

function redPixels(image: RGBAImage): number {
  let count = 0;
  for (let i = 0; i < image.data.length; i += 4) if (image.data[i] === 230 && image.data[i + 1] === 20) count += 1;
  return count;
}

describe('parche de objetos eliminados', () => {
  it('se compone exacto a la misma escala y sin tocar lo de fuera', () => {
    const original = texture(40, 30);
    const result = withObject(original, 10, 10, 20, 20);
    const { patch, rect, changed } = extractPatch(original, result, { x: 5, y: 5, width: 20, height: 20 });
    expect(changed).toBe(100);
    expect(rect).toEqual({ x: 5 / 40, y: 5 / 30, width: 20 / 40, height: 20 / 30 });
    // Donde no cambió, el parche es transparente.
    expect(patch.data[3]).toBe(0);
    const composed = compositePatch(original, patch, rect);
    expect(Array.from(composed.data)).toEqual(Array.from(result.data));
  });

  it('a otra escala cubre el mismo sitio', () => {
    const original = texture(80, 60);
    const result = withObject(original, 20, 20, 40, 40);
    const { patch, rect } = extractPatch(original, result, { x: 20, y: 20, width: 20, height: 20 });
    // La misma foto leída a la mitad: el objeto ocupa 10 × 10 px.
    const half = texture(40, 30);
    const composed = compositePatch(half, patch, rect);
    expect(redPixels(composed)).toBe(100);
    expect(rectToPixels(rect, 40, 30)).toEqual({ x: 10, y: 10, width: 10, height: 10 });
  });
});

describe('eliminar objetos con el relleno clásico', () => {
  it('quita el objeto, no cambia nada fuera y el original sigue igual', async () => {
    const clean = texture(160, 120);
    const original = withObject(clean, 70, 50, 90, 70);
    const before = Array.from(original.data);
    // Selección a otra resolución (la mitad), con margen.
    const selection = createSelection(80, 60);
    fillRect(selection, 33, 23, 47, 37, 'add');
    const progress: number[] = [];
    const out = await runRetouch({ original, previous: null, selection }, classicEngine, { onProgress: (value) => progress.push(value) });
    expect(Array.from(original.data)).toEqual(before);
    expect(progress.at(-1)).toBe(1);
    expect(out.format).toBe(2);
    const composed = compositePatch(original, out.patch, out.rect, out.format);
    expect(redPixels(original)).toBe(400);
    expect(redPixels(composed)).toBe(0);
    // Fuera de la selección (x < 66 o x ≥ 94…) todo queda igual.
    for (let y = 0; y < 120; y += 1) {
      for (let x = 0; x < 160; x += 1) {
        if (x >= 64 && x < 96 && y >= 44 && y < 76) continue;
        const i = (y * 160 + x) * 4;
        expect(composed.data[i]).toBe(original.data[i]);
      }
    }
    // Y lo reconstruido se parece al fondo que había (los cuadros), no a un color plano.
    let error = 0;
    let flat = 0;
    for (let y = 50; y < 70; y += 1) {
      for (let x = 70; x < 90; x += 1) {
        const i = (y * 160 + x) * 4;
        error += Math.abs((composed.data[i] as number) - (clean.data[i] as number));
        flat += Math.abs(125 - (clean.data[i] as number));
      }
    }
    expect(error).toBeLessThan(flat * 0.5);
  });

  it('una segunda eliminación conserva la primera en un solo parche', async () => {
    const clean = texture(160, 120);
    const original = withObject(withObject(clean, 20, 20, 32, 32), 120, 80, 134, 94);
    const first = createSelection(160, 120);
    fillRect(first, 17, 17, 35, 35, 'add');
    const one = await runRetouch({ original, previous: null, selection: first }, classicEngine);
    const second = createSelection(160, 120);
    fillRect(second, 117, 77, 137, 97, 'add');
    const two = await runRetouch({ original, previous: { patch: one.patch, rect: one.rect, format: one.format }, selection: second }, classicEngine);
    const composed = compositePatch(original, two.patch, two.rect, two.format);
    expect(redPixels(composed)).toBe(0);
  });

  it('una selección vacía no procesa nada', async () => {
    await expect(runRetouch({ original: texture(20, 20), previous: null, selection: createSelection(20, 20) }, classicEngine)).rejects.toBeInstanceOf(EmptySelection);
  });

  it('se puede cancelar entre pasos', async () => {
    const original = texture(200, 200);
    const selection = createSelection(200, 200);
    paintDabs(selection, [{ x: 100, y: 100, radius: 40 }], 100, 'add');
    let steps = 0;
    await expect(
      runRetouch({ original, previous: null, selection }, classicEngine, { isCancelled: () => ++steps > 3, pause: () => Promise.resolve() }),
    ).rejects.toThrow('cancelado');
  });

  it('el motor recibe el recorte y el hueco al tamaño de trabajo (modelos de 512 × 512)', async () => {
    const original = texture(300, 200);
    const selection = createSelection(300, 200);
    fillRect(selection, 140, 90, 160, 110, 'add');
    let seen: { width: number; height: number; holes: number } | null = null;
    const engine: FillEngine = {
      workSize: () => ({ width: 64, height: 64 }),
      context: 0.75,
      square: true,
      fill: async (image, hole) => {
        seen = { width: image.width, height: image.height, holes: hole.reduce((sum, value) => sum + value, 0) };
        return image;
      },
    };
    const out = await runRetouch({ original, previous: null, selection }, engine);
    expect(seen).toMatchObject({ width: 64, height: 64 });
    expect(seen!.holes).toBeGreaterThan(0);
    // Recorte cuadrado alrededor de la zona.
    expect(out.region.width).toBe(out.region.height);
  });

  it('las zonas lejanas se procesan por separado y las cercanas juntas', () => {
    const selection = createSelection(1000, 800);
    fillRect(selection, 100, 100, 160, 160, 'add');
    fillRect(selection, 800, 600, 900, 650, 'add');
    fillRect(selection, 175, 100, 200, 130, 'add');
    const areas = selectionAreas(selection, { width: 2000, height: 1600 });
    expect(areas).toHaveLength(2);
    expect(areas[0]).toMatchObject({ x: 199, y: 199 });
    expect(areas[0]!.width).toBeGreaterThanOrEqual(200);
    expect(areas[1]!.x).toBeGreaterThanOrEqual(1590);
  });

  it('el recorte cuadrado se desliza dentro de la foto en los bordes', () => {
    const region = workRegion({ x: 0, y: 0, width: 10, height: 10 }, { width: 100, height: 100 }, 1, true);
    // Margen mínimo de 24 px: 58 × 58, empujado dentro de la foto sin encogerse.
    expect(region).toEqual({ x: 0, y: 0, width: 58, height: 58 });
  });
});
