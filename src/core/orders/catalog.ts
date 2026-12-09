// Catálogo de un clic: acomodo de las fichas (diseño, nombre y precio) en una imagen. Puro.

/** Colores del catálogo si el kit de marca no tiene: azul marino y dorado (contenido impreso). */
export const CATALOG_DEFAULTS = { background: '#0D203D', accent: '#BE913D', text: '#FFFFFF', tile: '#F5F1EA' };

export interface CatalogLayout {
  width: number;
  height: number;
  columns: number;
  tile: number;
  /** Alto del nombre y el precio debajo de cada ficha. */
  caption: number;
  gap: number;
  padding: number;
  header: number;
  cells: { x: number; y: number }[];
}

/** Columnas según cuántos diseños: pocos, grandes; muchos, más chicos. */
export function catalogColumns(count: number): number {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  if (count <= 16) return 4;
  return 5;
}

export function catalogLayout(count: number, width = 1600): CatalogLayout {
  const columns = catalogColumns(count);
  const padding = Math.round(width * 0.05);
  const gap = Math.round(width * 0.025);
  const tile = Math.floor((width - 2 * padding - (columns - 1) * gap) / columns);
  const caption = Math.round(Math.max(64, tile * 0.24));
  const header = Math.round(width * 0.13);
  const rows = Math.max(1, Math.ceil(count / columns));
  const cells: { x: number; y: number }[] = [];
  for (let index = 0; index < count; index++) {
    const row = Math.floor(index / columns);
    const col = index % columns;
    // La última fila, si queda incompleta, va centrada.
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const offset = ((columns - inRow) * (tile + gap)) / 2;
    cells.push({ x: padding + offset + col * (tile + gap), y: padding + header + row * (tile + caption + gap) });
  }
  const height = padding * 2 + header + rows * (tile + caption) + (rows - 1) * gap;
  return { width, height, columns, tile, caption, gap, padding, header, cells };
}
