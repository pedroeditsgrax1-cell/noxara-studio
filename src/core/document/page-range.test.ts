import { describe, expect, it } from 'vitest';
import { formatPageRange, parsePageRange } from './page-range';

describe('rangos de páginas', () => {
  it('lee números, tramos, tramos abiertos y repetidos', () => {
    expect(parsePageRange('1-3, 5', 8)).toEqual({ ok: true, pages: [0, 1, 2, 4] });
    expect(parsePageRange('5;2', 8)).toEqual({ ok: true, pages: [1, 4] });
    expect(parsePageRange(' 7- ', 8)).toEqual({ ok: true, pages: [6, 7] });
    expect(parsePageRange('-2', 8)).toEqual({ ok: true, pages: [0, 1] });
    expect(parsePageRange('4-2', 8)).toEqual({ ok: true, pages: [1, 2, 3] });
    expect(parsePageRange('2 a 4', 8)).toEqual({ ok: true, pages: [1, 2, 3] });
    expect(parsePageRange('1–2, 2, 1', 8)).toEqual({ ok: true, pages: [0, 1] });
  });

  it('explica lo que no entiende o no existe', () => {
    expect(parsePageRange('', 3)).toEqual({ ok: false, issue: 'empty' });
    expect(parsePageRange(' , ', 3)).toEqual({ ok: false, issue: 'empty' });
    expect(parsePageRange('uno', 3)).toEqual({ ok: false, issue: 'invalid' });
    expect(parsePageRange('1-2-3', 3)).toEqual({ ok: false, issue: 'invalid' });
    expect(parsePageRange('-', 3)).toEqual({ ok: false, issue: 'invalid' });
    expect(parsePageRange('0', 3)).toEqual({ ok: false, issue: 'out-of-range' });
    expect(parsePageRange('2-9', 3)).toEqual({ ok: false, issue: 'out-of-range' });
  });

  it('escribe índices como un rango corto', () => {
    expect(formatPageRange([0, 1, 2, 4, 6, 7])).toBe('1-3, 5, 7-8');
    expect(formatPageRange([3, 1, 1])).toBe('2, 4');
    expect(formatPageRange([])).toBe('');
  });
});
