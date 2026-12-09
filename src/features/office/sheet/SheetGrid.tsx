// Cuadrícula de la hoja de cálculo (versión 1.2.3). Solo se dibujan las celdas que se ven, así
// una hoja con miles de filas se mueve igual de ligera. Papel blanco como en Excel.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { shownValue } from '../../../core/office/sheet/calc';
import { defaultAlign, displayValue } from '../../../core/office/sheet/format';
import { address, colName, DEFAULT_COL_WIDTH, DEFAULT_ROW_HEIGHT, MAX_COLS, MAX_ROWS, usedSize, type Sheet } from '../../../core/office/sheet/model';
import { mergeAt, rangeLabel } from '../../../core/office/sheet/ops';
import { OFFICE_PAPER } from '../../../core/office/paper';
import {
  activeSheet,
  cancelEditing,
  clearSelection,
  commitEditing,
  copySelection,
  cutSelection,
  moveBy,
  paste,
  redo,
  resizeColumn,
  resizeRow,
  select,
  selectRange,
  selection,
  setEditingText,
  startEditing,
  toggleStyle,
  undo,
  useSheet,
  type Point,
} from './store';

const HEADER_WIDTH = 52;
const HEADER_HEIGHT = 28;
const EXTRA_ROWS = 60;
const EXTRA_COLS = 12;

/** Posiciones acumuladas (para saber dónde empieza cada fila o columna). */
function offsets(count: number, size: (index: number) => number): number[] {
  const result = new Array<number>(count + 1);
  result[0] = 0;
  for (let index = 0; index < count; index += 1) result[index + 1] = result[index]! + size(index);
  return result;
}

/** Índice de la fila o columna que contiene la posición `value` (búsqueda binaria). */
function indexAt(list: readonly number[], value: number): number {
  let low = 0;
  let high = list.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (list[middle]! <= value) low = middle;
    else high = middle - 1;
  }
  return Math.max(0, low);
}

interface Layout {
  rows: number;
  cols: number;
  top: number[];
  left: number[];
}

function useLayout(sheet: Sheet, focus: Point): Layout {
  const used = useMemo(() => usedSize(sheet), [sheet]);
  // Siempre sobra espacio a la derecha y abajo; crece al llegar al borde.
  const rows = Math.min(MAX_ROWS, Math.max(used.rows + EXTRA_ROWS, focus.row + EXTRA_ROWS, 100));
  const cols = Math.min(MAX_COLS, Math.max(used.cols + EXTRA_COLS, focus.col + EXTRA_COLS, 26));
  const top = useMemo(() => offsets(rows, (index) => sheet.rowHeights[index] ?? DEFAULT_ROW_HEIGHT), [rows, sheet.rowHeights]);
  const left = useMemo(() => offsets(cols, (index) => sheet.colWidths[index] ?? DEFAULT_COL_WIDTH), [cols, sheet.colWidths]);
  return { rows, cols, top, left };
}

function cellStyle(sheet: Sheet, key: string, align: 'left' | 'right' | 'center'): CSSProperties {
  const style = sheet.cells[key]?.style;
  return {
    textAlign: style?.align ?? align,
    fontWeight: style?.bold ? 700 : undefined,
    fontStyle: style?.italic ? 'italic' : undefined,
    textDecoration: style?.underline ? 'underline' : undefined,
    color: style?.color,
    background: style?.fill,
    fontSize: style?.size ? `${(style.size * 4) / 3}px` : undefined,
    whiteSpace: style?.wrap ? 'normal' : undefined,
  };
}

export function SheetGrid() {
  const workbook = useSheet((state) => state.workbook);
  const active = useSheet((state) => state.active);
  const results = useSheet((state) => state.results);
  const anchor = useSheet((state) => state.anchor);
  const focus = useSheet((state) => state.focus);
  const editing = useSheet((state) => state.editing);
  const clip = useSheet((state) => state.clip);
  const sheet = workbook?.sheets[active] ?? null;
  const scroller = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, width: 1200, height: 800 });

  const layout = useLayout(sheet ?? { id: '', name: '', cells: {}, colWidths: {}, rowHeights: {}, merges: [] }, focus);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const update = () => setView({ x: element.scrollLeft, y: element.scrollTop, width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, []);

  // La celda elegida siempre a la vista.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const x0 = layout.left[focus.col] ?? 0;
    const x1 = layout.left[focus.col + 1] ?? x0;
    const y0 = layout.top[focus.row] ?? 0;
    const y1 = layout.top[focus.row + 1] ?? y0;
    const width = element.clientWidth - HEADER_WIDTH;
    const height = element.clientHeight - HEADER_HEIGHT;
    if (x0 < element.scrollLeft) element.scrollLeft = x0;
    else if (x1 > element.scrollLeft + width) element.scrollLeft = x1 - width;
    if (y0 < element.scrollTop) element.scrollTop = y0;
    else if (y1 > element.scrollTop + height) element.scrollTop = y1 - height;
  }, [focus, layout]);

  // Una sola caja de texto recibe todo lo que se escribe (también acentos, dictado y el teclado
  // del celular). Sin escribir es invisible y está sobre la celda elegida; al escribir, se ve.
  const writing = Boolean(editing);
  const fromBar = editing?.fromFormulaBar ?? false;
  useEffect(() => {
    const box = editor.current;
    if (!box || fromBar) return;
    if (document.activeElement !== box && !document.activeElement?.closest('[data-barra-formula], .office-toolbar, .office-tabs, .office-bar, [role="dialog"]')) box.focus({ preventScroll: true });
    if (writing) box.setSelectionRange(box.value.length, box.value.length);
  }, [writing, fromBar, focus]);

  const drag = useRef<{ start: Point } | null>(null);

  const pointAt = useCallback(
    (event: { clientX: number; clientY: number }): Point | null => {
      const element = scroller.current;
      if (!element) return null;
      const box = element.getBoundingClientRect();
      const x = event.clientX - box.left - HEADER_WIDTH + element.scrollLeft;
      const y = event.clientY - box.top - HEADER_HEIGHT + element.scrollTop;
      if (x < 0 && y < 0) return null;
      return { row: y < 0 ? -1 : indexAt(layout.top, y), col: x < 0 ? -1 : indexAt(layout.left, x) };
    },
    [layout],
  );

  if (!sheet) return null;

  const rowFrom = indexAt(layout.top, view.y);
  const rowTo = Math.min(layout.rows - 1, indexAt(layout.top, view.y + view.height) + 1);
  const colFrom = indexAt(layout.left, view.x);
  const colTo = Math.min(layout.cols - 1, indexAt(layout.left, view.x + view.width) + 1);

  const range = selection({ ...useSheet.getState(), anchor, focus });
  const box = (top: number, left: number, bottom: number, right: number) => ({
    left: layout.left[left]!,
    top: layout.top[top]!,
    width: layout.left[right + 1]! - layout.left[left]!,
    height: layout.top[bottom + 1]! - layout.top[top]!,
  });

  const onMouseDown = (event: ReactMouseEvent) => {
    if (event.button !== 0) return;
    const point = pointAt(event);
    if (!point) return;
    // El foco se queda en la caja de texto de la hoja (no en la cuadrícula ni en la barra).
    if (event.target !== editor.current || !useSheet.getState().editing) {
      event.preventDefault();
      editor.current?.focus({ preventScroll: true });
    }
    const state = useSheet.getState();
    // Escribiendo una fórmula: un clic en otra celda pone su dirección.
    if (state.editing && state.editing.text.startsWith('=') && point.row >= 0 && point.col >= 0 && /[(=+\-*/^&;,<>:]$/.test(state.editing.text)) {
      event.preventDefault();
      setEditingText(state.editing.text + address(point.row, point.col));
      editor.current?.focus();
      return;
    }
    if (state.editing) commitEditing({ rows: 0, cols: 0 });
    if (point.row < 0) {
      // Clic en la letra de la columna: toda la columna.
      selectRange({ row: 0, col: point.col }, { row: layout.rows - 1, col: point.col });
      return;
    }
    if (point.col < 0) {
      selectRange({ row: point.row, col: 0 }, { row: point.row, col: layout.cols - 1 });
      return;
    }
    select(point, event.shiftKey);
    drag.current = { start: event.shiftKey ? useSheet.getState().anchor : point };
    const move = (moveEvent: MouseEvent) => {
      const at = pointAt(moveEvent);
      if (at && drag.current && at.row >= 0 && at.col >= 0) selectRange(drag.current.start, at);
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[key]) {
      event.preventDefault();
      const [rows, cols] = arrows[key];
      moveBy(rows * (mod ? 50 : 1), cols * (mod ? 10 : 1), event.shiftKey);
      return;
    }
    if (key === 'Enter') {
      event.preventDefault();
      moveBy(event.shiftKey ? -1 : 1, 0);
    } else if (key === 'Tab') {
      event.preventDefault();
      moveBy(0, event.shiftKey ? -1 : 1);
    } else if (key === 'F2') {
      event.preventDefault();
      startEditing();
    } else if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault();
      clearSelection();
    } else if (mod && key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (mod && key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
    } else if (mod && ['b', 'n'].includes(key.toLowerCase())) {
      event.preventDefault();
      toggleStyle('bold');
    } else if (mod && ['i', 'k'].includes(key.toLowerCase())) {
      event.preventDefault();
      toggleStyle('italic');
    } else if (mod && ['u', 's'].includes(key.toLowerCase()) && !event.shiftKey && key.toLowerCase() === 'u') {
      event.preventDefault();
      toggleStyle('underline');
    } else if (mod && key.toLowerCase() === 'a') {
      event.preventDefault();
      selectRange({ row: 0, col: 0 }, { row: layout.rows - 1, col: layout.cols - 1 });
    } else if (key === 'Home') {
      event.preventDefault();
      select({ row: mod ? 0 : focus.row, col: 0 }, event.shiftKey);
    }
    // Las letras no se manejan aquí: llegan como texto a la caja (así funcionan acentos y celulares).
  };

  const onEditorKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!useSheet.getState().editing) {
      onKeyDown(event);
      return;
    }
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && !event.altKey) {
      event.preventDefault();
      commitEditing({ rows: event.shiftKey ? -1 : 1, cols: 0 });
    } else if (event.key === 'Enter' && event.altKey) {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      setEditingText(`${target.value.slice(0, start)}\n${target.value.slice(target.selectionEnd)}`);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      commitEditing({ rows: 0, cols: event.shiftKey ? -1 : 1 });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.currentTarget.value.includes('\n')) {
      event.preventDefault();
      commitEditing({ rows: event.key === 'ArrowUp' ? -1 : 1, cols: 0 });
    }
  };

  // Líneas de la cuadrícula: solo las que se ven.
  const lines = [];
  const bodyWidth = layout.left[layout.cols]!;
  const bodyHeight = layout.top[layout.rows]!;
  for (let col = colFrom; col <= colTo + 1; col += 1) lines.push(<div key={`v${col}`} className="sheet-line" style={{ left: layout.left[col]! - 1, top: 0, width: 1, height: bodyHeight }} />);
  for (let row = rowFrom; row <= rowTo + 1; row += 1) lines.push(<div key={`h${row}`} className="sheet-line" style={{ top: layout.top[row]! - 1, left: 0, height: 1, width: bodyWidth }} />);

  const cells = [];
  const drawnMerges = new Set<string>();
  for (let row = rowFrom; row <= rowTo; row += 1) {
    for (let col = colFrom; col <= colTo; col += 1) {
      const merge = mergeAt(sheet, row, col);
      let area = box(row, col, row, col);
      let key = address(row, col);
      if (merge) {
        const id = `${merge.top}:${merge.left}`;
        if (drawnMerges.has(id)) continue;
        drawnMerges.add(id);
        key = address(merge.top, merge.left);
        area = box(merge.top, merge.left, merge.bottom, merge.right);
      }
      const value = shownValue(sheet, key, results);
      const hasStyle = Boolean(sheet.cells[key]?.style);
      if (value === null && !hasStyle && !merge) continue;
      cells.push(
        <div key={key} className="sheet-cell" style={{ ...area, ...cellStyle(sheet, key, defaultAlign(value)) }} data-celda={key}>
          {displayValue(value, sheet.cells[key]?.style)}
        </div>,
      );
    }
  }

  const colHeaders = [];
  for (let col = colFrom; col <= colTo; col += 1) {
    const selected = col >= range.left && col <= range.right;
    colHeaders.push(
      <div key={col} className={`sheet-head${selected ? ' is-selected' : ''}`} style={{ left: layout.left[col]! + HEADER_WIDTH, width: layout.left[col + 1]! - layout.left[col]!, height: HEADER_HEIGHT }}>
        {colName(col)}
        <span
          className="sheet-resize sheet-resize-col"
          onMouseDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            const startX = event.clientX;
            const startWidth = layout.left[col + 1]! - layout.left[col]!;
            const ghost = event.currentTarget.parentElement!;
            const move = (moveEvent: MouseEvent) => {
              ghost.style.width = `${Math.max(24, startWidth + moveEvent.clientX - startX)}px`;
            };
            const up = (upEvent: MouseEvent) => {
              window.removeEventListener('mousemove', move);
              window.removeEventListener('mouseup', up);
              resizeColumn(col, startWidth + upEvent.clientX - startX);
            };
            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', up);
          }}
          onDoubleClick={() => resizeColumn(col, DEFAULT_COL_WIDTH)}
        />
      </div>,
    );
  }
  const rowHeaders = [];
  for (let row = rowFrom; row <= rowTo; row += 1) {
    const selected = row >= range.top && row <= range.bottom;
    rowHeaders.push(
      <div key={row} className={`sheet-head${selected ? ' is-selected' : ''}`} style={{ top: layout.top[row]!, height: layout.top[row + 1]! - layout.top[row]!, width: HEADER_WIDTH }}>
        {row + 1}
        <span
          className="sheet-resize sheet-resize-row"
          onMouseDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            const startY = event.clientY;
            const startHeight = layout.top[row + 1]! - layout.top[row]!;
            const up = (upEvent: MouseEvent) => {
              window.removeEventListener('mouseup', up);
              resizeRow(row, startHeight + upEvent.clientY - startY);
            };
            window.addEventListener('mouseup', up);
          }}
        />
      </div>,
    );
  }

  const selectionBox = box(range.top, range.left, Math.min(range.bottom, layout.rows - 1), Math.min(range.right, layout.cols - 1));
  const focusMerge = mergeAt(sheet, focus.row, focus.col);
  const focusBox = focusMerge ? box(focusMerge.top, focusMerge.left, focusMerge.bottom, focusMerge.right) : box(focus.row, focus.col, focus.row, focus.col);
  const inputBox = editing ? box(editing.row, editing.col, editing.row, editing.col) : focusBox;
  const clipBox = clip && activeSheet() ? box(clip.origin.row, clip.origin.col, clip.origin.row + clip.rows - 1, clip.origin.col + clip.cols - 1) : null;

  const paperVars = {
    '--sheet-paper': OFFICE_PAPER.paper,
    '--sheet-ink': OFFICE_PAPER.ink,
    '--sheet-grid': OFFICE_PAPER.grid,
    '--sheet-select': OFFICE_PAPER.selection,
    '--sheet-select-fill': OFFICE_PAPER.selectionFill,
  } as CSSProperties;

  return (
    <div
      ref={scroller}
      className="sheet-scroll"
      style={paperVars}
      role="grid"
      aria-label={`Hoja ${sheet.name}`}
      onMouseDown={onMouseDown}
      onDoubleClick={(event) => {
        const point = pointAt(event);
        if (point && point.row >= 0 && point.col >= 0) startEditing();
      }}
      data-hoja=""
    >
      <div className="sheet-canvas" style={{ width: layout.left[layout.cols]! + HEADER_WIDTH, height: layout.top[layout.rows]! + HEADER_HEIGHT }}>
        {/* Letras de columna: se quedan arriba al bajar; la esquina, también a la izquierda. */}
        <div className="sheet-col-heads" style={{ height: HEADER_HEIGHT, width: layout.left[layout.cols]! + HEADER_WIDTH }}>
          <div className="sheet-corner" style={{ width: HEADER_WIDTH, height: HEADER_HEIGHT }} />
          {colHeaders}
        </div>
        {/* Números de fila: se quedan a la izquierda al moverse a la derecha. */}
        <div className="sheet-row-heads" style={{ width: HEADER_WIDTH, height: layout.top[layout.rows] }}>
          {rowHeaders}
        </div>
        <div className="sheet-body" style={{ left: HEADER_WIDTH, top: HEADER_HEIGHT, width: layout.left[layout.cols], height: layout.top[layout.rows] }}>
          {lines}
          {cells}
          <div className="sheet-selection" style={selectionBox} />
          {clipBox && <div className="sheet-clip" style={clipBox} />}
          <div className="sheet-focus" style={focusBox} />
          <textarea
            ref={editor}
            className={`sheet-editor${editing ? '' : ' is-idle'}`}
            style={{
              left: inputBox.left,
              top: inputBox.top,
              minWidth: inputBox.width,
              minHeight: inputBox.height,
              ...(editing ? cellStyle(sheet, address(editing.row, editing.col), 'left') : { width: inputBox.width, height: inputBox.height }),
            }}
            value={editing ? editing.text : ''}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            onChange={(event) => {
              const state = useSheet.getState();
              if (!state.editing) startEditing(event.target.value);
              else if (!state.editing.fromFormulaBar) setEditingText(event.target.value);
            }}
            onKeyDown={onEditorKey}
            onCopy={(event) => {
              if (useSheet.getState().editing) return;
              event.preventDefault();
              event.clipboardData.setData('text/plain', copySelection());
            }}
            onCut={(event) => {
              if (useSheet.getState().editing) return;
              event.preventDefault();
              event.clipboardData.setData('text/plain', cutSelection());
            }}
            onPaste={(event) => {
              if (useSheet.getState().editing) return;
              event.preventDefault();
              paste(event.clipboardData.getData('text/plain'));
            }}
            aria-label={editing ? `Escribir en ${address(editing.row, editing.col)}` : `Celda ${rangeLabel(range)}. Escribe para cambiarla.`}
            data-teclado-hoja=""
          />
        </div>
      </div>
    </div>
  );
}
