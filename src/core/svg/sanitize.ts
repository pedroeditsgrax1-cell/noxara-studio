// Convierte un SVG de la persona en piezas del modelo. El archivo nunca llega al DOM: se lee
// con un lector propio y solo salen números, colores y órdenes de trazado de una lista
// blanca. Scripts, eventos, `foreignObject`, enlaces y estilos no tienen por dónde pasar.
import { NoxaraError } from '../errors';
import type { VectorPart } from '../document/model';
import { ellipsePath, pointsPath, roundedRectPath, type Point } from '../document/vector';

export const MAX_SVG_BYTES = 5 * 1024 * 1024;
const MAX_NODES = 20000;
const MAX_DEPTH = 64;
const MAX_PATH_DATA = 400_000;

export interface SvgResult {
  viewWidth: number;
  viewHeight: number;
  parts: VectorPart[];
  /** Elementos que no se pudieron convertir: se avisa de cuántos fueron. */
  dropped: number;
}

type Attrs = Map<string, string>;

const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#FFFFFF',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  yellow: '#FFFF00',
  orange: '#FFA500',
  purple: '#800080',
  pink: '#FFC0CB',
  gray: '#808080',
  grey: '#808080',
  brown: '#A52A2A',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  lime: '#00FF00',
  navy: '#000080',
  teal: '#008080',
  silver: '#C0C0C0',
  gold: '#FFD700',
  maroon: '#800000',
};

const DRAWABLE = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const CONTAINERS = new Set(['svg', 'g']);
/** No dibujan por sí mismos: se ignoran sin contarlos como pérdida. */
const SILENT = new Set(['title', 'desc', 'metadata', 'defs']);
/** Estilo heredable: solo estas propiedades se leen, venga de un atributo o de `style`. */
const INHERITED = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'fill-rule'];

interface Style {
  fill: string | null | undefined;
  stroke: string | null | undefined;
  strokeWidth: number;
  opacity: number;
  linecap: VectorPart['linecap'];
  linejoin: VectorPart['linejoin'];
  fillRule: VectorPart['fillRule'];
}

const ROOT_STYLE: Style = {
  fill: undefined,
  stroke: undefined,
  strokeWidth: 1,
  opacity: 1,
  linecap: 'butt',
  linejoin: 'miter',
  fillRule: 'nonzero',
};

function fail(): never {
  throw new NoxaraError('svg-unusable');
}

/** Atributos de una etiqueta. Solo se aceptan nombres simples; lo demás se ignora. */
function parseAttrs(source: string): Attrs {
  const attrs: Attrs = new Map();
  for (const match of source.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const name = (match[1] as string).toLowerCase();
    attrs.set(name, match[2] ?? match[3] ?? '');
  }
  return attrs;
}

/** Declaraciones de `style`, ya en la misma forma que un atributo. */
function mergeStyle(attrs: Attrs): void {
  const style = attrs.get('style');
  if (!style) return;
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const name = declaration.slice(0, colon).trim().toLowerCase();
    if (INHERITED.includes(name)) attrs.set(name, declaration.slice(colon + 1).trim());
  }
}

function channel(text: string): number {
  const value = text.endsWith('%') ? (Number.parseFloat(text) / 100) * 255 : Number.parseFloat(text);
  return Number.isFinite(value) ? Math.max(0, Math.min(255, Math.round(value))) : 0;
}

/** `undefined`: hereda. `null`: sin pintura. Un color que no se entiende, también sin pintura. */
function parseColor(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const text = value.trim().toLowerCase();
  if (text === 'inherit' || text === 'currentcolor') return undefined;
  if (text === '' || text === 'none' || text === 'transparent' || text.startsWith('url(')) return null;
  if (HEX.test(text)) return text.toUpperCase();
  const named = NAMED_COLORS[text];
  if (named) return named;
  const rgb = /^rgba?\(([^)]+)\)$/.exec(text);
  if (!rgb?.[1]) return null;
  const [r = '0', g = '0', b = '0'] = rgb[1].split(/[\s,/]+/).filter(Boolean);
  const hex = [r, g, b].map((part) => channel(part).toString(16).padStart(2, '0')).join('');
  return `#${hex}`.toUpperCase();
}

function number(value: string | undefined, fallback = 0): number {
  if (value === undefined) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function unit(value: string | undefined, min: number, max: number, fallback: number): number {
  const parsed = number(value, fallback);
  return Math.min(max, Math.max(min, parsed));
}

function inherit(style: Style, attrs: Attrs): Style {
  const fill = parseColor(attrs.get('fill'));
  const stroke = parseColor(attrs.get('stroke'));
  const linecap = attrs.get('stroke-linecap');
  const linejoin = attrs.get('stroke-linejoin');
  const fillRule = attrs.get('fill-rule');
  return {
    fill: fill === undefined ? style.fill : fill,
    stroke: stroke === undefined ? style.stroke : stroke,
    strokeWidth: Math.max(0, number(attrs.get('stroke-width'), style.strokeWidth)),
    opacity: style.opacity * unit(attrs.get('opacity'), 0, 1, 1),
    linecap: linecap === 'round' || linecap === 'square' || linecap === 'butt' ? linecap : style.linecap,
    linejoin: linejoin === 'round' || linejoin === 'bevel' || linejoin === 'miter' ? linejoin : style.linejoin,
    fillRule: fillRule === 'evenodd' || fillRule === 'nonzero' ? fillRule : style.fillRule,
  };
}

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function parseTransform(text: string | undefined): Matrix {
  if (!text) return IDENTITY;
  let result = IDENTITY;
  for (const match of text.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const values = (match[2] as string).split(/[\s,]+/).filter(Boolean).map(Number);
    if (values.some((value) => !Number.isFinite(value))) continue;
    const [a = 0, b, c, d, e, f] = values;
    const radians = (a * Math.PI) / 180;
    let step: Matrix = IDENTITY;
    switch (match[1]) {
      case 'matrix':
        if (values.length === 6) step = [a, b as number, c as number, d as number, e as number, f as number];
        break;
      case 'translate':
        step = [1, 0, 0, 1, a, b ?? 0];
        break;
      case 'scale':
        step = [a, 0, 0, b ?? a, 0, 0];
        break;
      case 'rotate': {
        const turn: Matrix = [Math.cos(radians), Math.sin(radians), -Math.sin(radians), Math.cos(radians), 0, 0];
        step = b === undefined ? turn : multiply(multiply([1, 0, 0, 1, b, c ?? 0], turn), [1, 0, 0, 1, -b, -(c ?? 0)]);
        break;
      }
      case 'skewX':
        step = [1, 0, Math.tan(radians), 1, 0, 0];
        break;
      case 'skewY':
        step = [1, Math.tan(radians), 0, 1, 0, 0];
        break;
    }
    result = multiply(result, step);
  }
  return result;
}

function pointList(text: string | undefined): Point[] {
  const values = (text ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
  const points: Point[] = [];
  for (let index = 0; index + 1 < values.length; index += 2) {
    const [x, y] = [values[index] as number, values[index + 1] as number];
    if (Number.isFinite(x) && Number.isFinite(y)) points.push({ x, y });
  }
  return points;
}

/** Datos de trazado de una forma básica, sin nada que no sean números. */
function pathData(tag: string, attrs: Attrs): string | null {
  const read = (name: string) => number(attrs.get(name));
  switch (tag) {
    case 'path': {
      const d = attrs.get('d') ?? '';
      return d.length <= MAX_PATH_DATA && PATH_DATA.test(d) ? d : null;
    }
    case 'rect': {
      const radius = Math.max(read('rx'), read('ry'));
      const width = read('width');
      const height = read('height');
      return width > 0 && height > 0 ? roundedRectPath(read('x'), read('y'), width, height, radius) : null;
    }
    case 'circle': {
      const radius = read('r');
      return radius > 0 ? ellipsePath(read('cx'), read('cy'), radius, radius) : null;
    }
    case 'ellipse': {
      const [rx, ry] = [read('rx'), read('ry')];
      return rx > 0 && ry > 0 ? ellipsePath(read('cx'), read('cy'), rx, ry) : null;
    }
    case 'line':
      return `M${read('x1')} ${read('y1')}L${read('x2')} ${read('y2')}`;
    case 'polygon':
    case 'polyline': {
      const points = pointList(attrs.get('points'));
      if (points.length < 2) return null;
      const closed = pointsPath(points);
      return tag === 'polygon' ? closed : closed.slice(0, -1);
    }
    default:
      return null;
  }
}

function toPart(d: string, style: Style, attrs: Attrs, matrix: Matrix): VectorPart {
  // Lo que no dice nada se pinta negro y sin contorno, como en cualquier visor de SVG.
  const fill = style.fill === undefined ? '#000000' : style.fill;
  const stroke = style.stroke ?? null;
  const identity = matrix.every((value, index) => value === IDENTITY[index]);
  return {
    d,
    fill: fill && attrs.get('fill-opacity') === '0' ? null : fill,
    stroke,
    strokeWidth: stroke ? style.strokeWidth : 0,
    opacity: style.opacity,
    linecap: style.linecap,
    linejoin: style.linejoin,
    fillRule: style.fillRule,
    transform: identity ? null : matrix.map((value) => Math.round(value * 1e5) / 1e5),
  };
}

interface Frame {
  tag: string;
  style: Style;
  matrix: Matrix;
  /** Dentro de `defs` o de algo no admitido nada se dibuja. */
  skipped: boolean;
}

function readView(attrs: Attrs): { width: number; height: number; x: number; y: number } {
  const view = (attrs.get('viewbox') ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
  const [x = 0, y = 0, viewWidth = 0, viewHeight = 0] = view;
  if (view.length === 4 && view.every(Number.isFinite) && viewWidth > 0 && viewHeight > 0) {
    return { x, y, width: viewWidth, height: viewHeight };
  }
  const width = number(attrs.get('width'), 100);
  const height = number(attrs.get('height'), 100);
  return { x: 0, y: 0, width: width > 0 ? width : 100, height: height > 0 ? height : 100 };
}

/** Lee el SVG y devuelve solo lo que se pudo convertir. Lanza `svg-unusable` si no queda nada. */
export function sanitizeSvg(source: string): SvgResult {
  if (source.length > MAX_SVG_BYTES) throw new NoxaraError('asset-too-large');
  // Comentarios, CDATA, instrucciones y DOCTYPE desaparecen: las entidades nunca se expanden.
  const clean = source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[^[>]*(?:\[[\s\S]*?\])?[^>]*>/gi, '');

  const stack: Frame[] = [];
  const parts: VectorPart[] = [];
  let view: ReturnType<typeof readView> | null = null;
  let dropped = 0;
  let nodes = 0;

  for (const match of clean.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g)) {
    nodes += 1;
    if (nodes > MAX_NODES) fail();
    const closing = match[1] === '/';
    // Sin espacio de nombres, y en minúsculas: `svg:script` es tan `script` como el otro.
    const tag = (match[2] as string).toLowerCase().replace(/^.*:/, '');
    if (closing) {
      if (stack.length > 0) stack.pop();
      continue;
    }
    const selfClosing = match[4] === '/';
    const attrs = parseAttrs(match[3] as string);
    mergeStyle(attrs);
    const parent = stack[stack.length - 1];
    const skipped = parent?.skipped ?? false;

    if (tag === 'svg' && !view) view = readView(attrs);
    if (!view) fail();
    const style = inherit(parent?.style ?? ROOT_STYLE, attrs);
    const matrix = multiply(parent?.matrix ?? IDENTITY, parseTransform(attrs.get('transform')));
    const allowed = !skipped && (CONTAINERS.has(tag) || DRAWABLE.has(tag));
    if (!skipped && DRAWABLE.has(tag)) {
      const d = pathData(tag, attrs);
      if (d && (style.fill !== null || style.stroke)) parts.push(toPart(d, style, attrs, matrix));
      else if (!d) dropped += 1;
    } else if (!skipped && !allowed && !SILENT.has(tag)) {
      dropped += 1;
    }
    if (!selfClosing) {
      if (stack.length >= MAX_DEPTH) fail();
      stack.push({ tag, style, matrix, skipped: !allowed });
    }
  }

  if (!view || parts.length === 0) fail();
  // Lo dibujado se lleva al origen: el modelo solo guarda ancho y alto de la vista.
  const shift: Matrix = [1, 0, 0, 1, -view.x, -view.y];
  const placed = view.x === 0 && view.y === 0
    ? parts
    : parts.map((part) => ({ ...part, transform: multiply(shift, (part.transform as Matrix | null) ?? IDENTITY) }));
  return { viewWidth: view.width, viewHeight: view.height, parts: placed, dropped };
}
