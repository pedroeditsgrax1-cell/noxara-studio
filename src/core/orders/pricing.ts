// Calculadora de precio y ganancia. Todo en pesos mexicanos. Pura.
export interface CostSettings {
  /** Lo que cuesta una hoja carta de papel. */
  sheetCost: number;
  /** Tinta aproximada por hoja impresa. */
  inkPerSheet: number;
  /** Ganancia que se quiere sobre el costo, en %. */
  marginPercent: number;
  /** Desde cuántas piezas aplica el precio de mayoreo. */
  wholesaleFrom: number;
  /** Descuento de mayoreo, en %. */
  wholesaleDiscount: number;
}

export const DEFAULT_COSTS: CostSettings = { sheetCost: 2, inkPerSheet: 6, marginPercent: 150, wholesaleFrom: 10, wholesaleDiscount: 15 };

export interface PriceBreakdown {
  /** Papel y tinta que le toca a una pieza. */
  printCost: number;
  /** Costo total de una pieza (impresión + botón, mica, etc.). */
  unitCost: number;
  /** Precio sugerido (redondeado a $5 hacia arriba). */
  suggested: number;
  /** Ganancia con el precio que se usa. */
  profit: number;
  /** Precio por pieza de mayoreo. */
  wholesale: number;
}

const money = (value: number) => Math.round(value * 100) / 100;

/** Redondea hacia arriba al múltiplo de `step` (precios «bonitos»: 25, 30, 35…). */
export function roundPrice(value: number, step = 5): number {
  if (!(value > 0)) return 0;
  return Math.ceil(value / step - 1e-9) * step;
}

export function priceFor(costs: CostSettings, perSheet: number, extraCost: number, price: number): PriceBreakdown {
  const printCost = perSheet > 0 ? (costs.sheetCost + costs.inkPerSheet) / perSheet : 0;
  const unitCost = printCost + Math.max(0, extraCost);
  const suggested = roundPrice(unitCost * (1 + costs.marginPercent / 100));
  const wholesale = roundPrice(price * (1 - costs.wholesaleDiscount / 100), 1);
  return { printCost: money(printCost), unitCost: money(unitCost), suggested, profit: money(price - unitCost), wholesale };
}

/** Un paquete: cuántas piezas y cuánto cuestan juntas (por ejemplo, 5 pines por $90). */
export interface PricePack {
  pieces: number;
  price: number;
}

/** Deja solo paquetes válidos (2 piezas o más, precio mayor que 0), uno por cantidad, de menor a mayor. */
export function cleanPacks(packs: readonly PricePack[] | undefined): PricePack[] {
  const byPieces = new Map<number, number>();
  for (const pack of packs ?? []) {
    const pieces = Math.floor(pack.pieces);
    if (!(pieces >= 2) || !(pack.price > 0) || !Number.isFinite(pack.price)) continue;
    byPieces.set(pieces, Math.round(pack.price * 100) / 100);
  }
  return [...byPieces].map(([pieces, price]) => ({ pieces, price })).sort((a, b) => a.pieces - b.pieces);
}

/**
 * Total de `quantity` piezas con paquetes: primero los paquetes más grandes que quepan (se pueden
 * repetir) y lo que sobra, a precio de una pieza. Ej.: 5 por $90 y $20 c/u → 7 piezas = $90 + $40.
 */
export function packTotal(price: number, packs: readonly PricePack[], quantity: number): number {
  let left = Math.max(0, Math.floor(quantity));
  let total = 0;
  for (const pack of [...cleanPacks(packs)].reverse()) {
    const times = Math.floor(left / pack.pieces);
    total += times * pack.price;
    left -= times * pack.pieces;
  }
  return Math.round((total + left * price) * 100) / 100;
}

/**
 * Precio por pieza según la cantidad. Si el producto tiene paquetes, sale de repartir el total del
 * paquete (con 4 decimales, para que la suma dé el total exacto); si no, mayoreo desde `wholesaleFrom`.
 */
export function unitPriceFor(costs: CostSettings, price: number, quantity: number, packs: readonly PricePack[] = []): number {
  const count = Math.floor(quantity);
  if (cleanPacks(packs).length > 0) {
    if (count <= 0) return price;
    return Math.round((packTotal(price, packs, count) / count) * 10000) / 10000;
  }
  if (costs.wholesaleFrom > 0 && quantity >= costs.wholesaleFrom) return roundPrice(price * (1 - costs.wholesaleDiscount / 100), 1);
  return price;
}
