import { describe, expect, it } from 'vitest';
import { LETTER_SHEETS, sheetCells } from './designs-negocio';

describe('hojas carta completas (versión 1.2.2)', () => {
  it.each(Object.entries(LETTER_SHEETS))('%s cabe en la hoja carta con margen para la impresora', (_key, spec) => {
    const cells = sheetCells(spec);
    expect(cells).toHaveLength(spec.cols * spec.rows);
    for (const cell of cells) {
      expect(cell.x).toBeGreaterThanOrEqual(4);
      expect(cell.x + spec.item.width).toBeLessThanOrEqual(215.9 - 4);
      expect(cell.y).toBeGreaterThanOrEqual(5);
      expect(cell.y + spec.item.height).toBeLessThanOrEqual(279.4 - 9);
    }
  });

  it('las piezas no se enciman', () => {
    for (const spec of Object.values(LETTER_SHEETS)) {
      const cells = sheetCells(spec);
      for (const [index, a] of cells.entries()) {
        for (const b of cells.slice(index + 1)) {
          const apart = a.x + spec.item.width <= b.x + 1e-9 || b.x + spec.item.width <= a.x + 1e-9 || a.y + spec.item.height <= b.y + 1e-9 || b.y + spec.item.height <= a.y + 1e-9;
          expect(apart).toBe(true);
        }
      }
    }
  });
});
