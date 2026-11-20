// Quitar fondo: entrada del modelo, normalización, remuestreo, refinado de bordes y resultados.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { backgroundMask, boxMean, colorRefine, coverage, cutout, editorMaskSize, fitSide, matteFromModel, matteInput, normalizeMatte, refineRadius, resizePlane, type FloatPlane } from './matte';

function solid(width: number, height: number, rgba: [number, number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set(rgba, i * 4);
  return { width, height, data };
}

/**
 * Escena con bordes difíciles: un sujeto redondo con «pelo» (líneas de 1 px que salen de él)
 * sobre un fondo con textura de otro color. Devuelve la foto y su opacidad verdadera.
 */
function hairScene(size: number): { image: RGBAImage; alpha: FloatPlane } {
  const image = solid(size, size, [0, 0, 0, 255]);
  const alpha = new Float32Array(size * size);
  const c = size / 2;
  const radius = size * 0.28;
  let seed = 7;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      // Fondo: verde azulado con vetas.
      const vein = 20 * Math.sin(x * 0.21) * Math.sin(y * 0.13);
      image.data.set([40 + vein, 150 + vein, 140 + rand() * 20, 255], i * 4);
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      const a = Math.min(1, Math.max(0, radius - d + 0.5));
      alpha[i] = a;
    }
  }
  // Pelo: 40 líneas finas que salen del borde, del mismo color que el sujeto.
  for (let k = 0; k < 40; k += 1) {
    const angle = (k / 40) * Math.PI * 2;
    for (let s = 0; s < size * 0.16; s += 0.5) {
      const x = Math.round(c + Math.cos(angle) * (radius + s));
      const y = Math.round(c + Math.sin(angle) * (radius + s));
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      alpha[y * size + x] = 1;
    }
  }
  // El sujeto es marrón cálido; se mezcla con el fondo según su opacidad.
  for (let i = 0; i < size * size; i += 1) {
    const a = alpha[i] as number;
    for (let ch = 0; ch < 3; ch += 1) {
      const fg = [150, 90, 50][ch] as number;
      image.data[i * 4 + ch] = fg * a + (image.data[i * 4 + ch] as number) * (1 - a);
    }
  }
  return { image, alpha: { width: size, height: size, data: alpha } };
}

const mae = (a: Float32Array, b: Float32Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs((a[i] as number) - (b[i] as number));
  return sum / a.length;
};

describe('quitar fondo: entrada y salida del modelo', () => {
  it('lleva la foto a 1 × 3 × lado × lado con valor / 255 − 0,5', () => {
    const input = matteInput(solid(300, 200, [255, 0, 128, 255]), 64);
    expect(input).toHaveLength(3 * 64 * 64);
    expect(input[0]).toBeCloseTo(0.5, 5);
    expect(input[64 * 64]).toBeCloseTo(-0.5, 5);
    expect(input[2 * 64 * 64]).toBeCloseTo(128 / 255 - 0.5, 5);
  });

  it('lo transparente entra como gris medio (0), no como negro', () => {
    const input = matteInput(solid(32, 32, [0, 0, 0, 0]), 16);
    expect(Math.max(...input.map(Math.abs))).toBe(0);
  });

  it('estira la salida a 0–1 y detecta una salida plana', () => {
    const { data, range } = normalizeMatte(Float32Array.from([0.2, 0.4, 0.6]));
    expect(range).toBeCloseTo(0.4, 6);
    expect([...data].map((v) => Math.round(v * 100) / 100)).toEqual([0, 0.5, 1]);
    expect(normalizeMatte(Float32Array.from([0.3, 0.3])).range).toBe(0);
  });

  it('remuestrea sin salirse de rango y una constante sigue constante', () => {
    const constant = resizePlane({ width: 4, height: 4, data: new Float32Array(16).fill(0.7) }, { width: 9, height: 5 });
    expect(Math.min(...constant.data)).toBeCloseTo(0.7, 6);
    expect(Math.max(...constant.data)).toBeCloseTo(0.7, 6);
    const step = resizePlane({ width: 2, height: 1, data: Float32Array.from([0, 1]) }, { width: 4, height: 1 });
    expect([...step.data]).toEqual([0, 0.25, 0.75, 1]);
    const down = resizePlane({ width: 8, height: 1, data: Float32Array.from([0, 0, 0, 0, 1, 1, 1, 1]) }, { width: 2, height: 1 });
    expect([...down.data]).toEqual([0, 1]);
  });

  it('la media por ventana coincide con la cuenta directa, también en los bordes', () => {
    const width = 13;
    const height = 7;
    const data = Float32Array.from({ length: width * height }, (_, i) => ((i * 37) % 11) / 10);
    const fast = boxMean(data, width, height, 2);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sum = 0;
        let count = 0;
        for (let yy = Math.max(0, y - 2); yy <= Math.min(height - 1, y + 2); yy += 1)
          for (let xx = Math.max(0, x - 2); xx <= Math.min(width - 1, x + 2); xx += 1) {
            sum += data[yy * width + xx] as number;
            count += 1;
          }
        expect(fast[y * width + x]).toBeCloseTo(sum / count, 5);
      }
    }
  });
});

describe('quitar fondo: bordes finos', () => {
  it('el refinado por color acerca el borde a la verdad mucho más que ampliar sin más (pelo)', () => {
    const size = 512;
    const { image, alpha } = hairScene(size);
    // Lo que da un modelo a menos resolución: la opacidad reducida a la cuarta parte.
    const low = resizePlane(alpha, { width: 128, height: 128 });
    const blurry = resizePlane(low, { width: size, height: size });
    const refined = colorRefine(image, blurry, refineRadius({ width: size, height: size }, 128));
    const before = mae(blurry.data, alpha.data);
    const after = mae(refined.data, alpha.data);
    // Medido: de 0,0257 a 0,0143.
    expect(after).toBeLessThan(before * 0.6);
    // Lo claramente sujeto o fondo no cambia.
    expect(refined.data[0]).toBe(blurry.data[0]);
    expect(refined.data[(size / 2) * size + size / 2]).toBe(blurry.data[(size / 2) * size + size / 2]);
    for (const value of refined.data) expect(value >= 0 && value <= 1).toBe(true);
  });

  it('matteFromModel normaliza, remuestrea y refina al tamaño de la guía', () => {
    const { image, alpha } = hairScene(256);
    const low = resizePlane(alpha, { width: 64, height: 64 });
    const raw = Float32Array.from(low.data, (v) => 0.1 + v * 0.5);
    const plain = matteFromModel(raw, 64, image, false);
    const refined = matteFromModel(raw, 64, image, true);
    expect(plain.matte.width).toBe(256);
    expect(refined.range).toBeCloseTo(0.5, 2);
    expect(mae(refined.matte.data, alpha.data)).toBeLessThan(mae(plain.matte.data, alpha.data));
    expect(coverage(refined.matte)).toBeGreaterThan(0.2);
    expect(matteFromModel(new Float32Array(64 * 64).fill(0.2), 64, image, true).range).toBe(0);
  });
});

describe('quitar fondo: resultados', () => {
  it('la máscara del modo foto es blanca en el fondo y negra en el sujeto', () => {
    const mask = backgroundMask({ width: 3, height: 1, data: Float32Array.from([0, 0.5, 1]) });
    expect([...mask.data]).toEqual([255, 128, 0]);
  });

  it('el recorte multiplica el alfa sin tocar el color y deja (0, 0, 0, 0) lo transparente', () => {
    const image: RGBAImage = { width: 3, height: 1, data: Uint8ClampedArray.from([10, 20, 30, 255, 40, 50, 60, 200, 70, 80, 90, 255]) };
    const out = cutout(image, { width: 3, height: 1, data: Float32Array.from([1, 0.5, 0]) });
    expect([...out.data]).toEqual([10, 20, 30, 255, 40, 50, 60, 100, 0, 0, 0, 0]);
  });

  it('la máscara tiene el tamaño que usa el pincel del modo foto', () => {
    expect(editorMaskSize(4 / 3)).toEqual({ width: 2048, height: 1536 });
    expect(editorMaskSize(3 / 4)).toEqual({ width: 1536, height: 2048 });
    expect(fitSide({ width: 4000, height: 3000 }, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitSide({ width: 800, height: 600 }, 2048)).toEqual({ width: 800, height: 600 });
  });
});
