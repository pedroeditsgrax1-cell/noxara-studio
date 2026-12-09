// Hoja de pedido mezclada: diseños de varios proyectos, cada uno con sus copias, acomodados en
// hojas carta por producto. Los huecos de la última hoja se pueden rellenar con diseños de
// «stock». Puro (sin dibujar): dice qué va en cada lugar.
import { layoutSheet, mmToPt, type SheetLayout } from '../print/imposition';
import { LETTER_MM, SHEET_MARGIN_BOTTOM_MM, SHEET_MARGIN_MM, type Product } from './products';

/** Un diseño: la página `page` (desde 0) del proyecto `projectId`. */
export interface DesignRef {
  projectId: string;
  page: number;
}

export interface SheetEntry extends DesignRef {
  copies: number;
}

export interface PlannedSheets {
  layout: SheetLayout;
  /** Cada hoja: el diseño de cada lugar ocupado, en orden. `filler`: puesto para rellenar. */
  sheets: { design: DesignRef; filler: boolean }[][];
  pieces: number;
  /** Lugares vacíos en la última hoja (antes de rellenar). */
  empty: number;
}

export function productLayout(product: Product, marks = false): SheetLayout {
  return layoutSheet({
    sheet: { width: mmToPt(LETTER_MM.width), height: mmToPt(LETTER_MM.height) },
    item: { width: mmToPt(product.item.width), height: mmToPt(product.item.height) },
    margin: mmToPt(SHEET_MARGIN_MM),
    marginBottom: mmToPt(SHEET_MARGIN_BOTTOM_MM),
    gap: mmToPt(product.gap),
    bleed: 0,
    marks: marks && product.shape === 'rect',
    portraitOnly: true,
  });
}

/** Piezas por hoja carta de un producto. */
export function perSheet(product: Product): number {
  return productLayout(product).perSheet;
}

/**
 * Acomoda las copias en hojas. Las copias de un mismo diseño van juntas. Si `fill` trae diseños,
 * los lugares que sobran en la última hoja se llenan con ellos, uno tras otro.
 */
export function planMixedSheets(product: Product, entries: readonly SheetEntry[], fill: readonly DesignRef[] = [], marks = false): PlannedSheets {
  const layout = productLayout(product, marks);
  const pieces: { design: DesignRef; filler: boolean }[] = [];
  for (const entry of entries) {
    const copies = Math.max(0, Math.floor(entry.copies));
    for (let copy = 0; copy < copies; copy++) pieces.push({ design: { projectId: entry.projectId, page: entry.page }, filler: false });
  }
  const per = layout.perSheet;
  const count = pieces.length;
  const empty = per > 0 && count > 0 ? (per - (count % per)) % per : 0;
  if (empty > 0 && fill.length > 0) {
    for (let index = 0; index < empty; index++) pieces.push({ design: fill[index % fill.length] as DesignRef, filler: true });
  }
  const sheets: PlannedSheets['sheets'] = [];
  if (per > 0) for (let index = 0; index < pieces.length; index += per) sheets.push(pieces.slice(index, index + per));
  return { layout, sheets, pieces: count, empty };
}
