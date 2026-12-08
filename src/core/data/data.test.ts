import { describe, expect, it } from 'vitest';
import type { DocumentObject, TextObject, VectorObject } from '../document/model';
import { buildChart, CHART_KINDS } from './chart';
import { buildTable, columnWidths } from './table';

const STYLE = { font: 'Inter Variable', text: 'black', axis: 'gray', gap: 'white', palette: ['red', 'blue', 'green'], showValues: true };
const texts = (objects: DocumentObject[]) => objects.filter((object): object is TextObject => object.type === 'text').map((object) => object.text);
const inside = (objects: DocumentObject[], width: number, height: number) =>
  objects.every((object) => object.x >= -0.01 && object.y >= -0.5 && object.x + object.width <= width + 0.01 && object.y + object.height <= height + 0.5);

describe('tablas', () => {
  const rows = [
    ['Producto', 'Precio'],
    ['Pin 44 mm', '$25'],
    ['Photocard', '$15'],
  ];

  it('una celda por casilla, con su texto, y todo dentro de la caja', () => {
    const objects = buildTable(rows, 600, 300, { font: 'Inter Variable', text: 'black', header: { fill: 'navy', text: 'white' }, stripe: 'beige', fill: 'white', border: 'gray' });
    expect(objects.filter((object) => object.type === 'rect')).toHaveLength(6);
    expect(texts(objects)).toEqual(['Producto', 'Precio', 'Pin 44 mm', '$25', 'Photocard', '$15']);
    expect(inside(objects, 600, 300)).toBe(true);
  });

  it('el encabezado va en negritas y los precios a la derecha', () => {
    const objects = buildTable(rows, 600, 300, { font: 'Inter Variable', text: 'black', header: { fill: 'navy', text: 'white' }, stripe: null, fill: 'white', border: 'gray' });
    const header = objects.find((object): object is TextObject => object.type === 'text' && object.text === 'Producto');
    const price = objects.find((object): object is TextObject => object.type === 'text' && object.text === '$25');
    expect(header?.fontWeight).toBe(700);
    expect(header?.color).toBe('white');
    expect(price?.align).toBe('right');
  });

  it('las columnas suman el ancho y la de texto largo es más ancha', () => {
    const widths = columnWidths([['Una descripción bastante larga', 'Sí']], 500);
    expect(widths.reduce((sum, value) => sum + value, 0)).toBeCloseTo(500);
    expect(widths[0]!).toBeGreaterThan(widths[1]!);
  });
});

describe('gráficas', () => {
  const points = [
    { label: 'Pines', value: 120 },
    { label: 'Cartas', value: 80 },
    { label: 'Stickers', value: 40 },
  ];

  it.each(CHART_KINDS.map((kind) => [kind] as const))('%s: dibujo más sus textos, dentro de la caja', (kind) => {
    const objects = buildChart(kind, points, 800, 500, STYLE);
    const drawing = objects.find((object): object is VectorObject => object.type === 'vector');
    expect(drawing).toBeDefined();
    expect(drawing!.parts.length).toBeGreaterThan(0);
    expect(inside(objects, 800, 500)).toBe(true);
    expect(texts(objects).join(' ')).toContain('Pines');
  });

  it('las columnas son proporcionales al valor', () => {
    const [drawing] = buildChart('columnas', points, 800, 500, STYLE) as [VectorObject];
    const heights = drawing.parts.slice(0, 3).map((item) => {
      const numbers = item.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      return numbers[3]! - numbers[1]!;
    });
    expect(heights[0]! / heights[2]!).toBeCloseTo(3);
  });

  it('el pastel reparte el 100 % en su leyenda', () => {
    const legend = texts(buildChart('pastel', points, 800, 500, STYLE));
    expect(legend).toEqual(['Pines · 50 %', 'Cartas · 33.33 %', 'Stickers · 16.67 %']);
  });

  it('una sola rebanada de 100 % también se dibuja', () => {
    const [drawing] = buildChart('dona', [{ label: 'Todo', value: 5 }], 400, 300, STYLE) as [VectorObject];
    expect(drawing.parts).toHaveLength(1);
    expect(drawing.parts[0]!.d.match(/A/g)!.length).toBe(4);
  });

  it('sin datos no hay gráfica', () => {
    expect(buildChart('columnas', [], 400, 300, STYLE)).toEqual([]);
  });
});
