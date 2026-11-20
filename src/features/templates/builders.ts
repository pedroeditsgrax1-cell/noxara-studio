// Pequeño lenguaje para describir plantillas como documentos reales.
import type {
  DesignKind,
  EllipseObject,
  EmphasisEffect,
  FrameObject,
  FrameShape,
  GradientPaint,
  LineCap,
  LineDash,
  LineObject,
  MotionEffect,
  NoxaraDocument,
  ObjectAnimation,
  Page,
  PageBackground,
  PolygonObject,
  RectObject,
  Shadow,
  StarObject,
  TextAlign,
  TextBoxStyle,
  TextHighlight,
  TextObject,
} from '../../core/document/model';
import { DOCUMENT_SCHEMA_VERSION, defaultTransition } from '../../core/document/model';
import type { Unit } from '../../core/document/units';
import { newId } from '../../core/ids';

export const DISPLAY_FONT = 'Sora Variable';
export const BODY_FONT = 'Inter Variable';

type Box = [x: number, y: number, width: number, height: number];

interface ObjectOptions {
  name?: string;
  rotation?: number;
  opacity?: number;
  shadow?: Shadow | null;
  /** Mejora, bloque 5: plantillas de video con texto animado. */
  animation?: ObjectAnimation;
}

function baseObject(name: string, [x, y, width, height]: Box, options: ObjectOptions) {
  return {
    id: newId(),
    name: options.name ?? name,
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    opacity: options.opacity ?? 1,
    locked: false,
    visible: true,
    shadow: options.shadow ?? null,
    ...(options.animation ? { animation: options.animation } : {}),
  };
}

interface ShapeOptions extends ObjectOptions {
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  gradient?: GradientPaint;
}

export function rect(box: Box, fill: string, options: ShapeOptions = {}): RectObject {
  return {
    ...baseObject('Rectángulo', box, options),
    type: 'rect',
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 0,
    gradient: options.gradient ?? null,
    cornerRadius: options.radius ?? 0,
  };
}

export function ellipse(box: Box, fill: string, options: ShapeOptions = {}): EllipseObject {
  return {
    ...baseObject('Elipse', box, options),
    type: 'ellipse',
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 0,
    gradient: options.gradient ?? null,
  };
}

export function star(box: Box, fill: string, points = 5, innerRatio = 0.45, options: ShapeOptions = {}): StarObject {
  return {
    ...baseObject('Estrella', box, options),
    type: 'star',
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 0,
    gradient: options.gradient ?? null,
    points,
    innerRatio,
  };
}

export function polygon(box: Box, fill: string, sides: number, options: ShapeOptions = {}): PolygonObject {
  return {
    ...baseObject('Polígono', box, options),
    type: 'polygon',
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 0,
    gradient: options.gradient ?? null,
    sides,
  };
}

interface LineOptions extends ObjectOptions {
  dash?: LineDash;
  start?: LineCap;
  end?: LineCap;
}

/** Línea horizontal en su caja (se orienta con `rotation`). */
export function line(box: Box, stroke: string, strokeWidth: number, options: LineOptions = {}): LineObject {
  return {
    ...baseObject('Línea', box, options),
    type: 'line',
    stroke,
    strokeWidth,
    dash: options.dash ?? 'solid',
    startCap: options.start ?? 'none',
    endCap: options.end ?? 'none',
  };
}

/** Hueco para una foto de la persona: una forma con relleno, sin imagen (no hay fotos de terceros). */
export function frame(box: Box, shape: FrameShape, fill: string, options: ShapeOptions = {}): FrameObject {
  return {
    ...baseObject('Marco para foto', box, options),
    type: 'frame',
    shape,
    src: null,
    fit: 'cover',
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 0,
    edit: null,
  };
}

interface TextOptions extends ObjectOptions {
  size: number;
  color: string;
  weight?: number;
  font?: string;
  align?: TextAlign;
  italic?: boolean;
  lineHeight?: number;
  spacing?: number;
  stroke?: string;
  strokeWidth?: number;
  gradient?: GradientPaint;
  box?: TextBoxStyle;
  highlight?: TextHighlight;
}

export function text(value: string, box: Box, options: TextOptions): TextObject {
  return {
    ...baseObject('Texto', box, options),
    type: 'text',
    text: value,
    fontFamily: options.font ?? BODY_FONT,
    fontSize: options.size,
    fontWeight: options.weight ?? 400,
    italic: options.italic ?? false,
    underline: false,
    color: options.color,
    align: options.align ?? 'left',
    lineHeight: options.lineHeight ?? 1.25,
    letterSpacing: options.spacing ?? 0,
    stroke: options.stroke ?? null,
    strokeWidth: options.stroke ? (options.strokeWidth ?? 0) : 0,
    gradient: options.gradient ?? null,
    curve: 0,
    ...(options.box ? { box: options.box } : {}),
    ...(options.highlight ? { highlight: options.highlight } : {}),
  };
}

export function solid(color: string): PageBackground {
  return { type: 'solid', color };
}

export function linear(angle: number, from: string, to: string): PageBackground {
  return { type: 'linear', angle, from, to };
}

export function pattern(name: string, color: string, base: string, scale = 1): PageBackground {
  return { type: 'pattern', pattern: name, color, base, scale };
}

export function page(name: string, background: PageBackground, objects: Page['objects'], extra: { duration?: number } = {}): Page {
  return { id: newId(), name, background, objects, guides: [], transition: defaultTransition(), notes: '', ...(extra.duration ? { duration: extra.duration } : {}) };
}

// ---- Animación (plantillas de video con texto animado) ----

export function motion(type: MotionEffect['type'], duration: number, easing: MotionEffect['easing'] = 'ease-out', direction: MotionEffect['direction'] = 'up'): MotionEffect {
  return { type, direction, duration, easing };
}

/** Animación de un objeto: aparece en `start` (ms) y, con `end`, se va en ese momento. */
export function animate(start: number, enter: MotionEffect | null, exit: MotionEffect | null = null, options: { end?: number; emphasis?: EmphasisEffect } = {}): ObjectAnimation {
  return { start, end: options.end ?? null, enter, exit, emphasis: options.emphasis ?? null, keyframes: [] };
}

interface DesignSpec {
  name: string;
  kind: DesignKind;
  width: number;
  height: number;
  unit: Unit;
  dpi: number;
  pages: Page[];
}

export function design(spec: DesignSpec): NoxaraDocument {
  const now = Date.now();
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, id: newId(), ...spec, createdAt: now, updatedAt: now };
}
