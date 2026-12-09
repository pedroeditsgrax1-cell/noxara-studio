// Imprimir varias piezas por hoja (versión 1.2.2): cartas, stickers, pines, etiquetas…
// Todo en puntos de PDF (1/72 de pulgada), con el origen arriba a la izquierda. Puro.
import { SIZE_PRESETS } from '../document/sizes';

export const PT_PER_MM = 72 / 25.4;
export const mmToPt = (mm: number): number => mm * PT_PER_MM;

/** Separación entre la marca de corte y el borde de la pieza (sin contar el sangrado). */
export const MARK_OFFSET_MM = 1.5;
export const MARK_LENGTH_MM = 4;

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface LayoutInput {
  sheet: Size;
  /** Tamaño final de cada pieza (sin sangrado). */
  item: Size;
  margin: number;
  /**
   * Versión 1.2.2: margen de abajo aparte (si falta, el mismo `margin`). Muchas impresoras no
   * imprimen bien hasta abajo de la hoja, así que conviene dejar más espacio ahí.
   */
  marginBottom?: number;
  /** Espacio entre piezas, de borde a borde. */
  gap: number;
  /** Versión 1.2.3: solo hoja parada (así el margen de abajo queda donde corta la impresora). */
  portraitOnly?: boolean;
  /** Sangrado: la imagen se extiende esto por fuera del corte. */
  bleed: number;
  marks: boolean;
}

export interface SheetLayout {
  /** La hoja, quizá girada (horizontal) si así caben más. */
  sheet: Size;
  landscape: boolean;
  cols: number;
  rows: number;
  perSheet: number;
  /** Esquina superior izquierda del corte de cada pieza, por filas. */
  cells: Point[];
  item: Size;
  bleed: number;
  marks: Line[];
}

/** Paso entre piezas: con sangrado, sus imágenes no pueden encimarse. */
function pitchGap(input: LayoutInput): number {
  return Math.max(input.gap, 2 * input.bleed);
}

/** Lo que ocupan las marcas fuera de la cuadrícula. */
function markSpace(input: LayoutInput): number {
  return input.marks ? input.bleed + mmToPt(MARK_OFFSET_MM + MARK_LENGTH_MM) : input.bleed;
}

function fit(available: number, size: number, gap: number): number {
  if (available < size) return 0;
  return Math.floor((available + gap + 1e-6) / (size + gap));
}

function layoutOn(sheet: Size, input: LayoutInput, landscape: boolean): SheetLayout {
  const gap = pitchGap(input);
  const edge = Math.max(input.margin, markSpace(input));
  const edgeBottom = Math.max(input.marginBottom ?? input.margin, markSpace(input));
  const cols = fit(sheet.width - 2 * edge, input.item.width, gap);
  const rows = fit(sheet.height - edge - edgeBottom, input.item.height, gap);
  const gridWidth = cols * input.item.width + Math.max(0, cols - 1) * gap;
  const gridHeight = rows * input.item.height + Math.max(0, rows - 1) * gap;
  const left = (sheet.width - gridWidth) / 2;
  // Centrado en el espacio útil: con más margen abajo, todo sube un poco.
  const top = edge + (sheet.height - edge - edgeBottom - gridHeight) / 2;
  const cells: Point[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({ x: left + col * (input.item.width + gap), y: top + row * (input.item.height + gap) });
    }
  }
  const layout: SheetLayout = { sheet, landscape, cols, rows, perSheet: cols * rows, cells, item: input.item, bleed: input.bleed, marks: [] };
  if (input.marks && cells.length > 0) layout.marks = cropMarks(layout, { left, top, width: gridWidth, height: gridHeight });
  return layout;
}

/** Medidas de cada corte de una lista, sin repetir los que coinciden (piezas pegadas). */
function uniqueSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter((value, index) => index === 0 || Math.abs(value - (sorted[index - 1] as number)) > 0.01);
}

/**
 * Marcas de corte por fuera de la cuadrícula: una por cada línea de corte, arriba y abajo
 * (verticales) y a la izquierda y derecha (horizontales). Así no tapan ninguna pieza.
 */
export function cropMarks(layout: SheetLayout, grid: { left: number; top: number; width: number; height: number }): Line[] {
  const offset = layout.bleed + mmToPt(MARK_OFFSET_MM);
  const length = mmToPt(MARK_LENGTH_MM);
  const xs = uniqueSorted(layout.cells.flatMap((cell) => [cell.x, cell.x + layout.item.width]));
  const ys = uniqueSorted(layout.cells.flatMap((cell) => [cell.y, cell.y + layout.item.height]));
  const top = grid.top;
  const bottom = grid.top + grid.height;
  const left = grid.left;
  const right = grid.left + grid.width;
  const lines: Line[] = [];
  for (const x of xs) {
    lines.push({ x1: x, y1: top - offset - length, x2: x, y2: top - offset });
    lines.push({ x1: x, y1: bottom + offset, x2: x, y2: bottom + offset + length });
  }
  for (const y of ys) {
    lines.push({ x1: left - offset - length, y1: y, x2: left - offset, y2: y });
    lines.push({ x1: right + offset, y1: y, x2: right + offset + length, y2: y });
  }
  return lines;
}

/** Acomoda las piezas en la hoja, vertical u horizontal: la que tenga más lugares. */
export function layoutSheet(input: LayoutInput): SheetLayout {
  const portrait: Size = { width: Math.min(input.sheet.width, input.sheet.height), height: Math.max(input.sheet.width, input.sheet.height) };
  const landscape: Size = { width: portrait.height, height: portrait.width };
  const a = layoutOn(portrait, input, false);
  if (input.portraitOnly) return a;
  const b = layoutOn(landscape, input, true);
  return b.perSheet > a.perSheet ? b : a;
}

export type FlipEdge = 'long' | 'short';

/**
 * Dónde va el reverso de cada pieza para que al voltear la hoja quede detrás de su frente.
 * Al voltear por el lado largo, se refleja contra el eje paralelo al lado largo de la hoja.
 */
export function backCells(layout: SheetLayout, flip: FlipEdge): Point[] {
  const { sheet, item } = layout;
  const portrait = sheet.height >= sheet.width;
  const mirrorX = (flip === 'long') === portrait;
  return layout.cells.map((cell) =>
    mirrorX ? { x: sheet.width - cell.x - item.width, y: cell.y } : { x: cell.x, y: sheet.height - cell.y - item.height },
  );
}

export type BackMode = 'none' | 'common' | 'pairs';

export interface Slot {
  /** Página del diseño (índice desde 0) que va de frente. */
  front: number;
  /** Página que va de reverso, o null. */
  back: number | null;
}

/**
 * Lista de piezas a imprimir. `common`: una misma página es el reverso de todas. `pairs`: las
 * páginas van de dos en dos (frente, reverso, frente, reverso…).
 */
export function buildSlots(pages: readonly number[], copies: number, mode: BackMode, backPage: number | null): Slot[] {
  const count = Math.max(1, Math.floor(copies));
  const slots: Slot[] = [];
  if (mode === 'pairs') {
    for (let index = 0; index < pages.length; index += 2) {
      const front = pages[index] as number;
      const back = pages[index + 1] ?? null;
      for (let copy = 0; copy < count; copy++) slots.push({ front, back });
    }
    return slots;
  }
  for (const page of pages) {
    if (mode === 'common' && page === backPage) continue;
    for (let copy = 0; copy < count; copy++) slots.push({ front: page, back: mode === 'common' ? backPage : null });
  }
  return slots;
}

/** Reparte las piezas en hojas. */
export function chunkSlots(slots: readonly Slot[], perSheet: number): Slot[][] {
  if (perSheet <= 0) return [];
  const sheets: Slot[][] = [];
  for (let index = 0; index < slots.length; index += perSheet) sheets.push(slots.slice(index, index + perSheet));
  return sheets;
}

export interface PaperOption {
  id: string;
  size: Size;
}

/** Hojas de la impresora (las del grupo «paper» de crear diseño), en puntos. */
export function paperOptions(): PaperOption[] {
  return SIZE_PRESETS.filter((preset) => preset.group === 'paper').map((preset) => {
    const { width, height, unit } = preset.value;
    const toPt = unit === 'in' ? 72 : unit === 'mm' ? PT_PER_MM : unit === 'cm' ? PT_PER_MM * 10 : 72 / preset.dpi;
    return { id: preset.id, size: { width: width * toPt, height: height * toPt } };
  });
}
