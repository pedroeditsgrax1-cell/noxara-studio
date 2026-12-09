import { describe, expect, it } from 'vitest';
import { calculate } from './calc';
import { emptySheet, parseInput, type Workbook } from './model';
import { clearRange, copyRange, moveFormula, parseTsv, pasteClip, rangeToTsv, shiftFormula, shiftSheet, styleRange, toggleMerge } from './ops';

function book(): Workbook {
  const main = emptySheet('Ventas');
  main.id = 'v';
  main.cells = { A1: { value: 1 }, A2: { value: 2 }, A3: { value: 3 }, A4: parseInput('=SUM(A1:A3)'), B1: parseInput('=A3*2') };
  const other = emptySheet('Resumen');
  other.id = 'r';
  other.cells = { A1: parseInput('=Ventas!A4'), A2: parseInput('=A1') };
  return { sheets: [main, other] };
}

describe('insertar y borrar', () => {
  it('insertar una fila mueve celdas y fórmulas, también de otras hojas', () => {
    const next = shiftSheet(book(), 'v', { axis: 'row', at: 1, count: 1 });
    const [main, other] = next.sheets;
    expect(main!.cells.A2).toBeUndefined();
    expect(main!.cells.A5!.formula).toBe('SUM(A1:A4)');
    expect(main!.cells.B1!.formula).toBe('A4*2');
    expect(other!.cells.A1!.formula).toBe('Ventas!A5');
    expect(other!.cells.A2!.formula).toBe('A1');
    expect(calculate(next).get('r')!.get('A1')).toBe(6);
  });

  it('borrar una columna deja #REF! en lo que apuntaba a ella', () => {
    expect(shiftFormula('B1+A1', { axis: 'col', at: 0, count: -1 }, 'Ventas', true)).toBe('A1+#REF!');
    expect(shiftFormula('"A1"&A1', { axis: 'col', at: 0, count: 1 }, 'Ventas', true)).toBe('"A1"&B1');
    expect(shiftFormula('$A$1', { axis: 'row', at: 0, count: 2 }, 'Ventas', true)).toBe('$A$3');
  });
});

describe('copiar y pegar', () => {
  it('las fórmulas pegadas se mueven como en Excel (menos las fijas con $)', () => {
    expect(moveFormula('A1+$B$1+$C1+D$1', 1, 1)).toBe('B2+$B$1+$C2+E$1');
    const sheet = book().sheets[0]!;
    const pasted = pasteClip(sheet, copyRange(sheet, { top: 3, left: 0, bottom: 3, right: 0 }), { row: 3, col: 2 });
    expect(pasted.cells.C4!.formula).toBe('SUM(C1:C3)');
  });

  it('texto con tabuladores, de ida y vuelta', () => {
    const tsv = rangeToTsv({ top: 0, left: 0, bottom: 1, right: 1 }, (key) => ({ A1: 'Pin', B1: 'a\tb', A2: '25', B2: '' })[key] ?? '');
    expect(tsv).toBe('Pin\t"a\tb"\n25\t');
    expect(parseTsv(tsv)).toEqual([['Pin', 'a\tb'], ['25', '']]);
    expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });
});

describe('formato', () => {
  it('estilo a un rango y borrar conserva el formato', () => {
    let sheet = styleRange(book().sheets[0]!, { top: 0, left: 0, bottom: 1, right: 1 }, { bold: true });
    expect(sheet.cells.B2).toEqual({ value: null, style: { bold: true } });
    sheet = styleRange(sheet, { top: 0, left: 0, bottom: 0, right: 0 }, { bold: false });
    expect(sheet.cells.A1).toEqual({ value: 1 });
    sheet = clearRange(sheet, { top: 1, left: 0, bottom: 1, right: 1 });
    expect(sheet.cells.A2).toEqual({ value: null, style: { bold: true } });
    expect(sheet.cells.B2).toEqual({ value: null, style: { bold: true } });
  });

  it('combinar y separar', () => {
    const sheet = toggleMerge(book().sheets[0]!, { top: 0, left: 0, bottom: 0, right: 2 });
    expect(sheet.merges).toHaveLength(1);
    expect(toggleMerge(sheet, { top: 0, left: 1, bottom: 0, right: 1 }).merges).toHaveLength(0);
  });
});
