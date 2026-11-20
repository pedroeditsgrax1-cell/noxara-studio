// Mejora, bloque 1: el alfa del hueco con IA ya no es un borrón (difusión) sino una continuación nítida.
import { describe, expect, it } from 'vitest';
import { capHoleAlpha } from '../core/retouch/alpha-cap';
import { classicEngine } from '../core/retouch/classic';
import { fillAlpha } from './lama';

describe('tope del alfa rellenado', () => {
  it('un hueco junto al borde tenue de un sujeto no queda más opaco que ese borde', () => {
    const width = 80;
    const height = 80;
    const data = new Uint8ClampedArray(width * height * 4);
    // Sujeto opaco arriba que se difumina hasta y = 30 (alfa 0 desde ahí).
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        data.set([40, 170, 90, Math.max(0, Math.min(255, (30 - y) * 20))], i);
      }
    }
    const hole = new Uint8Array(width * height);
    for (let y = 28; y < 60; y += 1) for (let x = 20; x < 60; x += 1) hole[y * width + x] = 1;
    // Un relleno malo que alarga el sujeto (opaco dentro del hueco).
    for (let p = 0; p < hole.length; p += 1) if (hole[p]) data[p * 4 + 3] = 255;
    const lowered = capHoleAlpha(data, hole, width, height);
    expect(lowered).toBeGreaterThan(0);
    let max = 0;
    for (let y = 40; y < 60; y += 1) for (let x = 20; x < 60; x += 1) max = Math.max(max, data[(y * width + x) * 4 + 3] as number);
    expect(max).toBeLessThanOrEqual(80);
  });

  it('junto a algo opaco no cambia nada', () => {
    const width = 40;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    const hole = new Uint8Array(width * height);
    for (let y = 10; y < 30; y += 1) for (let x = 10; x < 30; x += 1) hole[y * width + x] = 1;
    expect(capHoleAlpha(data, hole, width, height)).toBe(0);
  });

  it('el relleno clásico real tampoco alarga el borde tenue', async () => {
    const width = 96;
    const height = 96;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const d = Math.hypot(x - 48, y - 20);
        data.set([40, 170, 90, Math.max(0, Math.min(255, (30 - d) * 25))], (y * width + x) * 4);
      }
    }
    // El hueco empieza donde el borde ya es tenue (alfa ≈ 25 en su lado de arriba).
    const hole = new Uint8Array(width * height);
    for (let y = 49; y < 85; y += 1) for (let x = 24; x < 72; x += 1) hole[y * width + x] = 1;
    const out = await classicEngine.fill({ width, height, data }, hole, {});
    let max = 0;
    for (let p = 0; p < hole.length; p += 1) if (hole[p]) max = Math.max(max, out.data[p * 4 + 3] as number);
    expect(max).toBeLessThanOrEqual(60);
  });
});

describe('alfa del hueco con IA', () => {
  it('un límite opaco/transparente que cruza el hueco sigue nítido, sin velo', () => {
    const width = 64;
    const height = 64;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (x < 32) data.set([180, 120, 80, 255], i);
      }
    }
    // Hueco de 20 × 16 centrado en el límite.
    const hole = new Uint8Array(width * height);
    for (let y = 24; y < 40; y += 1) for (let x = 22; x < 42; x += 1) hole[y * width + x] = 1;
    const alpha = fillAlpha({ width, height, data }, hole);
    const row = 32;
    for (const x of [22, 25, 28]) expect(alpha[row * width + x]).toBeGreaterThan(240);
    for (const x of [35, 38, 41]) expect(alpha[row * width + x]).toBe(0);
    // Fuera del hueco el alfa es el del recorte.
    expect(alpha[5 * width + 5]).toBe(255);
    expect(alpha[5 * width + 60]).toBe(0);
  });
});
