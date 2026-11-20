// Texto sobre un arco: dónde cae cada letra. Matemática pura. Las medidas de las letras
// llegan de fuera, así que aquí no hace falta lienzo.

export interface ArcLine {
  /** Letras ya separadas (una letra con acento o un emoji cuentan como una). */
  glyphs: string[];
  /** Avance de cada letra, espaciado incluido. */
  advances: number[];
}

export interface ArcInput {
  lines: ArcLine[];
  fontSize: number;
  /** Distancia entre líneas, en píxeles. */
  leading: number;
  curve: number;
  align: 'left' | 'center' | 'right';
}

export interface PlacedGlyph {
  text: string;
  /** Punto de la línea base donde se centra la letra, relativo al centro de la caja. */
  x: number;
  y: number;
  /** Radianes, sentido horario. */
  rotation: number;
  advance: number;
}

export interface ArcLayout {
  glyphs: PlacedGlyph[];
  width: number;
  height: number;
}

/** Con curvatura 100 el texto casi cierra el círculo: un hueco evita que se pise. */
const MAX_SPAN = Math.PI * 2 * 0.94;
const ASCENT = 0.85;
const DESCENT = 0.25;

export const MAX_CURVE = 100;

export function clampCurve(curve: number): number {
  return Math.max(-MAX_CURVE, Math.min(MAX_CURVE, curve));
}

function lineWidth(line: ArcLine): number {
  return line.advances.reduce((sum, advance) => sum + advance, 0);
}

function startOffset(align: ArcInput['align'], width: number, widest: number): number {
  if (align === 'left') return -widest / 2;
  if (align === 'right') return widest / 2 - width;
  return -width / 2;
}

/**
 * Coloca las letras. Con curvatura positiva el centro del círculo queda debajo del texto y
 * las líneas siguientes se acercan a él; con curvatura negativa queda encima y se alejan.
 */
export function layoutArc({ lines, fontSize, leading, curve, align }: ArcInput): ArcLayout {
  const amount = clampCurve(curve);
  const widest = Math.max(...lines.map(lineWidth), 1);
  const up = amount >= 0;
  const span = (Math.max(Math.abs(amount), 0.5) / MAX_CURVE) * MAX_SPAN;
  const radius = widest / span;
  const centerY = up ? radius : -radius;
  const placed: PlacedGlyph[] = [];

  lines.forEach((line, lineIndex) => {
    const reach = Math.max(radius + (up ? -lineIndex : lineIndex) * leading, fontSize * 0.2);
    let along = startOffset(align, lineWidth(line), widest);
    line.glyphs.forEach((text, index) => {
      const advance = line.advances[index] ?? 0;
      const theta = (along + advance / 2) / reach;
      along += advance;
      placed.push({
        text,
        x: reach * Math.sin(theta),
        y: up ? centerY - reach * Math.cos(theta) : centerY + reach * Math.cos(theta),
        rotation: up ? theta : -theta,
        advance,
      });
    });
  });

  const ascent = fontSize * ASCENT;
  const descent = fontSize * DESCENT;
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const glyph of placed) {
    const cos = Math.cos(glyph.rotation);
    const sin = Math.sin(glyph.rotation);
    for (const [cx, cy] of [
      [-glyph.advance / 2, -ascent],
      [glyph.advance / 2, -ascent],
      [-glyph.advance / 2, descent],
      [glyph.advance / 2, descent],
    ] as const) {
      const px = glyph.x + cx * cos - cy * sin;
      const py = glyph.y + cx * sin + cy * cos;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
  }
  if (placed.length === 0) return { glyphs: [], width: fontSize, height: fontSize };
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;
  return {
    glyphs: placed.map((glyph) => ({ ...glyph, x: glyph.x - middleX, y: glyph.y - middleY })),
    width: right - left,
    height: bottom - top,
  };
}

/** Punto de un degradado expresado en el sistema de una letra colocada. */
export function toGlyphSpace(point: { x: number; y: number }, glyph: PlacedGlyph): { x: number; y: number } {
  const cos = Math.cos(-glyph.rotation);
  const sin = Math.sin(-glyph.rotation);
  const dx = point.x - glyph.x;
  const dy = point.y - glyph.y;
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}
