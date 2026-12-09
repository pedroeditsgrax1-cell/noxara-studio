// Datos para tablas y gráficas (versión 1.2.2, etapa 3). Puro. Se escriben o se pegan desde una
// hoja de cálculo: una fila por línea y las celdas separadas por tabulador (al pegar de Excel o
// Sheets), punto y coma o coma.

export const MAX_ROWS = 30;
export const MAX_COLS = 10;

function separatorOf(lines: readonly string[]): string {
  if (lines.some((line) => line.includes('\t'))) return '\t';
  if (lines.some((line) => line.includes(';'))) return ';';
  if (lines.some((line) => line.includes('|'))) return '|';
  return ',';
}

/** Filas y celdas, sin líneas vacías. Recorta a 30 filas y 10 columnas, y empareja el número de celdas. */
export function parseRows(source: string): string[][] {
  const lines = source
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '');
  if (lines.length === 0) return [];
  const separator = separatorOf(lines);
  const rows = lines.slice(0, MAX_ROWS).map((line) => line.split(separator).slice(0, MAX_COLS).map((cell) => cell.trim()));
  const width = Math.max(...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill('')]);
}

/**
 * Número de una celda: acepta $, %, espacios, separador de miles y coma decimal («1,5» o «1.234,5»).
 * `null` si no es un número.
 */
export function parseNumber(cell: string): number | null {
  let value = cell.replace(/[\s$%€]/g, '');
  if (value === '') return null;
  const comma = value.lastIndexOf(',');
  const dot = value.lastIndexOf('.');
  if (comma > dot) {
    // La coma es el decimal si lleva 1 o 2 cifras después (1,5 · 1.234,50); si no, es de miles (1,234).
    value = /,\d{1,2}$/.test(value) ? value.replace(/\./g, '').replace(',', '.') : value.replace(/,/g, '');
  } else {
    value = value.replace(/,/g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(value)) return null;
  return Number(value);
}

export interface SeriesPoint {
  label: string;
  value: number;
}

/**
 * Serie para una gráfica: la primera columna es la etiqueta y la siguiente con número es el valor.
 * Una primera fila sin números (encabezado) se salta sola.
 */
export function parseSeries(source: string): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const row of parseRows(source)) {
    const [label = '', ...rest] = row;
    const value = rest.map(parseNumber).find((number) => number !== null);
    if (value === undefined || value === null) continue;
    points.push({ label, value });
  }
  return points;
}
