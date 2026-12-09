// Estado de la hoja de cálculo abierta (versión 1.2.3): el libro, la hoja activa, la selección,
// la celda que se está escribiendo y el historial para deshacer.
import { create } from 'zustand';
import { calculate, shownValue, type Results } from '../../../core/office/sheet/calc';
import { displayValue } from '../../../core/office/sheet/format';
import { address, emptySheet, parseAddress, parseInput, type Cell, type CellStyle, type Sheet, type Workbook } from '../../../core/office/sheet/model';
import {
  clearRange,
  copyRange,
  normalize,
  nextSheetName,
  parseTsv,
  pasteClip,
  rangeToTsv,
  setCell,
  shiftSheet,
  styleRange,
  toggleMerge,
  type Clip,
  type Range,
} from '../../../core/office/sheet/ops';

export interface Point {
  row: number;
  col: number;
}

interface SheetState {
  fileId: string | null;
  name: string;
  workbook: Workbook | null;
  results: Results;
  active: number;
  anchor: Point;
  focus: Point;
  /** Celda que se está escribiendo y su texto; `null` si no se escribe. */
  editing: { row: number; col: number; text: string; fromFormulaBar: boolean } | null;
  past: Workbook[];
  future: Workbook[];
  /** Cambió desde el último guardado. */
  dirty: boolean;
  clip: Clip | null;
}

const HISTORY = 100;

export const useSheet = create<SheetState>(() => ({
  fileId: null,
  name: '',
  workbook: null,
  results: new Map(),
  active: 0,
  anchor: { row: 0, col: 0 },
  focus: { row: 0, col: 0 },
  editing: null,
  past: [],
  future: [],
  dirty: false,
  clip: null,
}));

export function openWorkbook(fileId: string, name: string, workbook: Workbook): void {
  useSheet.setState({
    fileId,
    name,
    workbook,
    results: calculate(workbook),
    active: 0,
    anchor: { row: 0, col: 0 },
    focus: { row: 0, col: 0 },
    editing: null,
    past: [],
    future: [],
    dirty: false,
    clip: null,
  });
}

export function closeWorkbook(): void {
  useSheet.setState({ fileId: null, workbook: null, results: new Map(), editing: null, past: [], future: [] });
}

export function activeSheet(state: SheetState = useSheet.getState()): Sheet | null {
  return state.workbook?.sheets[state.active] ?? null;
}

export function selection(state: SheetState = useSheet.getState()): Range {
  return normalize(state.anchor, state.focus);
}

/** Cambia el libro y guarda el paso para deshacer. */
function commit(workbook: Workbook, extra: Partial<SheetState> = {}): void {
  const state = useSheet.getState();
  if (!state.workbook) return;
  useSheet.setState({
    workbook,
    results: calculate(workbook),
    past: [...state.past.slice(-HISTORY + 1), state.workbook],
    future: [],
    dirty: true,
    ...extra,
  });
}

function changeActive(change: (sheet: Sheet) => Sheet): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!state.workbook || !sheet) return;
  const next = change(sheet);
  if (next === sheet) return;
  commit({ sheets: state.workbook.sheets.map((item, index) => (index === state.active ? next : item)) });
}

export function undo(): void {
  const state = useSheet.getState();
  const previous = state.past[state.past.length - 1];
  if (!previous || !state.workbook) return;
  useSheet.setState({
    workbook: previous,
    results: calculate(previous),
    past: state.past.slice(0, -1),
    future: [state.workbook, ...state.future],
    active: Math.min(state.active, previous.sheets.length - 1),
    dirty: true,
    editing: null,
  });
}

export function redo(): void {
  const state = useSheet.getState();
  const next = state.future[0];
  if (!next || !state.workbook) return;
  useSheet.setState({
    workbook: next,
    results: calculate(next),
    past: [...state.past, state.workbook],
    future: state.future.slice(1),
    active: Math.min(state.active, next.sheets.length - 1),
    dirty: true,
    editing: null,
  });
}

export function markSaved(): void {
  useSheet.setState({ dirty: false });
}

export function rename(name: string): void {
  useSheet.setState({ name, dirty: true });
}

// ---- Selección ----

export function select(point: Point, extend = false): void {
  const clamped = { row: Math.max(0, point.row), col: Math.max(0, point.col) };
  useSheet.setState((state) => ({ focus: clamped, anchor: extend ? state.anchor : clamped, editing: null }));
}

export function selectRange(anchor: Point, focus: Point): void {
  useSheet.setState({ anchor, focus, editing: null });
}

export function moveBy(rows: number, cols: number, extend = false): void {
  const { focus } = useSheet.getState();
  select({ row: focus.row + rows, col: focus.col + cols }, extend);
}

// ---- Escribir ----

/** Texto que se ve al editar una celda: su fórmula con «=» o su valor tal cual. */
export function editText(cell: Cell | undefined): string {
  if (!cell) return '';
  if (cell.formula !== undefined) return `=${cell.formula}`;
  if (cell.value === null) return '';
  if (typeof cell.value === 'boolean') return cell.value ? 'VERDADERO' : 'FALSO';
  if (typeof cell.value === 'number' && cell.style?.format === 'percent') return `${Math.round(cell.value * 10000) / 100}%`;
  return String(cell.value);
}

export function startEditing(text?: string, fromFormulaBar = false): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!sheet) return;
  const { row, col } = state.focus;
  useSheet.setState({ editing: { row, col, text: text ?? editText(sheet.cells[address(row, col)]), fromFormulaBar } });
}

export function setEditingText(text: string): void {
  useSheet.setState((state) => (state.editing ? { editing: { ...state.editing, text } } : {}));
}

export function cancelEditing(): void {
  useSheet.setState({ editing: null });
}

/** Guarda lo escrito en la celda y, si se pide, se mueve (Enter baja, Tab va a la derecha). */
export function commitEditing(move: { rows: number; cols: number } = { rows: 1, cols: 0 }): void {
  const state = useSheet.getState();
  const editing = state.editing;
  if (!editing) return;
  const key = address(editing.row, editing.col);
  const sheet = activeSheet(state);
  if (!sheet) return;
  const current = sheet.cells[key];
  const input = parseInput(editing.text);
  const next: Cell = { value: input.value, ...(input.formula !== undefined ? { formula: input.formula } : {}), ...(current?.style ? { style: current.style } : {}) };
  // Al escribir «15%» en una celda sin formato, queda como porcentaje.
  if (/%\s*$/.test(editing.text) && typeof input.value === 'number' && !current?.style?.format) next.style = { ...next.style, format: 'percent' };
  useSheet.setState({ editing: null });
  if (editText(current) !== editing.text) changeActive((target) => setCell(target, key, next));
  if (move.rows !== 0 || move.cols !== 0) select({ row: editing.row + move.rows, col: editing.col + move.cols });
}

export function clearSelection(): void {
  changeActive((sheet) => clearRange(sheet, selection()));
}

export function applyStyle(change: Partial<CellStyle>): void {
  changeActive((sheet) => styleRange(sheet, selection(), change));
}

/** Negrita, cursiva o subrayado: si toda la selección ya lo tiene, se quita. */
export function toggleStyle(name: 'bold' | 'italic' | 'underline'): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!sheet) return;
  const cell = sheet.cells[address(state.focus.row, state.focus.col)];
  applyStyle({ [name]: !cell?.style?.[name] });
}

export function mergeSelection(): void {
  changeActive((sheet) => toggleMerge(sheet, selection()));
}

/** Σ: suma los números de arriba (o de la izquierda) de la celda elegida. */
export function autoSum(): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!sheet) return;
  const { row, col } = state.focus;
  const isNumber = (r: number, c: number) => typeof shownValue(sheet, address(r, c), state.results) === 'number';
  let top = row - 1;
  while (top >= 0 && isNumber(top, col)) top -= 1;
  let formula: string;
  if (top < row - 1) formula = `SUMA(${address(top + 1, col)}:${address(row - 1, col)})`;
  else {
    let left = col - 1;
    while (left >= 0 && isNumber(row, left)) left -= 1;
    formula = left < col - 1 ? `SUMA(${address(row, left + 1)}:${address(row, col - 1)})` : 'SUMA()';
  }
  changeActive((target) => setCell(target, address(row, col), { value: null, formula, ...(target.cells[address(row, col)]?.style ? { style: target.cells[address(row, col)]!.style! } : {}) }));
}

// ---- Filas y columnas ----

export function insertAt(axis: 'row' | 'col', after = false): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!state.workbook || !sheet) return;
  const range = selection(state);
  const count = axis === 'row' ? range.bottom - range.top + 1 : range.right - range.left + 1;
  const at = axis === 'row' ? (after ? range.bottom + 1 : range.top) : after ? range.right + 1 : range.left;
  commit(shiftSheet(state.workbook, sheet.id, { axis, at, count }));
}

export function deleteSelected(axis: 'row' | 'col'): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!state.workbook || !sheet) return;
  const range = selection(state);
  const at = axis === 'row' ? range.top : range.left;
  const count = axis === 'row' ? range.bottom - range.top + 1 : range.right - range.left + 1;
  commit(shiftSheet(state.workbook, sheet.id, { axis, at, count: -count }));
  select({ row: range.top, col: range.left });
}

export function resizeColumn(col: number, width: number): void {
  changeActive((sheet) => ({ ...sheet, colWidths: { ...sheet.colWidths, [col]: Math.max(24, Math.round(width)) } }));
}

export function resizeRow(row: number, height: number): void {
  changeActive((sheet) => ({ ...sheet, rowHeights: { ...sheet.rowHeights, [row]: Math.max(18, Math.round(height)) } }));
}

export function toggleFreezeTop(): void {
  changeActive((sheet) => {
    const { focus } = useSheet.getState();
    if (sheet.frozen) {
      const next = { ...sheet };
      delete next.frozen;
      return next;
    }
    return { ...sheet, frozen: { rows: Math.max(1, focus.row), cols: focus.col } };
  });
}

// ---- Hojas ----

export function setActive(index: number): void {
  useSheet.setState({ active: index, anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 }, editing: null });
}

export function addSheet(): void {
  const state = useSheet.getState();
  if (!state.workbook) return;
  const sheet = emptySheet(nextSheetName(state.workbook));
  commit({ sheets: [...state.workbook.sheets, sheet] }, { active: state.workbook.sheets.length, anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
}

export function renameSheet(index: number, name: string): boolean {
  const state = useSheet.getState();
  const clean = name.trim().replace(/[\\/?*[\]:]/g, '').slice(0, 31);
  if (!state.workbook || clean === '') return false;
  if (state.workbook.sheets.some((sheet, i) => i !== index && sheet.name.toLowerCase() === clean.toLowerCase())) return false;
  commit({ sheets: state.workbook.sheets.map((sheet, i) => (i === index ? { ...sheet, name: clean } : sheet)) });
  return true;
}

export function deleteSheet(index: number): void {
  const state = useSheet.getState();
  if (!state.workbook || state.workbook.sheets.length <= 1) return;
  const sheets = state.workbook.sheets.filter((_, i) => i !== index);
  commit({ sheets }, { active: Math.min(state.active, sheets.length - 1), anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
}

// ---- Copiar y pegar ----

/** Texto visible de una celda (lo que se copia al portapapeles). */
export function shownText(key: string, state: SheetState = useSheet.getState()): string {
  const sheet = activeSheet(state);
  if (!sheet) return '';
  return displayValue(shownValue(sheet, key, state.results), sheet.cells[key]?.style);
}

export function copySelection(): string {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!sheet) return '';
  const range = selection(state);
  useSheet.setState({ clip: copyRange(sheet, range) });
  return rangeToTsv(range, (key) => shownText(key, state));
}

export function cutSelection(): string {
  const text = copySelection();
  clearSelection();
  return text;
}

/** Pega: si el texto es lo mismo que se copió aquí, con fórmulas y formato; si no, como valores. */
export function paste(text: string): void {
  const state = useSheet.getState();
  const sheet = activeSheet(state);
  if (!sheet) return;
  const at = selection(state);
  const origin = { row: at.top, col: at.left };
  const own = state.clip && rangeToTsv({ top: state.clip.origin.row, left: state.clip.origin.col, bottom: state.clip.origin.row + state.clip.rows - 1, right: state.clip.origin.col + state.clip.cols - 1 }, (key) => {
    const position = parseAddress(key)!;
    const cell = state.clip!.cells[position.row - state.clip!.origin.row]?.[position.col - state.clip!.origin.col];
    return cell ? displayValue(cell.formula !== undefined ? shownValue(sheet, key, state.results) : cell.value, cell.style) : '';
  });
  if (state.clip && own === text.replace(/\r\n?/g, '\n').replace(/\n$/, '')) {
    const clip = state.clip;
    changeActive((target) => pasteClip(target, clip, origin));
    selectRange(origin, { row: origin.row + clip.rows - 1, col: origin.col + clip.cols - 1 });
    return;
  }
  const rows = parseTsv(text);
  changeActive((target) => {
    let next = target;
    rows.forEach((line, r) =>
      line.forEach((raw, c) => {
        const key = address(origin.row + r, origin.col + c);
        const input = parseInput(raw);
        const style = next.cells[key]?.style;
        next = setCell(next, key, { value: input.value, ...(input.formula !== undefined ? { formula: input.formula } : {}), ...(style ? { style } : {}) });
      }),
    );
    return next;
  });
  const width = Math.max(...rows.map((line) => line.length));
  selectRange(origin, { row: origin.row + rows.length - 1, col: origin.col + width - 1 });
}
