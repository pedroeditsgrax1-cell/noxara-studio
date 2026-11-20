// Ampliación tradicional sobre píxeles conocidos.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { BICUBIC, BILINEAR, LANCZOS3, RESAMPLE_METHODS } from './kernels';
import { computeTaps, resample, ResampleCancelled } from './resample';

function image(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(pixel(x, y), (y * width + x) * 4);
  return { width, height, data };
}

function at(img: RGBAImage, x: number, y: number): number[] {
  const i = (y * img.width + x) * 4;
  return [...img.data.slice(i, i + 4)];
}

let seed = 7;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noisy = (w: number, h: number) => image(w, h, () => [Math.floor(rand() * 256), Math.floor(rand() * 256), Math.floor(rand() * 256), 255]);
const full = (img: RGBAImage) => ({ x: 0, y: 0, width: img.width, height: img.height });

describe('núcleos', () => {
  it('bilineal y bicúbica reparten exactamente 1 entre los vecinos; Lanczos casi', () => {
    for (const [kernel, tolerance] of [
      [BILINEAR, 1e-12],
      [BICUBIC, 1e-12],
      [LANCZOS3, 0.02],
    ] as const) {
      for (let f = 0; f < 1; f += 0.05) {
        let sum = 0;
        for (let j = -4; j <= 4; j += 1) sum += kernel.weight(j - f);
        expect(Math.abs(sum - 1)).toBeLessThan(tolerance);
      }
    }
  });

  it('valen 1 en el centro y 0 en los demás enteros (interpolan)', () => {
    for (const kernel of [BILINEAR, BICUBIC, LANCZOS3]) {
      expect(kernel.weight(0)).toBe(1);
      for (const j of [1, 2, 3, -1, -2]) expect(Math.abs(kernel.weight(j))).toBeLessThan(1e-12);
    }
  });

  it('los pesos de cada píxel del resultado suman 1 al ampliar y al reducir', () => {
    for (const method of ['bilinear', 'bicubic', 'lanczos'] as const) {
      for (const [src, dst] of [
        [10, 15],
        [10, 20],
        [10, 30],
        [10, 40],
        [40, 10],
        [37, 11],
      ] as const) {
        const taps = computeTaps(src, dst, 0, src, method);
        for (let i = 0; i < dst; i += 1) {
          let sum = 0;
          for (let k = taps.offset[i]!; k < taps.offset[i]! + taps.count[i]!; k += 1) sum += taps.weight[k]!;
          expect(sum).toBeCloseTo(1, 6);
        }
      }
    }
  });
});

describe('vecino más cercano', () => {
  it('2x duplica cada píxel exactamente', async () => {
    const src = noisy(5, 3);
    const out = await resample(src, full(src), 10, 6, 'nearest');
    for (let y = 0; y < 6; y += 1) for (let x = 0; x < 10; x += 1) expect(at(out, x, y)).toEqual(at(src, x >> 1, y >> 1));
  });

  it('3x y 4x repiten cada píxel 3 y 4 veces', async () => {
    const src = noisy(4, 4);
    for (const f of [3, 4]) {
      const out = await resample(src, full(src), 4 * f, 4 * f, 'nearest');
      for (let y = 0; y < 4 * f; y += 1) for (let x = 0; x < 4 * f; x += 1) expect(at(out, x, y)).toEqual(at(src, Math.floor(x / f), Math.floor(y / f)));
    }
  });

  it('1,5x reparte dos píxeles en tres sin errores de redondeo', async () => {
    const src = image(2, 1, (x) => [x * 200, 0, 0, 255]);
    const out = await resample(src, full(src), 3, 1, 'nearest');
    expect([at(out, 0, 0)[0], at(out, 1, 0)[0], at(out, 2, 0)[0]]).toEqual([0, 200, 200]);
  });
});

describe('métodos con filtro', () => {
  it('una imagen constante sigue constante con todos los métodos y escalas', async () => {
    const src = image(7, 5, () => [40, 120, 220, 255]);
    for (const method of RESAMPLE_METHODS) {
      for (const [w, h] of [
        [14, 10],
        [11, 8],
        [21, 15],
        [28, 20],
        [3, 2],
      ]) {
        const out = await resample(src, full(src), w!, h!, method);
        for (let i = 0; i < out.data.length; i += 4) expect([...out.data.slice(i, i + 4)]).toEqual([40, 120, 220, 255]);
      }
    }
  });

  it('al mismo tamaño todos devuelven la imagen idéntica', async () => {
    const src = noisy(9, 6);
    for (const method of RESAMPLE_METHODS) {
      const out = await resample(src, full(src), 9, 6, method);
      expect([...out.data]).toEqual([...src.data]);
    }
  });

  it('bilineal 2x de [0, 100] da [0, 25, 75, 100]', async () => {
    const src = image(2, 1, (x) => [x * 100, x * 100, x * 100, 255]);
    const out = await resample(src, full(src), 4, 1, 'bilinear');
    expect([0, 1, 2, 3].map((x) => at(out, x, 0)[0])).toEqual([0, 25, 75, 100]);
  });

  it('Lanczos sobre una rampa queda dentro de rango, crece y sigue la recta', async () => {
    const src = image(32, 1, (x) => [x * 8, x * 8, x * 8, 255]);
    const out = await resample(src, full(src), 128, 1, 'lanczos');
    let previous = -1;
    for (let x = 0; x < 128; x += 1) {
      const value = at(out, x, 0)[0]!;
      expect(value).toBeGreaterThanOrEqual(0);
      // La rampa acaba en 248; al repetir el borde Lanczos rebota como mucho 1 nivel (medido: 249).
      expect(value).toBeLessThanOrEqual(249);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
      // Lejos de los bordes, el valor es el de la recta en ese punto.
      if (x > 16 && x < 112) expect(Math.abs(value - ((x + 0.5) / 4 - 0.5) * 8)).toBeLessThanOrEqual(1);
    }
  });

  it('bicúbica y Lanczos amplían con más nitidez que la bilineal en un borde', async () => {
    const src = image(8, 1, (x) => (x < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
    const slope = async (method: 'bilinear' | 'bicubic' | 'lanczos') => {
      const out = await resample(src, full(src), 32, 1, method);
      return at(out, 16, 0)[0]! - at(out, 15, 0)[0]!;
    };
    expect(await slope('bicubic')).toBeGreaterThan(await slope('bilinear'));
    expect(await slope('lanczos')).toBeGreaterThan(await slope('bilinear'));
  });

  it('con alfa premultiplicado un píxel transparente no tiñe ni oscurece el borde', async () => {
    const src = image(2, 1, (x) => (x === 0 ? [255, 0, 0, 255] : [0, 255, 0, 0]));
    for (const method of ['bilinear', 'bicubic', 'lanczos'] as const) {
      const out = await resample(src, full(src), 8, 1, method);
      for (let x = 0; x < 8; x += 1) {
        const [r, g, b, a] = at(out, x, 0);
        if (a! > 0) expect([r, g, b]).toEqual([255, 0, 0]);
      }
      expect(at(out, 7, 0)[3]).toBe(0);
    }
  });

  it('en los bordes repite el borde: no entra negro desde fuera', async () => {
    const src = image(3, 3, () => [200, 200, 200, 255]);
    src.data.set([250, 250, 250, 255], 0);
    for (const method of ['bicubic', 'lanczos'] as const) {
      const out = await resample(src, full(src), 12, 12, method);
      expect(at(out, 0, 0)[0]).toBeGreaterThan(200);
      expect(at(out, 11, 11)[0]).toBe(200);
    }
  });

  it('al reducir un ajedrez fino promedia en lugar de elegir un color', async () => {
    const src = image(64, 64, (x, y) => ((x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const out = await resample(src, full(src), 16, 16, 'lanczos');
    for (let i = 0; i < out.data.length; i += 4) expect(Math.abs(out.data[i]! - 127.5)).toBeLessThan(4);
  });

  it('avanza hasta 1 y se puede cancelar entre franjas', async () => {
    const src = noisy(64, 64);
    const seen: number[] = [];
    await resample(src, full(src), 256, 256, 'lanczos', { onProgress: (value) => seen.push(value) });
    expect(seen.at(-1)).toBe(1);
    await expect(resample(src, full(src), 1024, 1024, 'bicubic', { isCancelled: () => true })).rejects.toBeInstanceOf(ResampleCancelled);
  });

  it('rechaza tamaños imposibles', () => {
    const src = noisy(4, 4);
    expect(() => resample(src, full(src), 0, 4, 'lanczos')).toThrow();
    expect(() => resample(src, full(src), 2.5, 4, 'lanczos')).toThrow();
  });
});
