import { describe, expect, it } from 'vitest';
import { CLOTHING_REGIONS, CLOTHING_SIZE, isClothingSheet } from './clothing';

describe('ropa clásica de Roblox', () => {
  it('tiene las 18 caras: 6 del torso y 6 de cada brazo o pierna', () => {
    expect(CLOTHING_REGIONS).toHaveLength(18);
    for (const part of ['torso', 'derecho', 'izquierdo'] as const) {
      const faces = CLOTHING_REGIONS.filter((region) => region.part === part).map((region) => region.face).sort();
      expect(faces).toEqual(['B', 'D', 'F', 'L', 'R', 'U']);
    }
  });

  it('usa las medidas oficiales por cara', () => {
    for (const region of CLOTHING_REGIONS) {
      const size = `${region.width}x${region.height}`;
      if (region.part === 'torso') {
        expect(size).toBe(region.face === 'F' || region.face === 'B' ? '128x128' : region.face === 'U' || region.face === 'D' ? '128x64' : '64x128');
      } else {
        expect(size).toBe(region.face === 'U' || region.face === 'D' ? '64x64' : '64x128');
      }
    }
  });

  it('todo cabe en la hoja de 585 × 559 y nada se encima', () => {
    for (const [index, a] of CLOTHING_REGIONS.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(CLOTHING_SIZE.width);
      expect(a.y + a.height).toBeLessThanOrEqual(CLOTHING_SIZE.height);
      for (const b of CLOTHING_REGIONS.slice(index + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('reconoce la hoja por su tamaño', () => {
    expect(isClothingSheet({ width: 585, height: 559 })).toBe(true);
    expect(isClothingSheet({ width: 512, height: 512 })).toBe(false);
  });
});
