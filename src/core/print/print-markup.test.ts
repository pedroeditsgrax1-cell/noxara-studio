import { describe, expect, it } from 'vitest';
import { pageMillimeters, printMarkup } from './print-markup';

describe('imprimir directo', () => {
  it('convierte la página a su medida real en milímetros', () => {
    expect(pageMillimeters({ width: 2480, height: 3508, dpi: 300 })).toEqual({ width: 209.97, height: 297.01 });
    expect(pageMillimeters({ width: 744, height: 1039, dpi: 300 })).toEqual({ width: 62.99, height: 87.97 });
  });

  it('cada página ocupa la hoja entera, sin márgenes', () => {
    const html = printMarkup({ width: 63, height: 88 }, ['blob:a', 'blob:b'], 'Cartas <1>');
    expect(html).toContain('@page{size:63mm 88mm;margin:0}');
    expect(html).toContain('<img src="blob:a" alt=""><img src="blob:b" alt="">');
    expect(html).toContain('<title>Cartas &#60;1&#62;</title>');
  });
});
