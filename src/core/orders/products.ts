// Pedidos (versión 1.2.3, para Pin Imperial): los productos que se imprimen en hoja carta.
// Medidas en mm de la pieza de papel que se recorta (un pin de 44 mm lleva un círculo de 54 mm).
export type ProductId = 'pin44' | 'pin58' | 'photocard' | 'cartita' | 'sobre' | 'sticker5' | 'carta';

export interface Product {
  id: ProductId;
  name: string;
  /** Lo que se recorta, en mm. */
  item: { width: number; height: number };
  shape: 'circle' | 'rect';
  /** Espacio entre piezas en mm (los círculos llevan aire para el cortador). */
  gap: number;
  /** Lo que cuesta de más cada pieza además del papel (botón, mica, sobre…), en pesos. */
  extraCost: number;
  /** Precio de venta por pieza (pesos). */
  price: number;
}

export const PRODUCTS: readonly Product[] = [
  { id: 'pin44', name: 'Pin de 44 mm', item: { width: 54, height: 54 }, shape: 'circle', gap: 6, extraCost: 3, price: 25 },
  { id: 'pin58', name: 'Pin de 58 mm', item: { width: 70, height: 70 }, shape: 'circle', gap: 6, extraCost: 4, price: 35 },
  { id: 'photocard', name: 'Photocard (55 × 85 mm)', item: { width: 55, height: 85 }, shape: 'rect', gap: 0, extraCost: 0, price: 15 },
  { id: 'cartita', name: 'Cartita coleccionable (52 × 75 mm)', item: { width: 52, height: 75 }, shape: 'rect', gap: 0, extraCost: 0, price: 10 },
  { id: 'sobre', name: 'Sobrecito (52 × 75 mm)', item: { width: 52, height: 75 }, shape: 'rect', gap: 0, extraCost: 0, price: 10 },
  { id: 'sticker5', name: 'Sticker redondo de 5 cm', item: { width: 50, height: 50 }, shape: 'circle', gap: 2, extraCost: 0, price: 8 },
  { id: 'carta', name: 'Carta coleccionable (63 × 88 mm)', item: { width: 63, height: 88 }, shape: 'rect', gap: 0, extraCost: 0, price: 15 },
];

export function productById(id: string): Product {
  return PRODUCTS.find((product) => product.id === id) ?? (PRODUCTS[0] as Product);
}

/** Gris claro de la línea de corte de los círculos (contenido impreso, no interfaz). */
export const CUT_LINE_COLOR = '#9CA3AF';

/** Hoja carta y márgenes de la impresora de la persona (abajo corta 15–16 mm). */
export const LETTER_MM = { width: 215.9, height: 279.4 };
export const SHEET_MARGIN_MM = 5;
export const SHEET_MARGIN_BOTTOM_MM = 16;
