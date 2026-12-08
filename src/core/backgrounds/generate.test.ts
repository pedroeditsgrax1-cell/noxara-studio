import { describe, expect, it } from 'vitest';
import { RECIPES, seeded, withAlpha } from './generate';

describe('fondos listos (versión 1.2.2)', () => {
  it('ofrece más de 30 fondos con nombres únicos', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(RECIPES.map((recipe) => recipe.name)).size).toBe(RECIPES.length);
  });

  it('la misma semilla da el mismo dibujo', () => {
    const a = seeded(42);
    const b = seeded(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seeded(1)()).not.toBe(seeded(2)());
  });

  it('agrega la transparencia al color', () => {
    expect(withAlpha('#FF0000', 0.5)).toBe('#FF000080');
    expect(withAlpha('#FF0000CC', 2)).toBe('#FF0000ff');
  });
});
