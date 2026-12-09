// Plantillas para negocios que imprimen y venden (versión 1.2.2). Listas para usar: solo un marco
// del tamaño real de la pieza, sin textos ni adornos. Se mete la foto (arrastrándola o desde la
// Biblioteca), se acomoda con doble clic y se imprime con «Imprimir varias por hoja».
// Medidas reales (300 ppp). El marco se llama {{imagen}}: también sirve para «Crear en lote».
import { DPI_PRINT, toPixels } from '../../core/document/units';
import type { DocumentObject, FrameShape } from '../../core/document/model';
import { design, frame, page, rect, solid, text } from './builders';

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
 * Pin de 44 mm (máquina de 44 mm): el papel mide 54 mm y la orilla (unos 5 mm por lado) se dobla
 * hacia atrás. Al frente se ven 44 mm; caras, texto y logos van en los 40 mm del centro. En el
 * editor, la guía punteada marca las dos zonas.
 */
export const buttonPin44 = () => printDesign('Pin 44 mm (papel de 54 mm)', 54, 54, 'circle');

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
/**
 * Medido en la impresora de la persona (prueba del 8 dic 2026): arriba imprime casi desde la
 * orilla, pero abajo pierde unos 15 mm, en carta y en A4. Arriba se dejan 5 mm y abajo 16 mm.
 */
const SHEET_TOP = 5;
const SHEET_BOTTOM_MIN = 16;
const SHEET_SIDE_MIN = 4;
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

/** Una pieza en la hoja (mm). `rotated`: va acostada para aprovechar el espacio de abajo. */
export interface SheetCell {
  x: number;
  y: number;
  rotated: boolean;
}

/** Espacio útil de la hoja carta, de arriba hacia abajo. */
export const SHEET_USABLE = { top: SHEET_TOP, bottom: LETTER.height - SHEET_BOTTOM_MIN, left: SHEET_SIDE_MIN, right: LETTER.width - SHEET_SIDE_MIN };

/**
 * Posición de cada pieza: centradas a lo ancho y arriba. Si abajo sobra lugar para una fila de
 * piezas acostadas (por ejemplo, cartas), se agrega: así cabe lo más posible en la hoja.
 */
export function sheetCells(spec: SheetSpec): SheetCell[] {
  const { width: w, height: h } = spec.item;
  const gridWidth = spec.cols * w + (spec.cols - 1) * spec.gap;
  const gridHeight = spec.rows * h + (spec.rows - 1) * spec.gap;
  if (gridWidth > SHEET_USABLE.right - SHEET_USABLE.left || SHEET_TOP + gridHeight > SHEET_USABLE.bottom) throw new Error(`No cabe: ${spec.name}`);
  const left = (LETTER.width - gridWidth) / 2;
  const cells: SheetCell[] = [];
  for (let row = 0; row < spec.rows; row++) {
    for (let col = 0; col < spec.cols; col++) cells.push({ x: left + col * (w + spec.gap), y: SHEET_TOP + row * (h + spec.gap), rotated: false });
  }
  // Fila extra acostada (solo piezas rectangulares y verticales).
  const top = SHEET_TOP + gridHeight + Math.max(spec.gap, 2);
  if (spec.shape !== 'circle' && h > w && top + w <= SHEET_USABLE.bottom) {
    const count = Math.floor((SHEET_USABLE.right - SHEET_USABLE.left + spec.gap) / (h + spec.gap));
    const rowWidth = count * h + (count - 1) * spec.gap;
    const start = (LETTER.width - rowWidth) / 2;
    for (let index = 0; index < count; index++) cells.push({ x: start + index * (h + spec.gap), y: top, rotated: true });
  }
  return cells;
}

/** La caja que ocupa la pieza en la hoja (ya acostada si toca). */
export function cellBox(spec: SheetSpec, cell: SheetCell): { x: number; y: number; width: number; height: number } {
  return cell.rotated ? { x: cell.x, y: cell.y, width: spec.item.height, height: spec.item.width } : { x: cell.x, y: cell.y, ...spec.item };
}

/** Espacio mínimo (mm) que necesita la regla de 5 cm, con su letrero. */
const RULER_ROOM = 10;
const RULER_INK = '#111827';

export interface RulerPlace {
  /** Inicio de la regla (mm). Acostada: de izquierda a derecha; parada: de arriba abajo. */
  x: number;
  y: number;
  vertical: boolean;
}

/**
 * Dónde cabe la regla de 5 cm para comprobar que se imprimió al 100 %: abajo de las piezas si
 * sobra lugar (sin entrar a los 16 mm que corta la impresora); si no, en la orilla izquierda.
 * Si la hoja está llena (stickers), no lleva regla.
 */
export function rulerPlace(spec: SheetSpec): RulerPlace | null {
  const boxes = sheetCells(spec).map((cell) => cellBox(spec, cell));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const left = Math.min(...boxes.map((box) => box.x));
  if (SHEET_USABLE.bottom - bottom >= RULER_ROOM) return { x: (LETTER.width - 50) / 2, y: bottom + (SHEET_USABLE.bottom - bottom) / 2 - 3, vertical: false };
  if (left - SHEET_SIDE_MIN >= RULER_ROOM) return { x: SHEET_SIDE_MIN + (left - SHEET_SIDE_MIN) / 2 - 2, y: SHEET_TOP + 2, vertical: true };
  return null;
}

/** Regla de 5 cm con rayas cada centímetro y su letrero. Se puede borrar antes de imprimir. */
function ruler(place: RulerPlace) {
  const thick = 0.35;
  const line = (x: number, y: number, w: number, h: number) => rect([mm(x), mm(y), mm(w), mm(h)], RULER_INK, { name: 'Regla de 5 cm' });
  const parts: DocumentObject[] = [];
  if (place.vertical) {
    parts.push(line(place.x, place.y, thick, 50));
    for (let cm = 0; cm <= 5; cm++) parts.push(line(place.x, place.y + cm * 10 - thick / 2, cm % 5 === 0 ? 4 : 2.5, thick));
    parts.push(text('5 cm', [mm(place.x - 1), mm(place.y + 51.5), mm(8), mm(3)], { size: mm(2.4), weight: 700, color: RULER_INK, name: 'Regla de 5 cm' }));
  } else {
    parts.push(line(place.x, place.y, 50, thick));
    for (let cm = 0; cm <= 5; cm++) parts.push(line(place.x + cm * 10 - thick / 2, place.y - (cm % 5 === 0 ? 4 : 2.5) + thick, thick, cm % 5 === 0 ? 4 : 2.5));
    parts.push(
      text('5 cm · si mide 5 cm, se imprimió al 100 %', [mm(place.x - 15), mm(place.y + 1.2), mm(80), mm(3.5)], {
        size: mm(2.4),
        weight: 700,
        color: RULER_INK,
        align: 'center',
        name: 'Regla de 5 cm',
      }),
    );
  }
  return parts;
}

function letterSheet(spec: SheetSpec) {
  const place = rulerPlace(spec);
  const pieces = sheetCells(spec).map((cell, index) => {
    const { width: w, height: h } = spec.item;
    // Una pieza acostada es la misma pieza girada 90°: la foto se ve derecha al recortarla.
    const box: [number, number, number, number] = cell.rotated
      ? [mm(cell.x + h / 2 - w / 2), mm(cell.y + w / 2 - h / 2), mm(w), mm(h)]
      : [mm(cell.x), mm(cell.y), mm(w), mm(h)];
    return frame(box, spec.shape, EMPTY, {
      name: `Foto ${index + 1}`,
      ...(cell.rotated ? { rotation: 90 } : {}),
      ...(spec.cutLine ? { stroke: CUT_LINE, strokeWidth: mm(0.2) } : {}),
    });
  });
  const objects = place ? [...pieces, ...ruler(place)] : pieces;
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
  cartitas: { name: 'Hoja carta · 9 cartitas coleccionables (52 × 75 mm)', item: { width: 52, height: 75 }, shape: 'square', cols: 3, rows: 3, gap: 0, cutLine: true },
  envelopes: { name: 'Hoja carta · 9 sobresitos (52 × 75 mm)', item: { width: 52, height: 75 }, shape: 'square', cols: 3, rows: 3, gap: 0, cutLine: true },
  cards: { name: 'Hoja carta · 8 cartas coleccionables (63 × 88 mm)', item: { width: 63, height: 88 }, shape: 'square', cols: 3, rows: 2, gap: 0, cutLine: true },
  stickers: { name: 'Hoja carta · 20 stickers redondos de 5 cm', item: { width: 50, height: 50 }, shape: 'circle', cols: 4, rows: 5, gap: 2, cutLine: true },
};

export const sheetPins54 = () => letterSheet(LETTER_SHEETS.pins54!);
export const sheetPins70 = () => letterSheet(LETTER_SHEETS.pins70!);
export const sheetPhotocards = () => letterSheet(LETTER_SHEETS.photocards!);
export const sheetEnvelopes = () => letterSheet(LETTER_SHEETS.envelopes!);
export const sheetCartitas = () => letterSheet(LETTER_SHEETS.cartitas!);
export const sheetCards = () => letterSheet(LETTER_SHEETS.cards!);
export const sheetStickers = () => letterSheet(LETTER_SHEETS.stickers!);
