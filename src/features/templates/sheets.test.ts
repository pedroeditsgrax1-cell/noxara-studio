import { describe, expect, it } from 'vitest';
import { cellBox, LETTER_SHEETS, rulerPlace, SHEET_USABLE, sheetCells, sheetPins54 } from './designs-negocio';

describe('hojas carta completas (versión 1.2.2)', () => {
  it.each(Object.entries(LETTER_SHEETS))('%s cabe en la parte que sí imprime la impresora', (_key, spec) => {
    for (const cell of sheetCells(spec)) {
      const box = cellBox(spec, cell);
      expect(box.x).toBeGreaterThanOrEqual(SHEET_USABLE.left - 1e-9);
      expect(box.x + box.width).toBeLessThanOrEqual(SHEET_USABLE.right + 1e-9);
      expect(box.y).toBeGreaterThanOrEqual(SHEET_USABLE.top - 1e-9);
      // Abajo la impresora pierde unos 15 mm: nada pasa de ahí.
      expect(box.y + box.height).toBeLessThanOrEqual(279.4 - 16 + 1e-9);
    }
  });

  it('las piezas no se enciman', () => {
    for (const spec of Object.values(LETTER_SHEETS)) {
      const boxes = sheetCells(spec).map((cell) => cellBox(spec, cell));
      for (const [index, a] of boxes.entries()) {
        for (const b of boxes.slice(index + 1)) {
          const apart = a.x + a.width <= b.x + 1e-9 || b.x + b.width <= a.x + 1e-9 || a.y + a.height <= b.y + 1e-9 || b.y + b.height <= a.y + 1e-9;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it('aprovecha la hoja: cuántas caben de cada una', () => {
    const count = (key: string) => sheetCells(LETTER_SHEETS[key]!).length;
    expect(count('pins54')).toBe(12);
    expect(count('pins70')).toBe(6);
    expect(count('photocards')).toBe(9);
    expect(count('envelopes')).toBe(9);
    expect(count('cards')).toBe(8); // 6 derechas y 2 acostadas abajo
    expect(count('stickers')).toBe(20);
  });

  it('la regla de 5 cm cabe sin encimarse ni entrar a lo que corta la impresora', () => {
    for (const [key, spec] of Object.entries(LETTER_SHEETS)) {
      const place = rulerPlace(spec);
      if (key === 'stickers') {
        expect(place).toBeNull(); // la hoja va llena
        continue;
      }
      expect(place).not.toBeNull();
      const box = place!.vertical
        ? { x: place!.x - 1, y: place!.y, width: 9, height: 55 }
        : { x: place!.x - 15, y: place!.y - 4, width: 80, height: 9 };
      expect(box.y + box.height).toBeLessThanOrEqual(279.4 - 16 + 1e-9);
      expect(box.x).toBeGreaterThanOrEqual(0);
      for (const piece of sheetCells(spec).map((cell) => cellBox(spec, cell))) {
        const apart = box.x + box.width <= piece.x || piece.x + piece.width <= box.x || box.y + box.height <= piece.y || piece.y + piece.height <= box.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('la hoja de pines trae la regla de 5 cm', () => {
    const objects = sheetPins54().pages[0]!.objects;
    expect(objects.filter((object) => object.type === 'frame')).toHaveLength(12);
    expect(objects.some((object) => object.name === 'Regla de 5 cm')).toBe(true);
  });
});
