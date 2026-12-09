// Cambios a una hoja (versión 1.2.3). Puro: cada función devuelve una hoja nueva.
import { address, parseAddress, type Cell, type CellStyle, type Sheet, type Workbook } from './model';

export interface Range {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export function normalize(a: { row: number; col: number }, b: { row: number; col: number }): Range {
  return { top: Math.min(a.row, b.row), left: Math.min(a.col, b.col), bottom: Math.max(a.row, b.row), right: Math.max(a.col, b.col) };
}

export function* cellsIn(range: Range): Generator<string> {
  for (let row = range.top; row <= range.bottom; row += 1) for (let col = range.left; col <= range.right; col += 1) yield address(row, col);
}

export function rangeLabel(range: Range): string {
  const start = address(range.top, range.left);
  return range.top === range.bottom && range.left === range.right ? start : `${start}:${address(range.bottom, range.right)}`;
}

function withCells(sheet: Sheet, cells: Record<string, Cell>): Sheet {
  return { ...sheet, cells };
}

/** Escribe una celda (o la borra si queda vacía y sin estilo). */
export function setCell(sheet: Sheet, key: string, cell: Cell | null): Sheet {
  const cells = { ...sheet.cells };
  if (!cell || (cell.value === null && cell.formula === undefined && !cell.style)) delete cells[key];
  else cells[key] = cell;
  return withCells(sheet, cells);
}

/** Cambia el estilo de todas las celdas de un rango (crea las vacías que lo necesiten). */
export function styleRange(sheet: Sheet, range: Range, change: Partial<CellStyle> | ((style: CellStyle) => CellStyle)): Sheet {
  const cells = { ...sheet.cells };
  for (const key of cellsIn(range)) {
    const cell = cells[key] ?? { value: null };
    const current = cell.style ?? {};
    const next = typeof change === 'function' ? change(current) : { ...current, ...change };
    for (const name of Object.keys(next) as (keyof CellStyle)[]) if (next[name] === undefined || next[name] === false) delete next[name];
    // Cambiar el formato sencillo deja de lado el formato exacto que venía del archivo.
    if (typeof change !== 'function' && 'format' in change) delete next.rawFormat;
    const updated: Cell = { ...cell };
    if (Object.keys(next).length > 0) updated.style = next;
    else delete updated.style;
    if (updated.value === null && updated.formula === undefined && !updated.style) delete cells[key];
    else cells[key] = updated;
  }
  return withCells(sheet, cells);
}

/** Borra el contenido de un rango (conserva el formato, como Supr en Excel). */
export function clearRange(sheet: Sheet, range: Range): Sheet {
  const cells = { ...sheet.cells };
  for (const key of cellsIn(range)) {
    const cell = cells[key];
    if (!cell) continue;
    if (cell.style) cells[key] = { value: null, style: cell.style };
    else delete cells[key];
  }
  return withCells(sheet, cells);
}

// ---- Insertar y borrar filas o columnas ----

export interface Shift {
  axis: 'row' | 'col';
  /** Índice desde el que se mueve todo. */
  at: number;
  /** Positivo: se insertan; negativo: se borran. */
  count: number;
}

/** Nueva posición de un índice tras el cambio, o `null` si quedó borrado. */
function moved(index: number, shift: Shift): number | null {
  if (index < shift.at) return index;
  if (shift.count < 0 && index < shift.at - shift.count) return null;
  return index + shift.count;
}

const REF_IN_FORMULA = /("(?:[^"]|"")*")|((?:(?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?)(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![\w(!])/g;

/**
 * Ajusta las referencias de una fórmula a las filas o columnas insertadas o borradas. Solo las
 * de la misma hoja (o las que nombran la hoja `sheetName`). Una referencia a una celda borrada
 * queda como #REF!.
 */
export function shiftFormula(formula: string, shift: Shift, sheetName: string, inSameSheet: boolean): string {
  return formula.replace(REF_IN_FORMULA, (whole, quoted: string | undefined, prefix: string, colDollar: string, col: string, rowDollar: string, row: string) => {
    if (quoted) return quoted;
    const named = prefix.replace(/!$/, '').replace(/^'|'$/g, '').replace(/''/g, "'");
    const applies = prefix === '' ? inSameSheet : named.toLowerCase() === sheetName.toLowerCase();
    if (!applies) return whole;
    const at = parseAddress(`${col}${row}`);
    if (!at) return whole;
    const next = shift.axis === 'row' ? moved(at.row, shift) : moved(at.col, shift);
    if (next === null) return `${prefix}#REF!`;
    const target = shift.axis === 'row' ? address(next, at.col) : address(at.row, next);
    const parts = /^([A-Z]+)(\d+)$/.exec(target)!;
    return `${prefix}${colDollar}${parts[1]}${rowDollar}${parts[2]}`;
  });
}

function shiftRecord(record: Record<number, number>, shift: Shift): Record<number, number> {
  const next: Record<number, number> = {};
  for (const [key, value] of Object.entries(record)) {
    const index = moved(Number(key), shift);
    if (index !== null) next[index] = value;
  }
  return next;
}

/** Inserta o borra filas o columnas en la hoja `sheetId`, ajustando las fórmulas de todo el libro. */
export function shiftSheet(workbook: Workbook, sheetId: string, shift: Shift): Workbook {
  const target = workbook.sheets.find((sheet) => sheet.id === sheetId);
  if (!target) return workbook;
  return {
    sheets: workbook.sheets.map((sheet) => {
      const same = sheet.id === sheetId;
      const cells: Record<string, Cell> = {};
      for (const [key, cell] of Object.entries(sheet.cells)) {
        let newKey = key;
        if (same) {
          const at = parseAddress(key);
          if (!at) continue;
          const index = shift.axis === 'row' ? moved(at.row, shift) : moved(at.col, shift);
          if (index === null) continue;
          newKey = shift.axis === 'row' ? address(index, at.col) : address(at.row, index);
        }
        cells[newKey] = cell.formula !== undefined ? { ...cell, formula: shiftFormula(cell.formula, shift, target.name, same) } : cell;
      }
      if (!same) return { ...sheet, cells };
      const merges = sheet.merges
        .map((merge) => {
          const a = shift.axis === 'row' ? moved(merge.top, shift) : moved(merge.left, shift);
          const b = shift.axis === 'row' ? moved(merge.bottom, shift) : moved(merge.right, shift);
          if (a === null || b === null) return null;
          return shift.axis === 'row' ? { ...merge, top: a, bottom: b } : { ...merge, left: a, right: b };
        })
        .filter((merge) => merge !== null);
      return {
        ...sheet,
        cells,
        merges,
        rowHeights: shift.axis === 'row' ? shiftRecord(sheet.rowHeights, shift) : sheet.rowHeights,
        colWidths: shift.axis === 'col' ? shiftRecord(sheet.colWidths, shift) : sheet.colWidths,
      };
    }),
  };
}

// ---- Copiar y pegar ----

/** Copia de un rango como texto con tabuladores (lo que entienden Excel y Google Sheets al pegar). */
export function rangeToTsv(range: Range, shown: (key: string) => string): string {
  const lines: string[] = [];
  for (let row = range.top; row <= range.bottom; row += 1) {
    const line: string[] = [];
    for (let col = range.left; col <= range.right; col += 1) {
      const text = shown(address(row, col));
      line.push(/[\t\n"]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
    }
    lines.push(line.join('\t'));
  }
  return lines.join('\n');
}

/** Lee texto pegado de Excel, Sheets o una tabla (tabuladores y comillas). */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"' && cell === '') quoted = true;
    else if (char === '\t') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

/**
 * Copia de celdas para pegar dentro de Noxara: conserva fórmulas (movidas como en Excel) y estilos.
 */
export interface Clip {
  rows: number;
  cols: number;
  cells: (Cell | null)[][];
  origin: { row: number; col: number };
}

export function copyRange(sheet: Sheet, range: Range): Clip {
  const cells: (Cell | null)[][] = [];
  for (let row = range.top; row <= range.bottom; row += 1) {
    const line: (Cell | null)[] = [];
    for (let col = range.left; col <= range.right; col += 1) line.push(sheet.cells[address(row, col)] ?? null);
    cells.push(line);
  }
  return { rows: range.bottom - range.top + 1, cols: range.right - range.left + 1, cells, origin: { row: range.top, col: range.left } };
}

/** Mueve las referencias relativas de una fórmula (las que no llevan $), como al copiar en Excel. */
export function moveFormula(formula: string, rows: number, cols: number): string {
  return formula.replace(REF_IN_FORMULA, (whole, quoted: string | undefined, prefix: string, colDollar: string, col: string, rowDollar: string, row: string) => {
    if (quoted) return quoted;
    const at = parseAddress(`${col}${row}`);
    if (!at) return whole;
    const r = rowDollar ? at.row : at.row + rows;
    const c = colDollar ? at.col : at.col + cols;
    if (r < 0 || c < 0) return `${prefix}#REF!`;
    const parts = /^([A-Z]+)(\d+)$/.exec(address(r, c))!;
    return `${prefix}${colDollar}${parts[1]}${rowDollar}${parts[2]}`;
  });
}

export function pasteClip(sheet: Sheet, clip: Clip, at: { row: number; col: number }): Sheet {
  const cells = { ...sheet.cells };
  for (let r = 0; r < clip.rows; r += 1) {
    for (let c = 0; c < clip.cols; c += 1) {
      const key = address(at.row + r, at.col + c);
      const cell = clip.cells[r]![c];
      if (!cell) {
        delete cells[key];
        continue;
      }
      cells[key] = cell.formula !== undefined ? { ...cell, formula: moveFormula(cell.formula, at.row - clip.origin.row, at.col - clip.origin.col) } : { ...cell };
    }
  }
  return withCells(sheet, cells);
}

/** Celda que se ve en una celda combinada (la de arriba a la izquierda) o `null` si no está combinada. */
export function mergeAt(sheet: Sheet, row: number, col: number) {
  return sheet.merges.find((merge) => row >= merge.top && row <= merge.bottom && col >= merge.left && col <= merge.right) ?? null;
}

/** Combina un rango (o lo separa si ya estaba combinado). */
export function toggleMerge(sheet: Sheet, range: Range): Sheet {
  const existing = sheet.merges.filter((merge) => !(merge.bottom < range.top || merge.top > range.bottom || merge.right < range.left || merge.left > range.right));
  if (existing.length > 0) return { ...sheet, merges: sheet.merges.filter((merge) => !existing.includes(merge)) };
  if (range.top === range.bottom && range.left === range.right) return sheet;
  return { ...sheet, merges: [...sheet.merges, { ...range }] };
}

/** Siguiente nombre libre para una hoja nueva («Hoja2», «Hoja3»…). */
export function nextSheetName(workbook: Workbook): string {
  const names = new Set(workbook.sheets.map((sheet) => sheet.name.toLowerCase()));
  let n = workbook.sheets.length + 1;
  while (names.has(`hoja${n}`)) n += 1;
  return `Hoja${n}`;
}
