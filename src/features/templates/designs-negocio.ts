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
