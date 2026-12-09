// Gráficas (versión 1.2.2, etapa 3): columnas, barras, pastel, dona y líneas. Las figuras van en
// un solo dibujo vectorial (nítido a cualquier tamaño) y los textos como textos normales, todo
// agrupado. Puro; colocado desde la esquina (0, 0).
import type { DocumentObject, VectorObject, VectorPart } from '../document/model';
import type { SeriesPoint } from './parse';
import { base, box, fitSize, formatNumber, label, type TextLook } from './shapes';

export const CHART_KINDS = ['columnas', 'barras', 'pastel', 'dona', 'lineas'] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

export interface ChartStyle {
  font: string;
  text: string;
  /** Colores de las barras o rebanadas, en orden (se repiten si faltan). */
  palette: readonly string[];
  /** Línea de la base y de las guías. */
  axis: string;
  /** Color de la orilla entre rebanadas y alrededor de los puntos (el del fondo). */
  gap: string;
  showValues: boolean;
}

const r = (value: number) => Math.round(value * 100) / 100;

function part(d: string, fill: string | null, stroke: string | null = null, strokeWidth = 0): VectorPart {
  return { d, fill, stroke, strokeWidth, opacity: 1, linecap: 'round', linejoin: 'round', fillRule: 'nonzero', transform: null };
}

function vector(name: string, width: number, height: number, parts: VectorPart[]): VectorObject {
  return { ...base(name, 0, 0, width, height), type: 'vector', viewWidth: width, viewHeight: height, parts };
}

function rectPath(x: number, y: number, w: number, h: number): string {
  return `M${r(x)} ${r(y)}H${r(x + w)}V${r(y + h)}H${r(x)}Z`;
}

const colorAt = (style: ChartStyle, index: number) => style.palette[index % style.palette.length] ?? style.axis;

/** Columnas (verticales) o barras (horizontales). Los negativos cuentan como 0. */
function bars(points: readonly SeriesPoint[], width: number, height: number, style: ChartStyle, vertical: boolean): DocumentObject[] {
  const look: TextLook = { font: style.font, color: style.text };
  const max = Math.max(...points.map((point) => point.value), 0) || 1;
  const objects: DocumentObject[] = [];
  const parts: VectorPart[] = [];
  const count = points.length;
  if (vertical) {
    const labelBand = height * 0.14;
    const valueBand = style.showValues ? height * 0.1 : 0;
    const plot = height - labelBand - valueBand;
    const slot = width / count;
    const barWidth = slot * 0.64;
    const size = fitSize(Math.max(...points.map((point) => point.label.length)), slot * 0.95, labelBand, height * 0.06);
    points.forEach((point, index) => {
      const h = (Math.max(0, point.value) / max) * plot;
      const x = index * slot + (slot - barWidth) / 2;
      const y = valueBand + plot - h;
      parts.push(part(rectPath(x, y, barWidth, h), colorAt(style, index)));
      objects.push(label(point.label, index * slot, valueBand + plot, slot, labelBand, size, look, 'center'));
      if (style.showValues) objects.push(label(formatNumber(point.value), index * slot, y - valueBand, slot, valueBand, size, look, 'center', 700));
    });
    parts.push(part(`M0 ${r(valueBand + plot)}H${r(width)}`, null, style.axis, Math.max(1, height * 0.006)));
  } else {
    const labelBand = width * 0.26;
    const valueBand = style.showValues ? width * 0.14 : 0;
    const plot = width - labelBand - valueBand;
    const slot = height / count;
    const barHeight = slot * 0.64;
    const size = fitSize(Math.max(...points.map((point) => point.label.length)), labelBand * 0.92, slot, height * 0.06);
    points.forEach((point, index) => {
      const w = (Math.max(0, point.value) / max) * plot;
      const y = index * slot + (slot - barHeight) / 2;
      parts.push(part(rectPath(labelBand, y, w, barHeight), colorAt(style, index)));
      objects.push(label(point.label, 0, index * slot, labelBand * 0.92, slot, size, look, 'right'));
      if (style.showValues) objects.push(label(formatNumber(point.value), labelBand + w + width * 0.01, index * slot, valueBand - width * 0.01, slot, size, look, 'left', 700));
    });
    parts.push(part(`M${r(labelBand)} 0V${r(height)}`, null, style.axis, Math.max(1, width * 0.006)));
  }
  return [vector('Gráfica · barras', width, height, parts), ...objects];
}

function arcPath(cx: number, cy: number, outer: number, inner: number, start: number, end: number): string {
  // Una rebanada de 360° no se puede dibujar con un solo arco: se parte en dos mitades.
  if (end - start >= Math.PI * 2 - 1e-6) {
    const mid = start + Math.PI;
    return `${arcPath(cx, cy, outer, inner, start, mid)}${arcPath(cx, cy, outer, inner, mid, end)}`;
  }
  const point = (radius: number, angle: number) => `${r(cx + radius * Math.cos(angle))} ${r(cy + radius * Math.sin(angle))}`;
  const large = end - start > Math.PI ? 1 : 0;
  if (inner <= 0) return `M${r(cx)} ${r(cy)}L${point(outer, start)}A${r(outer)} ${r(outer)} 0 ${large} 1 ${point(outer, end)}Z`;
  return `M${point(outer, start)}A${r(outer)} ${r(outer)} 0 ${large} 1 ${point(outer, end)}L${point(inner, end)}A${r(inner)} ${r(inner)} 0 ${large} 0 ${point(inner, start)}Z`;
}

/** Pastel o dona con su leyenda a la derecha (etiqueta y porcentaje). */
function pie(points: readonly SeriesPoint[], width: number, height: number, style: ChartStyle, donut: boolean): DocumentObject[] {
  const look: TextLook = { font: style.font, color: style.text };
  const values = points.map((point) => Math.max(0, point.value));
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const diameter = Math.min(height, width * 0.48);
  const outer = diameter / 2;
  const cx = outer;
  const cy = height / 2;
  const parts: VectorPart[] = [];
  let angle = -Math.PI / 2;
  values.forEach((value, index) => {
    const sweep = (value / total) * Math.PI * 2;
    if (sweep > 0) parts.push(part(arcPath(cx, cy, outer, donut ? outer * 0.56 : 0, angle, angle + sweep), colorAt(style, index), style.gap, Math.max(1, outer * 0.015)));
    angle += sweep;
  });
  const legendX = diameter + width * 0.05;
  const legendWidth = width - legendX;
  const row = Math.min(height / points.length, height * 0.14);
  const top = (height - row * points.length) / 2;
  // Porcentajes enteros: se leen mejor y caben más grandes.
  const texts = points.map((point, index) => `${point.label} · ${Math.round((values[index]! / total) * 100)} %`);
  const size = fitSize(Math.max(...texts.map((value) => value.length)), legendWidth - row * 0.75, row, row * 0.55);
  const legend: DocumentObject[] = [];
  points.forEach((_, index) => {
    const y = top + index * row;
    legend.push(box(`Leyenda ${index + 1}`, legendX, y + row * 0.25, row * 0.5, row * 0.5, colorAt(style, index), null, 0, row * 0.1));
    legend.push(label(texts[index]!, legendX + row * 0.75, y, legendWidth - row * 0.75, row, size, look, 'left'));
  });
  return [vector(donut ? 'Gráfica · dona' : 'Gráfica · pastel', diameter, height, parts), ...legend];
}

/** Línea con puntos; la escala empieza en 0 (o en el menor si hay negativos). */
function lines(points: readonly SeriesPoint[], width: number, height: number, style: ChartStyle): DocumentObject[] {
  const look: TextLook = { font: style.font, color: style.text };
  const labelBand = height * 0.14;
  const valueBand = style.showValues ? height * 0.1 : height * 0.04;
  const plot = height - labelBand - valueBand;
  const min = Math.min(0, ...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value), min + 1);
  const slot = width / points.length;
  const color = colorAt(style, 0);
  const at = points.map((point, index) => ({ x: index * slot + slot / 2, y: valueBand + plot - ((point.value - min) / (max - min)) * plot }));
  const stroke = Math.max(2, height * 0.012);
  const dot = stroke * 1.8;
  const parts: VectorPart[] = [
    part(`M0 ${r(valueBand + plot)}H${r(width)}`, null, style.axis, Math.max(1, height * 0.006)),
    part(at.map((point, index) => `${index === 0 ? 'M' : 'L'}${r(point.x)} ${r(point.y)}`).join(''), null, color, stroke),
    ...at.map((point) => part(`M${r(point.x - dot)} ${r(point.y)}a${r(dot)} ${r(dot)} 0 1 0 ${r(dot * 2)} 0a${r(dot)} ${r(dot)} 0 1 0 ${r(-dot * 2)} 0Z`, color, style.gap, stroke * 0.6)),
  ];
  const size = fitSize(Math.max(...points.map((point) => point.label.length)), slot * 0.95, labelBand, height * 0.06);
  const objects: DocumentObject[] = [];
  points.forEach((point, index) => {
    objects.push(label(point.label, index * slot, valueBand + plot, slot, labelBand, size, look, 'center'));
    if (style.showValues) objects.push(label(formatNumber(point.value), index * slot, Math.max(0, at[index]!.y - valueBand - dot), slot, valueBand, size, look, 'center', 700));
  });
  return [vector('Gráfica · líneas', width, height, parts), ...objects];
}

/** Objetos de la gráfica, o una lista vacía si no hay datos. */
export function buildChart(kind: ChartKind, points: readonly SeriesPoint[], width: number, height: number, style: ChartStyle): DocumentObject[] {
  if (points.length === 0) return [];
  switch (kind) {
    case 'columnas':
      return bars(points, width, height, style, true);
    case 'barras':
      return bars(points, width, height, style, false);
    case 'pastel':
      return pie(points, width, height, style, false);
    case 'dona':
      return pie(points, width, height, style, true);
    case 'lineas':
      return lines(points, width, height, style);
  }
}
