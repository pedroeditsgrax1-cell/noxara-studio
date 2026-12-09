// Geometría de las formas que se dibujan como trazados: polígonos, estrellas, líneas y marcos.
// Matemática pura: lienzo, miniatura y PNG parten de lo mismo, así que no pueden divergir.
import type {
  FrameShape,
  GradientPaint,
  LineCap,
  LineObject,
  PolygonObject,
  StarObject,
  VectorObject,
  VectorPart,
} from './model';

export interface Point {
  x: number;
  y: number;
}

export const MIN_SIDES = 3;
export const MAX_SIDES = 12;
export const MIN_POINTS = 3;
export const MAX_POINTS = 24;
export const MIN_INNER_RATIO = 0.1;
export const MAX_INNER_RATIO = 0.95;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Puntos sobre círculos alternos, empezando arriba. */
function ringPoints(radii: readonly number[]): Point[] {
  const count = radii.length;
  return radii.map((radius, index) => {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/** Lleva los puntos exactamente a la caja: así la selección coincide con lo que se ve. */
function fitToBox(points: readonly Point[], width: number, height: number): Point[] {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = Math.max(right - left, 1e-6);
  const spanY = Math.max(bottom - top, 1e-6);
  return points.map((point) => ({ x: ((point.x - left) / spanX) * width, y: ((point.y - top) / spanY) * height }));
}

export function polygonPoints(sides: number, width: number, height: number): Point[] {
  const count = clamp(Math.round(sides), MIN_SIDES, MAX_SIDES);
  return fitToBox(ringPoints(Array.from({ length: count }, () => 1)), width, height);
}

export function starPoints(points: number, innerRatio: number, width: number, height: number): Point[] {
  const count = clamp(Math.round(points), MIN_POINTS, MAX_POINTS);
  const inner = clamp(innerRatio, MIN_INNER_RATIO, MAX_INNER_RATIO);
  const radii = Array.from({ length: count * 2 }, (_, index) => (index % 2 === 0 ? 1 : inner));
  return fitToBox(ringPoints(radii), width, height);
}

export function pointsPath(points: readonly Point[]): string {
  return `${points.map((point, index) => `${index === 0 ? 'M' : 'L'}${round(point.x)} ${round(point.y)}`).join('')}Z`;
}

export function roundedRectPath(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(radius, width / 2, height / 2);
  if (r <= 0) return `M${x} ${y}H${x + width}V${y + height}H${x}Z`;
  const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return (
    `M${round(x + r)} ${y}H${round(x + width - r)}${arc(r, r)}V${round(y + height - r)}${arc(-r, r)}` +
    `H${round(x + r)}${arc(-r, -r)}V${round(y + r)}${arc(r, -r)}Z`
  );
}

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${round(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${round(rx * 2)} 0a${rx} ${ry} 0 1 0 ${round(-rx * 2)} 0Z`;
}

/** Trazados de los marcos en una caja de 100 × 100. Dibujados aquí, formas propias. */
const FRAME_PATHS: Record<FrameShape, string> = {
  circle: ellipsePath(50, 50, 50, 50),
  rounded: roundedRectPath(0, 0, 100, 100, 14),
  square: 'M0 0H100V100H0Z',
  squircle: 'M50 0C86 0 100 14 100 50S86 100 50 100 0 86 0 50 14 0 50 0Z',
  arch: 'M0 100V50a50 50 0 0 1 100 0V100Z',
  hexagon: 'M25 0H75L100 50 75 100H25L0 50Z',
  diamond: 'M50 0 100 50 50 100 0 50Z',
  heart: 'M50 96C20 74 0 54 0 30 0 12 13 2 27 2 37 2 45 8 50 17 55 8 63 2 73 2 87 2 100 12 100 30 100 54 80 74 50 96Z',
  star: pointsPath(starPoints(5, 0.5, 100, 100)),
  blob: 'M52 2C70 0 86 8 94 24 102 40 100 58 92 74 84 90 66 100 48 98 30 96 12 88 4 70-4 52 2 32 14 18 24 8 38 4 52 2Z',
  ticket: 'M0 0H100V38a12 12 0 0 0 0 24V100H0V62a12 12 0 0 0 0-24Z',
};

export const FRAME_VIEW = 100;

export function framePath(shape: FrameShape): string {
  return FRAME_PATHS[shape];
}

export interface PaintedPart extends VectorPart {
  /** Sustituye a `fill`; se calcula sobre la caja completa del objeto. */
  gradient?: GradientPaint | null;
  /** Patrón de trazos en unidades de la vista. */
  dash?: readonly number[] | null;
}

export interface VectorView {
  viewWidth: number;
  viewHeight: number;
  parts: PaintedPart[];
}

const PLAIN_PART = {
  strokeWidth: 0,
  opacity: 1,
  linecap: 'butt',
  linejoin: 'miter',
  fillRule: 'nonzero',
  transform: null,
} as const;

function shapePart(d: string, object: PolygonObject | StarObject): PaintedPart {
  return {
    ...PLAIN_PART,
    d,
    fill: object.fill,
    stroke: object.stroke,
    strokeWidth: object.stroke ? object.strokeWidth : 0,
    gradient: object.gradient,
    linejoin: 'round',
  };
}

function capPart(cap: LineCap, x: number, y: number, direction: 1 | -1, size: number, color: string): PaintedPart | null {
  const fillPart = (d: string) => ({ ...PLAIN_PART, d, fill: color, stroke: null });
  if (cap === 'triangle') {
    return fillPart(pointsPath([{ x, y }, { x: x - direction * size, y: y - size * 0.6 }, { x: x - direction * size, y: y + size * 0.6 }]));
  }
  if (cap === 'circle') return fillPart(ellipsePath(x - (direction * size) / 2, y, size / 2, size / 2));
  if (cap === 'arrow') {
    return {
      ...PLAIN_PART,
      d: `M${round(x - direction * size)} ${round(y - size * 0.7)}L${round(x)} ${y}L${round(x - direction * size)} ${round(y + size * 0.7)}`,
      fill: null,
      stroke: color,
      strokeWidth: size / 3,
      linecap: 'round',
      linejoin: 'round',
    };
  }
  return null;
}

/** Cuánto se acorta la línea para no asomar por la punta. */
function capInset(cap: LineCap, size: number): number {
  if (cap === 'triangle') return size * 0.9;
  if (cap === 'circle') return size / 2;
  return 0;
}

export function lineParts(line: LineObject): PaintedPart[] {
  const y = line.height / 2;
  const size = Math.max(line.strokeWidth * 3, 6);
  const margin = line.strokeWidth / 2;
  const startX = margin + capInset(line.startCap, size);
  const endX = line.width - margin - capInset(line.endCap, size);
  const dash =
    line.dash === 'dashed'
      ? [line.strokeWidth * 3, line.strokeWidth * 2]
      : line.dash === 'dotted'
        ? [0, line.strokeWidth * 2]
        : null;
  const shaft: PaintedPart = {
    ...PLAIN_PART,
    d: `M${round(startX)} ${y}H${round(Math.max(startX, endX))}`,
    fill: null,
    stroke: line.stroke,
    strokeWidth: line.strokeWidth,
    linecap: line.dash === 'dotted' ? 'round' : 'butt',
    dash,
  };
  const caps = [
    capPart(line.startCap, margin, y, -1, size, line.stroke),
    capPart(line.endCap, line.width - margin, y, 1, size, line.stroke),
  ];
  return [shaft, ...caps.filter((part) => part !== null)];
}

/** Lo que hay que pintar de un objeto trazado. */
export function vectorView(object: PolygonObject | StarObject | LineObject | VectorObject): VectorView {
  switch (object.type) {
    case 'polygon':
      return {
        viewWidth: object.width,
        viewHeight: object.height,
        parts: [shapePart(pointsPath(polygonPoints(object.sides, object.width, object.height)), object)],
      };
    case 'star':
      return {
        viewWidth: object.width,
        viewHeight: object.height,
        parts: [shapePart(pointsPath(starPoints(object.points, object.innerRatio, object.width, object.height)), object)],
      };
    case 'line':
      return { viewWidth: object.width, viewHeight: object.height, parts: lineParts(object) };
    case 'vector':
      return { viewWidth: object.viewWidth, viewHeight: object.viewHeight, parts: object.parts };
  }
}

/** Colores distintos de un vector: son lo que la persona puede cambiar de un toque. */
export function vectorColors(object: VectorObject): string[] {
  const colors = new Set<string>();
  for (const part of object.parts) {
    if (part.fill) colors.add(part.fill.toUpperCase());
    if (part.stroke) colors.add(part.stroke.toUpperCase());
  }
  return [...colors];
}

export function recolorVector(object: VectorObject, from: string, to: string): VectorPart[] {
  const target = from.toUpperCase();
  const swap = (color: string | null) => (color?.toUpperCase() === target ? to : color);
  return object.parts.map((part) => ({ ...part, fill: swap(part.fill), stroke: swap(part.stroke) }));
}

/** Extremos de un degradado sobre una caja, con el mismo cálculo en todos los pintores. */
/** Radio del degradado circular: del centro a la esquina, así las esquinas llevan el color final. */
export function gradientRadius(width: number, height: number): number {
  return Math.hypot(width, height) / 2;
}

export function gradientLine(angle: number, width: number, height: number): { x1: number; y1: number; x2: number; y2: number } {
  const radians = (angle * Math.PI) / 180;
  const dx = Math.cos(radians) / 2;
  const dy = Math.sin(radians) / 2;
  return { x1: (0.5 - dx) * width, y1: (0.5 - dy) * height, x2: (0.5 + dx) * width, y2: (0.5 + dy) * height };
}
