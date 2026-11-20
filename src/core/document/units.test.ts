import { describe, expect, it } from 'vitest';
import { resolveCustomSize } from '../../features/projects/customSize';
import { SIZE_PRESETS, findPreset, presetPixels } from './sizes';
import {
  DPI_PRINT,
  DPI_SCREEN,
  MAX_SIDE_PX,
  checkPixelSize,
  convertValue,
  fromPixels,
  parseDimension,
  toPixels,
} from './units';

describe('conversión de unidades', () => {
  it('deja los píxeles tal cual', () => {
    expect(toPixels(1080, 'px', DPI_PRINT)).toBe(1080);
    expect(fromPixels(1080, 'px', DPI_SCREEN)).toBe(1080);
  });

  it('convierte pulgadas, centímetros y milímetros según los ppp', () => {
    expect(toPixels(1, 'in', DPI_PRINT)).toBe(300);
    expect(toPixels(1, 'in', DPI_SCREEN)).toBe(72);
    expect(toPixels(2.54, 'cm', DPI_PRINT)).toBe(300);
    expect(toPixels(25.4, 'mm', DPI_PRINT)).toBe(300);
  });

  it('da los píxeles exactos de Carta y A4 a 300 ppp', () => {
    expect(presetPixels(findPreset('doc-letter')!)).toEqual({ width: 2550, height: 3300 });
    expect(presetPixels(findPreset('doc-a4')!)).toEqual({ width: 2480, height: 3508 });
  });

  it('vuelve de píxeles a la unidad física', () => {
    expect(fromPixels(300, 'in', DPI_PRINT)).toBeCloseTo(1);
    expect(fromPixels(300, 'cm', DPI_PRINT)).toBeCloseTo(2.54);
    expect(fromPixels(300, 'mm', DPI_PRINT)).toBeCloseTo(25.4);
  });

  it('conserva la medida física al cambiar de unidad', () => {
    expect(convertValue(10, 'cm', 'mm', DPI_PRINT)).toBe(100);
    expect(convertValue(1, 'in', 'cm', DPI_PRINT)).toBe(2.54);
    expect(convertValue(1, 'in', 'px', DPI_PRINT)).toBe(300);
    expect(convertValue(300, 'px', 'in', DPI_PRINT)).toBe(1);
  });

  it('todos los tamaños predefinidos están dentro de los límites', () => {
    for (const preset of SIZE_PRESETS) {
      const { width, height } = presetPixels(preset);
      expect(checkPixelSize(width, height)).toBeNull();
    }
  });
});

describe('lectura de medidas', () => {
  it('acepta coma o punto decimal', () => {
    expect(parseDimension('21,59')).toBe(21.59);
    expect(parseDimension(' 8.5 ')).toBe(8.5);
    expect(parseDimension('1080')).toBe(1080);
  });

  it('rechaza lo que no es un número positivo', () => {
    for (const value of ['', 'abc', '-5', '1e3', '1.2.3', 'Infinity']) {
      expect(parseDimension(value)).toBeNull();
    }
  });
});

describe('límites de tamaño', () => {
  it('detecta tamaños fuera de rango', () => {
    expect(checkPixelSize(10, 100)).toBe('too-small');
    expect(checkPixelSize(MAX_SIDE_PX + 1, 100)).toBe('too-large');
    expect(checkPixelSize(14000, 14000)).toBe('area-too-large');
    expect(checkPixelSize(1080, 1080)).toBeNull();
  });

  it('explica el problema en el formulario personalizado', () => {
    expect(resolveCustomSize('1200', '800', 'px', DPI_SCREEN)).toEqual({ width: 1200, height: 800, error: null });
    expect(resolveCustomSize('21,59', '27,94', 'cm', DPI_PRINT)).toEqual({ width: 2550, height: 3300, error: null });
    expect(resolveCustomSize('abc', '800', 'px', DPI_SCREEN).error).not.toBeNull();
    expect(resolveCustomSize('0', '800', 'px', DPI_SCREEN).error).not.toBeNull();
    expect(resolveCustomSize('5', '5', 'px', DPI_SCREEN).error).toContain('pequeño');
    expect(resolveCustomSize('100', '100', 'in', DPI_PRINT).error).toContain('grande');
  });
});
