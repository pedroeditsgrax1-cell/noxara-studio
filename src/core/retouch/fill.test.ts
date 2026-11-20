// Calidad del relleno clásico sobre imágenes sintéticas con la verdad conocida.
import { describe, expect, it } from 'vitest';
import { diffuseFill, type FloatImage } from './diffuse';
import { holeArea, patchMatchFillSync } from './patchmatch';

/** Generador reproducible para el ruido de las texturas. */
function noise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

type Texture = (x: number, y: number, rand: () => number) => [number, number, number];

function makeImage(width: number, height: number, texture: Texture): FloatImage {
  const rand = noise(7);
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = texture(x, y, rand);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function squareHole(width: number, height: number, x0: number, y0: number, size: number): Uint8Array {
  const hole = new Uint8Array(width * height);
  for (let y = y0; y < y0 + size; y += 1) for (let x = x0; x < x0 + size; x += 1) hole[y * width + x] = 1;
  return hole;
}

function discHole(width: number, height: number, cx: number, cy: number, radius: number): Uint8Array {
  const hole = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (Math.hypot(x - cx, y - cy) <= radius) hole[y * width + x] = 1;
  return hole;
}

/** Pinta un «objeto» (un color plano que no está en la textura) dentro del hueco. */
function paintObject(image: FloatImage, hole: Uint8Array): FloatImage {
  const data = Float32Array.from(image.data);
  for (let p = 0; p < hole.length; p += 1) {
    if (!hole[p]) continue;
    data[p * 4] = 255;
    data[p * 4 + 1] = 0;
    data[p * 4 + 2] = 255;
  }
  return { ...image, data };
}

/** Error cuadrático medio en el hueco frente a la verdad. */
function holeMse(result: FloatImage, truth: FloatImage, hole: Uint8Array): number {
  let sum = 0;
  let count = 0;
  for (let p = 0; p < hole.length; p += 1) {
    if (!hole[p]) continue;
    for (let ch = 0; ch < 3; ch += 1) {
      const d = (result.data[p * 4 + ch] as number) - (truth.data[p * 4 + ch] as number);
      sum += d * d;
    }
    count += 3;
  }
  return sum / count;
}

/** Relleno de referencia ingenuo: el color medio de lo conocido. */
function meanFill(image: FloatImage, hole: Uint8Array): FloatImage {
  const data = Float32Array.from(image.data);
  const mean = [0, 0, 0];
  let count = 0;
  for (let p = 0; p < hole.length; p += 1) {
    if (hole[p]) continue;
    for (let ch = 0; ch < 3; ch += 1) mean[ch] = (mean[ch] as number) + (data[p * 4 + ch] as number);
    count += 1;
  }
  for (let p = 0; p < hole.length; p += 1) {
    if (!hole[p]) continue;
    for (let ch = 0; ch < 3; ch += 1) data[p * 4 + ch] = (mean[ch] as number) / count;
  }
  return { ...image, data };
}

/** Desviación típica de la luminancia dentro del hueco: un parche plano da casi 0. */
function holeStd(image: FloatImage, hole: Uint8Array): number {
  const values: number[] = [];
  for (let p = 0; p < hole.length; p += 1) {
    if (!hole[p]) continue;
    values.push(0.299 * (image.data[p * 4] as number) + 0.587 * (image.data[p * 4 + 1] as number) + 0.114 * (image.data[p * 4 + 2] as number));
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}

const TEXTURES: Record<string, Texture> = {
  rayas: (x, y, rand) => {
    const v = Math.sin(((x + y * 0.5) / 6) * Math.PI) > 0 ? 200 : 60;
    const n = (rand() - 0.5) * 20;
    return [v + n, v * 0.8 + n, 90 + n];
  },
  ladrillos: (x, y, rand) => {
    const row = Math.floor(y / 8);
    const offset = row % 2 === 0 ? 0 : 8;
    const mortar = y % 8 === 0 || (x + offset) % 16 === 0;
    const n = (rand() - 0.5) * 24;
    return mortar ? [200 + n, 200 + n, 190 + n] : [150 + n, 60 + n * 0.5, 40 + n * 0.5];
  },
  cuadros: (x, y, rand) => {
    const on = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 === 0;
    const n = (rand() - 0.5) * 16;
    return on ? [30 + n, 120 + n, 200 + n] : [230 + n, 220 + n, 120 + n];
  },
};

describe('relleno clásico por parches', () => {
  for (const [name, texture] of Object.entries(TEXTURES)) {
    it(`reconstruye la textura «${name}» mucho mejor que un color medio y sin dejarla plana`, () => {
      const truth = makeImage(96, 96, texture);
      const hole = squareHole(96, 96, 36, 38, 22);
      const input = paintObject(truth, hole);
      const filled = { ...input, data: Float32Array.from(input.data) };
      patchMatchFillSync(filled, hole, { seed: 3 });

      // Fuera del hueco no cambia nada.
      for (let p = 0; p < hole.length; p += 1) {
        if (hole[p]) continue;
        expect(filled.data[p * 4]).toBe(input.data[p * 4]);
      }
      // No queda nada del objeto (magenta) dentro.
      const mse = holeMse(filled, truth, hole);
      const mseMean = holeMse(meanFill(input, hole), truth, hole);
      const mseDiffuse = (() => {
        const copy = { ...input, data: Float32Array.from(input.data) };
        diffuseFill(copy, hole);
        return holeMse(copy, truth, hole);
      })();
      expect(mse, `ECM ${mse.toFixed(0)} frente a ${mseMean.toFixed(0)} del color medio`).toBeLessThan(mseMean * 0.5);
      expect(mse).toBeLessThan(mseDiffuse);
      // Con textura: la variación dentro del hueco se parece a la de la verdad.
      expect(holeStd(filled, hole)).toBeGreaterThan(holeStd(truth, hole) * 0.6);
    });
  }

  it('rellena un hueco redondo que toca el borde de la imagen', () => {
    const truth = makeImage(80, 64, TEXTURES.cuadros as Texture);
    const hole = discHole(80, 64, 6, 30, 12);
    const filled = paintObject(truth, hole);
    patchMatchFillSync(filled, hole, { seed: 5 });
    const mse = holeMse(filled, truth, hole);
    expect(mse).toBeLessThan(holeMse(meanFill(paintObject(truth, hole), hole), truth, hole) * 0.6);
    expect(holeStd(filled, hole)).toBeGreaterThan(10);
  });

  it('es reproducible con la misma semilla', () => {
    const truth = makeImage(64, 64, TEXTURES.rayas as Texture);
    const hole = squareHole(64, 64, 20, 20, 16);
    const a = paintObject(truth, hole);
    const b = paintObject(truth, hole);
    patchMatchFillSync(a, hole, { seed: 9 });
    patchMatchFillSync(b, hole, { seed: 9 });
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
  });

  it('una mota diminuta se difunde sin dejar el color del objeto', () => {
    const truth = makeImage(32, 32, () => [100, 150, 200]);
    const hole = squareHole(32, 32, 15, 15, 3);
    expect(holeArea(hole)).toBe(9);
    const filled = paintObject(truth, hole);
    patchMatchFillSync(filled, hole);
    expect(holeMse(filled, truth, hole)).toBeLessThan(1);
  });

  it('la difusión une bien un degradado suave', () => {
    const truth = makeImage(64, 64, (x) => [x * 4, 100, 255 - x * 4]);
    const hole = squareHole(64, 64, 24, 24, 12);
    const filled = paintObject(truth, hole);
    diffuseFill(filled, hole, 200);
    expect(holeMse(filled, truth, hole)).toBeLessThan(25);
  });
});
