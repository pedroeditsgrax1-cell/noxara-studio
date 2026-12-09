// Archivos de Excel (.xlsx) para la hoja de cálculo (versión 1.2.3). Se usa ExcelJS (MIT), que
// se descarga solo al abrir o guardar una hoja. Se conservan valores, fórmulas, negritas,
// colores, rellenos, alineación, formatos de número, anchos, altos, celdas combinadas e
// inmovilizadas. Lo demás que traiga el archivo (gráficas, macros, validaciones) no se conserva.
import type ExcelJSType from 'exceljs';
import { argbToHex, hexToArgb, isBlack } from '../../core/office/colors';
import type { Results } from '../../core/office/sheet/calc';
import { EXCEL_FORMATS, simpleFormat } from '../../core/office/sheet/format';
import { dateToSerial, FormulaError, toEnglishFormula } from '../../core/office/sheet/formula';
import { address, emptySheet, parseAddress, type Cell, type CellStyle, type CellValue, type Sheet, type Workbook } from '../../core/office/sheet/model';

async function excel(): Promise<typeof ExcelJSType> {
  const module = await import('exceljs');
  return (module.default ?? module) as typeof ExcelJSType;
}

/** Excel mide el ancho en caracteres y el alto en puntos; la hoja, en píxeles. */
const widthToPx = (chars: number) => Math.round(chars * 7 + 5);
const pxToWidth = (px: number) => Math.max(1, Math.round(((px - 5) / 7) * 100) / 100);
const pointsToPx = (points: number) => Math.round((points * 4) / 3);
const pxToPoints = (px: number) => Math.round(((px * 3) / 4) * 100) / 100;

function readStyle(cell: ExcelJSType.Cell): CellStyle | undefined {
  const style: CellStyle = {};
  const font = cell.font;
  if (font?.bold) style.bold = true;
  if (font?.italic) style.italic = true;
  if (font?.underline) style.underline = true;
  const color = argbToHex(font?.color?.argb);
  if (color && !isBlack(color)) style.color = color;
  if (font?.size && font.size !== 11) style.size = font.size;
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const hex = argbToHex(fill.fgColor?.argb);
    if (hex) style.fill = hex;
  }
  const horizontal = cell.alignment?.horizontal;
  if (horizontal === 'left' || horizontal === 'center' || horizontal === 'right') style.align = horizontal;
  if (cell.alignment?.wrapText) style.wrap = true;
  if (cell.numFmt && cell.numFmt !== 'General') {
    style.rawFormat = cell.numFmt;
    style.format = simpleFormat(cell.numFmt);
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

function plain(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value;
  if (value instanceof Date) return dateToSerial(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate()) + (value.getUTCHours() * 3600 + value.getUTCMinutes() * 60 + value.getUTCSeconds()) / 86400;
  if (typeof value === 'object') {
    const object = value as { richText?: { text: string }[]; text?: unknown; error?: string; result?: unknown };
    if (object.richText) return object.richText.map((part) => part.text).join('');
    if (object.text !== undefined) return plain(object.text);
    if (object.error) return object.error;
    if ('result' in object) return plain(object.result);
  }
  return String(value);
}

function readCell(cell: ExcelJSType.Cell): Cell | null {
  const raw = cell.value;
  const style = readStyle(cell);
  const formula = typeof cell.formula === 'string' && cell.formula !== '' ? cell.formula : undefined;
  const value = plain(raw);
  if (value === null && !formula && !style) return null;
  const result: Cell = { value };
  if (formula) result.formula = formula;
  if (style) result.style = style;
  // Una fecha escrita sin formato visible en el archivo se muestra como fecha.
  if (raw instanceof Date && !style?.format) result.style = { ...style, format: 'date' };
  return result;
}

/** Lee un .xlsx (los bytes del archivo). */
export async function readXlsx(bytes: ArrayBuffer): Promise<Workbook> {
  const ExcelJS = await excel();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheets: Sheet[] = [];
  book.eachSheet((worksheet) => {
    const sheet = emptySheet(worksheet.name);
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (row.height && Math.abs(row.height - 15) > 0.5) sheet.rowHeights[rowNumber - 1] = pointsToPx(row.height);
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        // De las combinadas, solo la primera celda guarda algo.
        if (cell.isMerged && cell.master !== cell) return;
        const read = readCell(cell);
        if (read) sheet.cells[address(rowNumber - 1, colNumber - 1)] = read;
      });
    });
    worksheet.columns?.forEach((column, index) => {
      if (column.width && Math.abs(column.width - 8.43) > 0.2) sheet.colWidths[index] = widthToPx(column.width);
    });
    const merges = (worksheet.model as { merges?: string[] }).merges ?? [];
    for (const range of merges) {
      const [a, b] = range.split(':');
      const start = a ? parseAddress(a) : null;
      const end = b ? parseAddress(b) : null;
      if (start && end) sheet.merges.push({ top: start.row, left: start.col, bottom: end.row, right: end.col });
    }
    const view = worksheet.views?.[0] as { state?: string; xSplit?: number; ySplit?: number } | undefined;
    if (view?.state === 'frozen' && ((view.xSplit ?? 0) > 0 || (view.ySplit ?? 0) > 0)) sheet.frozen = { rows: view.ySplit ?? 0, cols: view.xSplit ?? 0 };
    sheets.push(sheet);
  });
  return { sheets: sheets.length > 0 ? sheets : [emptySheet('Hoja1')] };
}

function writeStyle(target: ExcelJSType.Cell, style: CellStyle | undefined): void {
  if (!style) return;
  const font: Partial<ExcelJSType.Font> = {};
  if (style.bold) font.bold = true;
  if (style.italic) font.italic = true;
  if (style.underline) font.underline = true;
  if (style.color) font.color = { argb: hexToArgb(style.color) };
  if (style.size) font.size = style.size;
  if (Object.keys(font).length > 0) target.font = font;
  if (style.fill) target.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexToArgb(style.fill) } };
  if (style.align || style.wrap) target.alignment = { ...(style.align ? { horizontal: style.align } : {}), ...(style.wrap ? { wrapText: true } : {}) };
  const format = style.rawFormat && simpleFormat(style.rawFormat) === (style.format ?? simpleFormat(style.rawFormat)) ? style.rawFormat : style.format ? EXCEL_FORMATS[style.format] : undefined;
  if (format && format !== 'General') target.numFmt = format;
}

/** Guarda el libro como .xlsx. `results` son los resultados de las fórmulas (Excel los muestra al abrir). */
export async function writeXlsx(workbook: Workbook, results: Results): Promise<Uint8Array<ArrayBuffer>> {
  const ExcelJS = await excel();
  const book = new ExcelJS.Workbook();
  book.creator = 'NOXARA STUDIO';
  for (const sheet of workbook.sheets) {
    const worksheet = book.addWorksheet(sheet.name.slice(0, 31) || 'Hoja', sheet.frozen ? { views: [{ state: 'frozen', xSplit: sheet.frozen.cols, ySplit: sheet.frozen.rows }] } : {});
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const at = parseAddress(key);
      if (!at) continue;
      const target = worksheet.getCell(at.row + 1, at.col + 1);
      if (cell.formula !== undefined) {
        const result = results.get(sheet.id)?.get(key);
        target.value = {
          formula: toEnglishFormula(cell.formula),
          ...(result !== null && result !== undefined && !(result instanceof FormulaError) ? { result } : {}),
        } as ExcelJSType.CellFormulaValue;
      } else if (cell.value !== null) {
        target.value = cell.value;
      }
      writeStyle(target, cell.style);
    }
    for (const [index, px] of Object.entries(sheet.colWidths)) worksheet.getColumn(Number(index) + 1).width = pxToWidth(px);
    for (const [index, px] of Object.entries(sheet.rowHeights)) worksheet.getRow(Number(index) + 1).height = pxToPoints(px);
    for (const merge of sheet.merges) worksheet.mergeCells(merge.top + 1, merge.left + 1, merge.bottom + 1, merge.right + 1);
  }
  const buffer = await book.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/** Libro como CSV (solo la hoja indicada), para quien lo pida. */
export function sheetToCsv(sheet: Sheet, shown: (key: string) => string): string {
  let rows = 0;
  let cols = 0;
  for (const key of Object.keys(sheet.cells)) {
    const at = parseAddress(key);
    if (!at) continue;
    rows = Math.max(rows, at.row + 1);
    cols = Math.max(cols, at.col + 1);
  }
  const lines: string[] = [];
  for (let row = 0; row < rows; row += 1) {
    const line: string[] = [];
    for (let col = 0; col < cols; col += 1) {
      const text = shown(address(row, col));
      line.push(/[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
    }
    lines.push(line.join(','));
  }
  return lines.join('\r\n');
}
