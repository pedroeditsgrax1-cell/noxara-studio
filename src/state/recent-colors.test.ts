import { describe, expect, it } from 'vitest';
import { pushRecent } from './recent-colors';

describe('colores recientes', () => {
  it('pone el último al frente, sin repetir y con máximo', () => {
    expect(pushRecent(['#111111', '#222222'], '#222222')).toEqual(['#222222', '#111111']);
    expect(pushRecent(['#111111'], '#abcdef')).toEqual(['#ABCDEF', '#111111']);
    expect(pushRecent(['#1', '#2', '#3'].map((c) => c.padEnd(7, '0')), '#999999', 2)).toEqual(['#999999', '#100000']);
  });

  it('ignora lo que no es un color', () => {
    expect(pushRecent(['#111111'], 'morado')).toEqual(['#111111']);
  });
});
