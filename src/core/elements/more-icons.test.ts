import { describe, expect, it } from 'vitest';
import { MORE_ICONS, searchMoreIcons, searchWords } from './more-icons';

describe('más iconos (versión 1.2.2)', () => {
  it('trae más de 1 500 iconos con piezas válidas', () => {
    expect(MORE_ICONS.length).toBeGreaterThan(1500);
    for (const icon of MORE_ICONS) {
      expect(icon.parts.length, icon.id).toBeGreaterThan(0);
      for (const part of icon.parts) expect(part.d, icon.id).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/);
    }
  });

  it('no repite iconos de la lista corta ni trae logotipos de marcas', () => {
    const ids = new Set(MORE_ICONS.map((icon) => icon.id));
    expect(ids.has('heart')).toBe(false);
    expect(ids.has('github')).toBe(false);
    expect(ids.size).toBe(MORE_ICONS.length);
  });

  it('busca en español con la traducción y en inglés', () => {
    expect(searchWords('Perros')).toContain('dog');
    expect(searchMoreIcons('perro').length).toBeGreaterThan(0);
    expect(searchMoreIcons('dog').map((icon) => icon.id)).toEqual(searchMoreIcons('perro').map((icon) => icon.id));
  });
});
