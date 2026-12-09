// Hoja de cálculo (versión 1.2.3, modo Oficina). Modelo puro de un libro: hojas con celdas por
// dirección («B3»). Se lee y se guarda como .xlsx (ver features/office/xlsx.ts).

export type CellValue = string | number | boolean | null;

export type HAlign = 'left' | 'center' | 'right';
export type NumberFormat = 'general' | 'number' | 'currency' | 'percent' | 'date' | 'text';

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Color de la letra, «#RRGGBB». */
  color?: string;
  /** Relleno de la celda, «#RRGGBB». */
  fill?: string;
  align?: HAlign;
  format?: NumberFormat;
  /** Formato de número tal como venía en el archivo (se respeta al guardar). */
  rawFormat?: string;
  /** Tamaño de letra en puntos. */
  size?: number;
  wrap?: boolean;
}

export interface Cell {
  /** Lo que se escribió: un número, un texto o `null`. Con fórmula, el último resultado. */
  value: CellValue;
  /** Fórmula sin el «=» inicial, o `undefined`. */
  formula?: string;
  style?: CellStyle;
}

export interface Merge {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export interface Sheet {
  id: string;
  name: string;
  cells: Record<string, Cell>;
  /** Ancho de columna en píxeles, por índice (0 = A). */
  colWidths: Record<number, number>;
  /** Alto de fila en píxeles, por índice (0 = fila 1). */
  rowHeights: Record<number, number>;
  merges: Merge[];
  /** Filas y columnas inmovilizadas arriba y a la izquierda. */
  frozen?: { rows: number; cols: number };
}

export interface Workbook {
  sheets: Sheet[];
}

export const DEFAULT_COL_WIDTH = 96;
export const DEFAULT_ROW_HEIGHT = 26;
export const MIN_ROWS = 100;
export const MIN_COLS = 26;
/** Límite de Excel. */
export const MAX_ROWS = 1_048_576;
export const MAX_COLS = 16_384;

// ---- Direcciones ----

/** 0 → «A», 25 → «Z», 26 → «AA». */
export function colName(index: number): string {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** «A» → 0, «AA» → 26. */
export function colIndex(name: string): number {
  let n = 0;
  for (const char of name.toUpperCase()) n = n * 26 + (char.charCodeAt(0) - 64);
  return n - 1;
}

export function address(row: number, col: number): string {
  return `${colName(col)}${row + 1}`;
}

/** «B3» → { row: 2, col: 1 }; `null` si no es una dirección. */
export function parseAddress(value: string): { row: number; col: number } | null {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(value.trim());
  if (!match) return null;
  const row = Number(match[2]) - 1;
  const col = colIndex(match[1]!);
  if (row < 0 || col < 0 || row >= MAX_ROWS || col >= MAX_COLS) return null;
  return { row, col };
}

/** Filas y columnas que tienen algo (para saber hasta dónde dibujar y guardar). */
export function usedSize(sheet: Sheet): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const key of Object.keys(sheet.cells)) {
    const at = parseAddress(key);
    if (!at) continue;
    rows = Math.max(rows, at.row + 1);
    cols = Math.max(cols, at.col + 1);
  }
  return { rows, cols };
}

let counter = 0;
export function sheetId(): string {
  counter += 1;
  return `h${Date.now().toString(36)}${counter.toString(36)}`;
}

export function emptySheet(name: string): Sheet {
  return { id: sheetId(), name, cells: {}, colWidths: {}, rowHeights: {}, merges: [] };
}

export function emptyWorkbook(): Workbook {
  return { sheets: [emptySheet('Hoja1')] };
}

/** Lo que el usuario escribió en una celda: «=» inicia una fórmula; los números se guardan como número. */
export function parseInput(text: string): { value: CellValue; formula?: string } {
  if (text.startsWith('=') && text.length > 1) return { value: null, formula: text.slice(1) };
  const trimmed = text.trim();
  if (trimmed === '') return { value: null };
  const upper = trimmed.toUpperCase();
  if (upper === 'VERDADERO' || upper === 'TRUE') return { value: true };
  if (upper === 'FALSO' || upper === 'FALSE') return { value: false };
  const number = parseLooseNumber(trimmed);
  return { value: number ?? text };
}

/** Números como se escriben a mano: «1,234.5», «$25», «15%» (→ 0.15). */
export function parseLooseNumber(text: string): number | null {
  const percent = /%\s*$/.test(text);
  const clean = text.replace(/[\s$%]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(clean)) return null;
  const value = Number(clean);
  if (!Number.isFinite(value)) return null;
  return percent ? value / 100 : value;
}
