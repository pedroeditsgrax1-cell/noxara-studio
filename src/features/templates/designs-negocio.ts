// Plantillas para negocios que imprimen y venden (versión 1.2.2). Listas para usar: solo un marco
// del tamaño real de la pieza, sin textos ni adornos. Se mete la foto (arrastrándola o desde la
// Biblioteca), se acomoda con doble clic y se imprime con «Imprimir varias por hoja».
// Medidas reales (300 ppp). El marco se llama {{imagen}}: también sirve para «Crear en lote».
import { DPI_PRINT, toPixels } from '../../core/document/units';
import type { FrameShape } from '../../core/document/model';
import { design, frame, page, solid } from './builders';

const mm = (value: number) => toPixels(value, 'mm', DPI_PRINT);
/** Gris claro de «aquí va tu foto»: si se imprime sin foto, apenas se nota. */
const EMPTY = '#E5E7EB';

function photoPage(name: string, widthMm: number, heightMm: number, shape: FrameShape) {
  return page(name, solid('#FFFFFF'), [frame([0, 0, mm(widthMm), mm(heightMm)], shape, EMPTY, { name: '{{imagen}}' })]);
}

function printDesign(name: string, widthMm: number, heightMm: number, shape: FrameShape, sides: readonly string[] = ['Página 1']) {
  return design({
    name,
    kind: 'custom',
    width: mm(widthMm),
    height: mm(heightMm),
    unit: 'mm',
    dpi: DPI_PRINT,
    pages: sides.map((side) => photoPage(side, widthMm, heightMm, shape)),
  });
}

/** Carta coleccionable 63 × 88 mm (tamaño estándar de cartas de juego), frente y reverso. */
export const tradingCard = () => printDesign('Carta coleccionable 63 × 88 mm', 63, 88, 'square', ['Frente', 'Reverso']);

/** Sticker redondo de 5 cm. */
export const roundSticker = () => printDesign('Sticker redondo 5 cm', 50, 50, 'circle');

/** Sticker cuadrado de 5 cm. */
export const squareSticker = () => printDesign('Sticker cuadrado 5 cm', 50, 50, 'square');

/**
 * Pin de 58 mm: el papel mide 70 mm porque la orilla se dobla hacia atrás en la máquina. Lo
 * importante del diseño va en los 58 mm del centro.
 */
export const buttonPin = () => printDesign('Pin 58 mm (papel de 70 mm)', 70, 70, 'circle');

/** Llavero rectangular 35 × 55 mm, frente y reverso. */
export const keychain = () => printDesign('Llavero 35 × 55 mm', 35, 55, 'square', ['Frente', 'Reverso']);

/** Etiqueta de precio 50 × 30 mm. */
export const priceTag = () => printDesign('Etiqueta 50 × 30 mm', 50, 30, 'square');

/** Volante media carta (5.5 × 8.5 in). */
export const smallFlyer = () => printDesign('Volante media carta', 139.7, 215.9, 'square');

/** Sobre para cartas 70 × 95 mm. */
export const cardPack = () => printDesign('Sobre para cartas 70 × 95 mm', 70, 95, 'square');

// ---- Hojas carta completas (versión 1.2.2) ----
// Como se arman en otros editores: la hoja carta entera con todos los espacios para fotos ya
// acomodados. Se mete una foto en cada uno y se imprime directo (Ctrl+P), sin más pasos.

const LETTER = { width: 215.9, height: 279.4 };
/** Arriba casi pegado; abajo queda más espacio porque muchas impresoras cortan esa orilla. */
const SHEET_TOP = 5;
const SHEET_BOTTOM_MIN = 9;
/** Línea de corte fina alrededor de cada pieza (para recortar con tijera, guillotina o cortador). */
const CUT_LINE = '#9CA3AF';

export interface SheetSpec {
  name: string;
  item: { width: number; height: number };
  shape: FrameShape;
  cols: number;
  rows: number;
  /** Espacio entre piezas (mm). 0 = pegadas, un solo corte entre ellas. */
  gap: number;
  cutLine?: boolean;
}

/** Posición (mm) de cada pieza en la hoja carta: centradas a lo ancho y arriba. */
export function sheetCells(spec: SheetSpec): { x: number; y: number }[] {
  const gridWidth = spec.cols * spec.item.width + (spec.cols - 1) * spec.gap;
  const gridHeight = spec.rows * spec.item.height + (spec.rows - 1) * spec.gap;
  if (gridWidth > LETTER.width || SHEET_TOP + gridHeight > LETTER.height - SHEET_BOTTOM_MIN) throw new Error(`No cabe: ${spec.name}`);
  const left = (LETTER.width - gridWidth) / 2;
  const cells: { x: number; y: number }[] = [];
  for (let row = 0; row < spec.rows; row++) {
    for (let col = 0; col < spec.cols; col++) {
      cells.push({ x: left + col * (spec.item.width + spec.gap), y: SHEET_TOP + row * (spec.item.height + spec.gap) });
    }
  }
  return cells;
}

function letterSheet(spec: SheetSpec) {
  const objects = sheetCells(spec).map((cell, index) =>
    frame([mm(cell.x), mm(cell.y), mm(spec.item.width), mm(spec.item.height)], spec.shape, EMPTY, {
      name: `Foto ${index + 1}`,
      ...(spec.cutLine ? { stroke: CUT_LINE, strokeWidth: mm(0.2) } : {}),
    }),
  );
  return design({
    name: spec.name,
    kind: 'custom',
    width: toPixels(8.5, 'in', DPI_PRINT),
    height: toPixels(11, 'in', DPI_PRINT),
    unit: 'in',
    dpi: DPI_PRINT,
    pages: [page('Hoja 1', solid('#FFFFFF'), objects)],
  });
}

export const LETTER_SHEETS: Record<string, SheetSpec> = {
  pins54: { name: 'Hoja carta · 12 pines (círculo de 54 mm)', item: { width: 54, height: 54 }, shape: 'circle', cols: 3, rows: 4, gap: 6, cutLine: true },
  pins70: { name: 'Hoja carta · 6 pines de 58 mm (círculo de 70 mm)', item: { width: 70, height: 70 }, shape: 'circle', cols: 2, rows: 3, gap: 6, cutLine: true },
  photocards: { name: 'Hoja carta · 9 photocards (55 × 85 mm)', item: { width: 55, height: 85 }, shape: 'square', cols: 3, rows: 3, gap: 0, cutLine: true },
  envelopes: { name: 'Hoja carta · 9 sobresitos (52 × 75 mm)', item: { width: 52, height: 75 }, shape: 'square', cols: 3, rows: 3, gap: 0, cutLine: true },
  cards: { name: 'Hoja carta · 9 cartas coleccionables (63 × 88 mm)', item: { width: 63, height: 88 }, shape: 'square', cols: 3, rows: 3, gap: 0, cutLine: true },
  stickers: { name: 'Hoja carta · 20 stickers redondos de 5 cm', item: { width: 50, height: 50 }, shape: 'circle', cols: 4, rows: 5, gap: 2, cutLine: true },
};

export const sheetPins54 = () => letterSheet(LETTER_SHEETS.pins54!);
export const sheetPins70 = () => letterSheet(LETTER_SHEETS.pins70!);
export const sheetPhotocards = () => letterSheet(LETTER_SHEETS.photocards!);
export const sheetEnvelopes = () => letterSheet(LETTER_SHEETS.envelopes!);
export const sheetCards = () => letterSheet(LETTER_SHEETS.cards!);
export const sheetStickers = () => letterSheet(LETTER_SHEETS.stickers!);
