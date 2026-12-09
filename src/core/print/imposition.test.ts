// Varias piezas por hoja (versión 1.2.2): cuántas caben, marcas de corte y reversos alineados.
import { describe, expect, it } from 'vitest';
import { backCells, buildSlots, chunkSlots, layoutSheet, mmToPt, paperOptions } from './imposition';

const LETTER = { width: 612, height: 792 };
const CARD = { width: mmToPt(63), height: mmToPt(88) };

describe('imprimir varias por hoja', () => {
  it('caben 9 cartas de 63 × 88 mm en una hoja carta', () => {
    const layout = layoutSheet({ sheet: LETTER, item: CARD, margin: mmToPt(5), gap: 0, bleed: 0, marks: true });
    expect(layout.cols).toBe(3);
    expect(layout.rows).toBe(3);
    expect(layout.landscape).toBe(false);
    // Centradas: el mismo margen a la izquierda y a la derecha.
    const first = layout.cells[0]!;
    const last = layout.cells[8]!;
    expect(first.x).toBeCloseTo(LETTER.width - (last.x + CARD.width), 5);
    // Marcas: 4 cortes verticales y 4 horizontales, cada uno a ambos lados.
    expect(layout.marks).toHaveLength(16);
    // Ninguna marca cae encima de una pieza.
    for (const line of layout.marks) {
      for (const cell of layout.cells) {
        const insideX = Math.min(line.x1, line.x2) > cell.x + 0.01 && Math.max(line.x1, line.x2) < cell.x + CARD.width - 0.01;
        const insideY = Math.min(line.y1, line.y2) > cell.y + 0.01 && Math.max(line.y1, line.y2) < cell.y + CARD.height - 0.01;
        expect(insideX && insideY).toBe(false);
      }
    }
  });

  it('con sangrado, las piezas se separan para que sus imágenes no se encimen', () => {
    const bleed = mmToPt(3);
    const layout = layoutSheet({ sheet: LETTER, item: CARD, margin: mmToPt(5), gap: 0, bleed, marks: false });
    const [a, b] = layout.cells;
    expect(b!.x - (a!.x + CARD.width)).toBeCloseTo(2 * bleed, 5);
  });

  it('gira la hoja si así caben más', () => {
    const wide = { width: mmToPt(120), height: mmToPt(60) };
    const layout = layoutSheet({ sheet: LETTER, item: wide, margin: mmToPt(5), gap: mmToPt(2), bleed: 0, marks: false });
    expect(layout.landscape).toBe(true);
    expect(layout.perSheet).toBe(6);
    const tall = layoutSheet({ sheet: LETTER, item: { width: mmToPt(100), height: mmToPt(60) }, margin: mmToPt(5), gap: 0, bleed: 0, marks: false });
    expect(tall.perSheet).toBeGreaterThanOrEqual(8);
  });

  it('una pieza más grande que la hoja no cabe', () => {
    const layout = layoutSheet({ sheet: LETTER, item: { width: 2000, height: 2000 }, margin: 10, gap: 0, bleed: 0, marks: true });
    expect(layout.perSheet).toBe(0);
  });

  it('el reverso queda detrás de su frente al voltear por el lado largo', () => {
    const layout = layoutSheet({ sheet: LETTER, item: CARD, margin: mmToPt(5), gap: mmToPt(2), bleed: 0, marks: false });
    const backs = backCells(layout, 'long');
    // La primera carta (arriba a la izquierda) tiene su reverso arriba a la derecha.
    expect(backs[0]!.y).toBeCloseTo(layout.cells[0]!.y, 5);
    expect(backs[0]!.x).toBeCloseTo(layout.cells[2]!.x, 5);
    const short = backCells(layout, 'short');
    expect(short[0]!.x).toBeCloseTo(layout.cells[0]!.x, 5);
    expect(short[0]!.y).toBeCloseTo(layout.cells[6]!.y, 5);
  });

  it('arma la lista de piezas con reversos', () => {
    expect(buildSlots([0, 1, 2], 2, 'common', 2)).toEqual([
      { front: 0, back: 2 },
      { front: 0, back: 2 },
      { front: 1, back: 2 },
      { front: 1, back: 2 },
    ]);
    expect(buildSlots([0, 1, 2, 3], 1, 'pairs', null)).toEqual([
      { front: 0, back: 1 },
      { front: 2, back: 3 },
    ]);
    expect(buildSlots([4], 3, 'none', null)).toHaveLength(3);
    expect(chunkSlots(buildSlots([0], 20, 'none', null), 9).map((sheet) => sheet.length)).toEqual([9, 9, 2]);
  });

  it('ofrece las hojas de la impresora en puntos', () => {
    const letter = paperOptions().find((option) => option.id === 'doc-letter');
    expect(letter?.size.width).toBeCloseTo(612, 3);
    expect(letter?.size.height).toBeCloseTo(792, 3);
  });
});

describe('margen de abajo (versión 1.2.2)', () => {
  it('deja más espacio abajo y sube la cuadrícula', () => {
    const sheet = { width: mmToPt(215.9), height: mmToPt(279.4) };
    const item = { width: mmToPt(63), height: mmToPt(88) };
    const even = layoutSheet({ sheet, item, margin: mmToPt(5), gap: 0, bleed: 0, marks: false });
    const lower = layoutSheet({ sheet, item, margin: mmToPt(5), marginBottom: mmToPt(10), gap: 0, bleed: 0, marks: false });
    expect(lower.perSheet).toBe(9);
    const bottom = Math.max(...lower.cells.map((cell) => cell.y + item.height));
    expect(sheet.height - bottom).toBeGreaterThanOrEqual(mmToPt(10) - 0.01);
    expect(lower.cells[0]!.y).toBeLessThan(even.cells[0]!.y);
  });
});

describe('medidas reales en carta con las opciones de Noxara (versión 1.2.2)', () => {
  const sheet = { width: mmToPt(215.9), height: mmToPt(279.4) };
  const per = (w: number, h: number) => layoutSheet({ sheet, item: { width: mmToPt(w), height: mmToPt(h) }, margin: mmToPt(5), marginBottom: mmToPt(16), gap: 0, bleed: 0, marks: true }).perSheet;
  it('cabe lo máximo dejando espacio abajo', () => {
    expect(per(63, 88)).toBe(8); // cartas coleccionables (hoja acostada)
    expect(per(70, 70)).toBe(6); // pines de 58 mm (papel de 70 mm)
    expect(per(50, 50)).toBe(20); // stickers de 5 cm
    expect(per(35, 55)).toBe(21); // llaveros
    expect(per(50, 30)).toBe(32); // etiquetas de precio
  });
});
