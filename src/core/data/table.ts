// Tabla (versión 1.2.2, etapa 3): de filas de texto a rectángulos y textos normales del diseño,
// agrupados. Después se editan como cualquier texto o rectángulo. Puro.
import type { DocumentObject } from '../document/model';
import { box, fitSize, label, type TextLook } from './shapes';

export interface TableStyle {
  font: string;
  text: string;
  header: { fill: string; text: string } | null;
  /** Color de las filas alternas (o `null` para todas igual). */
  stripe: string | null;
  fill: string;
  border: string;
}

/** Celdas que parecen número se alinean a la derecha, como en una hoja de cálculo. */
const NUMERIC = /^[\s$€-]*[\d.,]+\s*%?$/;

export function buildTable(rows: readonly (readonly string[])[], width: number, height: number, style: TableStyle): DocumentObject[] {
  if (rows.length === 0 || rows[0]!.length === 0) return [];
  const cols = rows[0]!.length;
  const rowHeight = height / rows.length;
  const colWidths = columnWidths(rows, width);
  const pad = Math.max(4, rowHeight * 0.18);
  // Un solo tamaño de letra para toda la tabla: el que deja caber la celda más apretada.
  const size = Math.min(...rows.flatMap((row) => row.map((cell, col) => fitSize(cell.length, colWidths[col]! - pad * 2, rowHeight, rowHeight * 0.42))));
  const objects: DocumentObject[] = [];
  rows.forEach((row, index) => {
    const isHeader = index === 0 && style.header !== null;
    const fill = isHeader ? style.header!.fill : style.stripe && index % 2 === 0 ? style.stripe : style.fill;
    const look: TextLook = { font: style.font, color: isHeader ? style.header!.text : style.text };
    let x = 0;
    for (let col = 0; col < cols; col++) {
      const cellWidth = colWidths[col]!;
      const y = index * rowHeight;
      objects.push(box(`Celda ${index + 1}-${col + 1}`, x, y, cellWidth, rowHeight, fill, style.border, Math.max(1, rowHeight * 0.03)));
      const cell = row[col] ?? '';
      if (cell !== '') {
        const align = !isHeader && NUMERIC.test(cell) ? 'right' : 'left';
        objects.push(label(cell, x + pad, y, cellWidth - pad * 2, rowHeight, size, look, align, isHeader ? 700 : 400));
      }
      x += cellWidth;
    }
  });
  return objects;
}

/** Ancho de cada columna según lo largo de su texto, con un mínimo para que ninguna quede aplastada. */
export function columnWidths(rows: readonly (readonly string[])[], width: number): number[] {
  const cols = rows[0]?.length ?? 0;
  const weights = Array.from({ length: cols }, (_, col) => Math.max(4, ...rows.map((row) => (row[col] ?? '').length)));
  const total = weights.reduce((sum, value) => sum + value, 0);
  const minimum = width / cols / 2;
  const raw = weights.map((weight) => Math.max(minimum, (weight / total) * width));
  const scale = width / raw.reduce((sum, value) => sum + value, 0);
  return raw.map((value) => value * scale);
}
