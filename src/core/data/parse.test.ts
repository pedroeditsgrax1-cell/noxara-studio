import { describe, expect, it } from 'vitest';
import { parseNumber, parseRows, parseSeries } from './parse';

describe('leer datos', () => {
  it('separa por tabulador (pegado de Excel), punto y coma o coma', () => {
    expect(parseRows('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseRows('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseRows('a, b\n1, 2\n\n')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('empareja filas cortas y recorta a 30 × 10', () => {
    expect(parseRows('a,b,c\n1')).toEqual([['a', 'b', 'c'], ['1', '', '']]);
    expect(parseRows(Array.from({ length: 40 }, () => Array(14).fill('x').join(',')).join('\n'))).toHaveLength(30);
    expect(parseRows(Array(14).fill('x').join(','))[0]).toHaveLength(10);
  });

  it('lee números con pesos, por ciento, miles y coma decimal', () => {
    expect(parseNumber('$1,234')).toBe(1234);
    expect(parseNumber('1.234,50')).toBe(1234.5);
    expect(parseNumber('1,5')).toBe(1.5);
    expect(parseNumber('45 %')).toBe(45);
    expect(parseNumber('-3.2')).toBe(-3.2);
    expect(parseNumber('hola')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('arma la serie de una gráfica y se salta el encabezado', () => {
    expect(parseSeries('Mes;Ventas\nEnero;120\nFebrero;95,5')).toEqual([
      { label: 'Enero', value: 120 },
      { label: 'Febrero', value: 95.5 },
    ]);
  });
});
