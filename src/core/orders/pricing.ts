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

/** Precio por pieza según la cantidad: mayoreo desde `wholesaleFrom`. */
export function unitPriceFor(costs: CostSettings, price: number, quantity: number): number {
  if (costs.wholesaleFrom > 0 && quantity >= costs.wholesaleFrom) return roundPrice(price * (1 - costs.wholesaleDiscount / 100), 1);
  return price;
}
