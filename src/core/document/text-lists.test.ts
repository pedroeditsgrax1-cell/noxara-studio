import { describe, expect, it } from 'vitest';
import { fitFontSize, listKind, renumber, toggleList } from './text-lists';

describe('listas en textos', () => {
  it('pone y quita viñetas sin tocar las líneas vacías', () => {
    const list = toggleList('Pan\n\nLeche', 'bullet');
    expect(list).toBe('• Pan\n\n• Leche');
    expect(listKind(list)).toBe('bullet');
    expect(toggleList(list, 'bullet')).toBe('Pan\n\nLeche');
  });

  it('numera, cambia de viñetas a números y renumera', () => {
    expect(toggleList('• Uno\n• Dos', 'number')).toBe('1. Uno\n2. Dos');
    expect(toggleList('1. Uno\n2. Dos', 'number')).toBe('Uno\nDos');
    expect(renumber('1. Uno\n5. Dos\n2. Tres')).toBe('1. Uno\n2. Dos\n3. Tres');
    expect(listKind('Hola\n• mundo')).toBeNull();
  });
});

describe('ajuste de la letra a la caja', () => {
  // Alto de un texto de 3 líneas: crece con el tamaño.
  const measure = (size: number) => size * 1.2 * 3;

  it('busca el tamaño más grande que cabe', () => {
    const size = fitFontSize(measure, 360, 200);
    expect(size).toBeGreaterThanOrEqual(99.5);
    expect(measure(size)).toBeLessThanOrEqual(360);
    expect(fitFontSize(measure, 100, 200)).toBe(27.5);
  });

  it('no pasa del máximo ni baja del mínimo', () => {
    expect(fitFontSize(measure, 10_000, 80)).toBe(80);
    expect(fitFontSize(measure, 1, 80)).toBe(4);
  });
});
