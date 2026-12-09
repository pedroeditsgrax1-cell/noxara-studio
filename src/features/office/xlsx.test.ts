import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { calculate } from '../../core/office/sheet/calc';
import { emptyWorkbook, parseInput } from '../../core/office/sheet/model';
import { readXlsx, writeXlsx } from './xlsx';

describe('archivos .xlsx', () => {
  it('guarda y vuelve a abrir: valores, fórmulas, estilos, anchos y combinadas', async () => {
    const book = emptyWorkbook();
    const sheet = book.sheets[0]!;
    sheet.name = 'Pedidos';
    sheet.cells.A1 = { value: 'Producto', style: { bold: true, fill: '#0D203D', color: '#FFFFFF' } };
    sheet.cells.B1 = { value: 'Precio', style: { bold: true, align: 'center' } };
    sheet.cells.A2 = { value: 'Pin 44 mm' };
    sheet.cells.B2 = { value: 25, style: { format: 'currency' } };
    sheet.cells.A3 = { value: 'Photocard' };
    sheet.cells.B3 = { value: 15, style: { format: 'currency' } };
    sheet.cells.B4 = { ...parseInput('=SUMA(B2:B3)'), style: { format: 'currency', bold: true } };
    sheet.colWidths[0] = 180;
    sheet.merges.push({ top: 5, left: 0, bottom: 5, right: 1 });
    sheet.cells.A6 = { value: 'Total del día' };
    sheet.frozen = { rows: 1, cols: 0 };

    const bytes = await writeXlsx(book, calculate(book));
    // Lo que vería Excel: fórmula en inglés con su resultado.
    const check = new ExcelJS.Workbook();
    await check.xlsx.load(bytes.buffer as ArrayBuffer);
    const ws = check.getWorksheet('Pedidos')!;
    expect(ws.getCell('B4').value).toEqual({ formula: 'SUM(B2:B3)', result: 40 });
    expect(ws.getCell('B2').numFmt).toBe('"$"#,##0.00');

    const back = await readXlsx(bytes.buffer as ArrayBuffer);
    const read = back.sheets[0]!;
    expect(read.name).toBe('Pedidos');
    expect(read.cells.A1).toMatchObject({ value: 'Producto', style: { bold: true, fill: '#0D203D', color: '#FFFFFF' } });
    expect(read.cells.B2).toMatchObject({ value: 25, style: { format: 'currency' } });
    expect(read.cells.B4).toMatchObject({ formula: 'SUM(B2:B3)', value: 40 });
    expect(read.colWidths[0]).toBeGreaterThanOrEqual(178);
    expect(read.colWidths[0]).toBeLessThanOrEqual(182);
    expect(read.merges).toEqual([{ top: 5, left: 0, bottom: 5, right: 1 }]);
    expect(read.frozen).toEqual({ rows: 1, cols: 0 });
    expect(calculate(back).get(read.id)!.get('B4')).toBe(40);
  });

  it('lee fechas y varias hojas', async () => {
    const source = new ExcelJS.Workbook();
    source.addWorksheet('Uno').getCell('A1').value = new Date(Date.UTC(2026, 11, 8));
    source.addWorksheet('Dos').getCell('B2').value = { formula: 'Uno!A1+1', result: 0 } as ExcelJS.CellFormulaValue;
    const bytes = await source.xlsx.writeBuffer();
    const book = await readXlsx(bytes as ArrayBuffer);
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Uno', 'Dos']);
    expect(book.sheets[0]!.cells.A1).toMatchObject({ value: 46364, style: { format: 'date' } });
    expect(calculate(book).get(book.sheets[1]!.id)!.get('B2')).toBe(46365);
  });
});
