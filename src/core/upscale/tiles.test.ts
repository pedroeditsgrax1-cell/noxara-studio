// Teselado con solape: cubre todo, no deja costuras y se detiene si se cancela.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { resample } from './resample';
import { tileCount, tileStarts, TileModelError, TilesCancelled, upscaleTiled, type PlanarImage, type TileEngine } from './tiles';

let seed = 3;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
function noisy(width: number, height: number): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([Math.floor(rand() * 256), Math.floor(rand() * 256), Math.floor(rand() * 256), 255], i);
  return { width, height, data };
}

/** «Modelo» de prueba: vecino más cercano ×k, con un error opcional cerca del borde de cada tesela. */
function fakeModel(k: number, edgeError = 0, edgeWidth = 3): (input: PlanarImage) => Promise<PlanarImage> {
  return async (input) => {
    const width = input.width * k;
    const height = input.height * k;
    const plane = width * height;
    const inPlane = input.width * input.height;
    const data = new Float32Array(plane * 3);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const near = x < edgeWidth || y < edgeWidth || x >= width - edgeWidth || y >= height - edgeWidth;
        const s = Math.floor(y / k) * input.width + Math.floor(x / k);
        for (let c = 0; c < 3; c += 1) data[c * plane + y * width + x] = input.data[c * inPlane + s]! + (near ? edgeError : 0);
      }
    }
    return { width, height, data };
  };
}

const engine = (infer: TileEngine['infer'], tile = 60, overlap = 10): TileEngine => ({ tile, overlap, multiple: 8, infer });

describe('reparto de teselas', () => {
  it('cubre el lado entero, solapa al menos lo pedido y la última acaba en el borde', () => {
    for (const size of [1, 7, 60, 61, 100, 128, 129, 241, 500, 1031]) {
      const starts = tileStarts(size, 60, 10);
      const len = Math.min(60, size);
      expect(starts[0]).toBe(0);
      expect(starts.at(-1)! + len).toBe(size);
      for (let i = 1; i < starts.length; i += 1) {
        expect(starts[i - 1]! + len - starts[i]!).toBeGreaterThanOrEqual(10);
        expect(starts[i]!).toBeGreaterThan(starts[i - 1]!);
      }
    }
    expect(tileCount(1024, 1024, 128, 16)).toBe(81);
  });
});

describe('superresolución por teselas', () => {
  it('con un modelo exacto el resultado es idéntico a ampliar la imagen entera (sin costuras)', async () => {
    const src = noisy(203, 131);
    const { image, scale } = await upscaleTiled(src, { x: 0, y: 0, width: 203, height: 131 }, engine(fakeModel(2)));
    expect(scale).toBe(2);
    const direct = await resample(src, { x: 0, y: 0, width: 203, height: 131 }, 406, 262, 'nearest');
    let worst = 0;
    for (let i = 0; i < image.data.length; i += 1) worst = Math.max(worst, Math.abs(image.data[i]! - direct.data[i]!));
    // Solo el redondeo de pasar de 0–255 a 0–1 y volver.
    expect(worst).toBeLessThanOrEqual(1);
  });

  it('una zona del original se amplía en su sitio', async () => {
    const src = noisy(150, 90);
    const region = { x: 37, y: 11, width: 70, height: 66 };
    const { image } = await upscaleTiled(src, region, engine(fakeModel(4), 32, 8));
    const direct = await resample(src, region, 280, 264, 'nearest');
    let worst = 0;
    for (let i = 0; i < image.data.length; i += 1) worst = Math.max(worst, Math.abs(image.data[i]! - direct.data[i]!));
    expect(worst).toBeLessThanOrEqual(1);
  });

  it('si el modelo falla cerca del borde de cada tesela, la fusión suave lo esconde', async () => {
    const flat: RGBAImage = { width: 200, height: 200, data: new Uint8ClampedArray(200 * 200 * 4).fill(128) };
    const region = { x: 0, y: 0, width: 200, height: 200 };
    const { image } = await upscaleTiled(flat, region, engine(fakeModel(2, 0.2, 3), 64, 16));
    // Ignorando el borde exterior de la imagen (ahí no hay vecina con la que fundir).
    let worstStep = 0;
    let worstError = 0;
    for (let y = 4; y < image.height - 4; y += 1) {
      for (let x = 4; x < image.width - 4; x += 1) {
        const i = (y * image.width + x) * 4;
        worstError = Math.max(worstError, Math.abs(image.data[i]! - 128));
        worstStep = Math.max(worstStep, Math.abs(image.data[i]! - image.data[i + 4]!));
      }
    }
    // Sin fusión el salto sería de 0,2 × 255 = 51 niveles.
    expect(worstError).toBeLessThan(8);
    expect(worstStep).toBeLessThan(6);
  });

  it('las teselas pequeñas se completan hasta el múltiplo y se recortan después', async () => {
    const src = noisy(13, 5);
    const sizes: string[] = [];
    const { image } = await upscaleTiled(src, { x: 0, y: 0, width: 13, height: 5 }, engine(async (input) => {
      sizes.push(`${input.width}x${input.height}`);
      return fakeModel(3)(input);
    }));
    expect(sizes).toEqual(['16x8']);
    expect([image.width, image.height]).toEqual([39, 15]);
  });

  it('avisa del avance y se detiene al cancelar', async () => {
    const src = noisy(200, 200);
    const seen: number[] = [];
    await upscaleTiled(src, { x: 0, y: 0, width: 200, height: 200 }, engine(fakeModel(2)), { onTile: (done) => seen.push(done) });
    expect(seen).toEqual(Array.from({ length: tileCount(200, 200, 60, 10) }, (_, i) => i + 1));
    let calls = 0;
    await expect(
      upscaleTiled(src, { x: 0, y: 0, width: 200, height: 200 }, engine(fakeModel(2)), { isCancelled: () => ++calls > 3 }),
    ).rejects.toBeInstanceOf(TilesCancelled);
  });

  it('rechaza un modelo que no amplía un número entero de veces', async () => {
    const src = noisy(40, 40);
    const bad = async (input: PlanarImage) => ({ width: input.width + 3, height: input.height, data: new Float32Array((input.width + 3) * input.height * 3) });
    await expect(upscaleTiled(src, { x: 0, y: 0, width: 40, height: 40 }, engine(bad))).rejects.toBeInstanceOf(TileModelError);
  });
});
