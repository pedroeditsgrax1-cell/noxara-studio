// Geometría de la edición: de cada píxel del resultado al punto del original que le toca.
// Orden: giros de 90° → volteo → enderezar → perspectiva → recorte. Volteo y giros van
// después de los de 90° para que «voltear» siempre actúe sobre lo que la persona ve.
import { FULL_CROP, MIN_CROP, type CropRect, type PhotoEdit, type Quad } from './types';

export interface Size {
  width: number;
  height: number;
}

/** Tamaño de la imagen tras los giros de 90°. */
export function turnedSize(source: Size, quarterTurns: number): Size {
  return quarterTurns % 2 === 0 ? { ...source } : { width: source.height, height: source.width };
}

/** Ampliación mínima para que la imagen enderezada cubra todo su rectángulo. */
export function straightenZoom(degrees: number, size: Size): number {
  if (degrees === 0) return 1;
  const radians = (Math.abs(degrees) * Math.PI) / 180;
  const ratio = Math.max(size.width / size.height, size.height / size.width);
  return Math.cos(radians) + ratio * Math.sin(radians);
}

/** Matriz 3×3 (por filas) que lleva el cuadrado unidad al cuadrilátero. */
export function squareToQuad(quad: Quad): number[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = quad;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  if (Math.abs(sx) < 1e-12 && Math.abs(sy) < 1e-12) {
    return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0, 1];
  }
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function applyHomography(m: readonly number[], u: number, v: number): [number, number] {
  const w = (m[6] as number) * u + (m[7] as number) * v + (m[8] as number);
  return [
    ((m[0] as number) * u + (m[1] as number) * v + (m[2] as number)) / w,
    ((m[3] as number) * u + (m[4] as number) * v + (m[5] as number)) / w,
  ];
}

/** Cuadrilátero convexo, en el orden de las agujas del reloj, sin esquinas casi juntas. */
export function isValidQuad(quad: readonly number[]): boolean {
  if (quad.length !== 8 || quad.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) return false;
  let area = 0;
  for (let i = 0; i < 4; i += 1) {
    const ax = quad[i * 2] as number;
    const ay = quad[i * 2 + 1] as number;
    const bx = quad[((i + 1) % 4) * 2] as number;
    const by = quad[((i + 1) % 4) * 2 + 1] as number;
    const cx = quad[((i + 2) % 4) * 2] as number;
    const cy = quad[((i + 2) % 4) * 2 + 1] as number;
    // En pantalla (y hacia abajo) el giro horario da productos cruzados positivos.
    if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) <= 1e-6) return false;
    area += ax * by - bx * ay;
  }
  return area / 2 >= 0.02;
}

export function isFullQuad(quad: readonly number[] | null): boolean {
  return quad === null || quad.every((value, index) => value === [0, 0, 1, 0, 1, 1, 0, 1][index]);
}

/** Tamaño del resultado en píxeles del archivo de entrada. */
export function outputSize(source: Size, edit: Pick<PhotoEdit, 'quarterTurns' | 'crop'>): Size {
  const turned = turnedSize(source, edit.quarterTurns);
  return {
    width: Math.max(1, Math.round(edit.crop.width * turned.width)),
    height: Math.max(1, Math.round(edit.crop.height * turned.height)),
  };
}

/** Proporción del resultado sin redondear: la usan las cajas y las vistas. */
export function outputAspect(source: Size, edit: Pick<PhotoEdit, 'quarterTurns' | 'crop'>): number {
  const turned = turnedSize(source, edit.quarterTurns);
  return (edit.crop.width * turned.width) / (edit.crop.height * turned.height);
}

export type Mapper = (x: number, y: number) => [number, number];

/**
 * Del punto (x, y) del resultado, en píxeles de un resultado de `out`, al punto del original
 * en píxeles de `source`. Las coordenadas son continuas: el centro del píxel i es i + 0,5.
 */
export function createMapper(edit: PhotoEdit, source: Size, out: Size): Mapper {
  const turns = ((edit.quarterTurns % 4) + 4) % 4;
  const turned = turnedSize(source, turns);
  const { crop } = edit;
  const homography = edit.perspective && !isFullQuad(edit.perspective) ? squareToQuad(edit.perspective) : null;
  const radians = (edit.straighten * Math.PI) / 180;
  const zoom = straightenZoom(edit.straighten, turned);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const cx = turned.width / 2;
  const cy = turned.height / 2;
  const { width: W, height: H } = source;
  return (x, y) => {
    let a = crop.x + (x / out.width) * crop.width;
    let b = crop.y + (y / out.height) * crop.height;
    if (homography) [a, b] = applyHomography(homography, a, b);
    let X = a * turned.width;
    let Y = b * turned.height;
    if (edit.straighten !== 0) {
      const dx = X - cx;
      const dy = Y - cy;
      X = (cos * dx + sin * dy) / zoom + cx;
      Y = (-sin * dx + cos * dy) / zoom + cy;
    }
    if (edit.flipX) X = turned.width - X;
    if (edit.flipY) Y = turned.height - Y;
    switch (turns) {
      case 1:
        return [Y, H - X];
      case 2:
        return [W - X, H - Y];
      case 3:
        return [W - Y, X];
      default:
        return [X, Y];
    }
  };
}

/** Del punto del resultado en fracciones (0 a 1) al punto del original en fracciones. */
export function outputToSource(edit: PhotoEdit, source: Size, u: number, v: number): [number, number] {
  const [x, y] = createMapper(edit, source, { width: 1, height: 1 })(u, v);
  return [x / source.width, y / source.height];
}

// ---- Cambios de geometría que la persona hace sobre lo que ve ----

function rotateRectCw(rect: CropRect): CropRect {
  return { x: 1 - rect.y - rect.height, y: rect.x, width: rect.height, height: rect.width };
}

function rotateQuadCw(quad: Quad): Quad {
  // Un punto (x, y) pasa a (1 − y, x). La esquina de arriba a la izquierda era la de abajo.
  const point = (index: number): [number, number] => [1 - (quad[index * 2 + 1] as number), quad[index * 2] as number];
  const [tl, tr, br, bl] = [point(3), point(0), point(1), point(2)];
  return [...tl, ...tr, ...br, ...bl] as Quad;
}

function mirrorRect(rect: CropRect, axis: 'x' | 'y'): CropRect {
  return axis === 'x' ? { ...rect, x: 1 - rect.x - rect.width } : { ...rect, y: 1 - rect.y - rect.height };
}

function mirrorQuad(quad: Quad, axis: 'x' | 'y'): Quad {
  const p = (index: number): [number, number] => {
    const x = quad[index * 2] as number;
    const y = quad[index * 2 + 1] as number;
    return axis === 'x' ? [1 - x, y] : [x, 1 - y];
  };
  // El espejo cambia el orden de las esquinas: se reordenan para seguir en sentido horario.
  const [tl, tr, br, bl] = axis === 'x' ? [p(1), p(0), p(3), p(2)] : [p(3), p(2), p(1), p(0)];
  return [...tl, ...tr, ...br, ...bl] as Quad;
}

const ASPECT_SWAP: Record<string, string> = { '4:5': '5:4', '5:4': '4:5', '3:2': '2:3', '2:3': '3:2', '4:3': '3:4', '3:4': '4:3', '16:9': '9:16', '9:16': '16:9' };

/** Gira 90° lo que se ve, recorte y perspectiva incluidos. */
export function rotateEdit(edit: PhotoEdit, direction: 1 | -1): PhotoEdit {
  let next = edit;
  const times = direction === 1 ? 1 : 3;
  for (let i = 0; i < times; i += 1) {
    next = {
      ...next,
      quarterTurns: (next.quarterTurns + 1) % 4,
      // Girar un espejo horizontal equivale a uno vertical: se intercambian.
      flipX: next.flipY,
      flipY: next.flipX,
      crop: rotateRectCw(next.crop),
      perspective: next.perspective ? rotateQuadCw(next.perspective) : null,
    };
  }
  return { ...next, aspect: (ASPECT_SWAP[edit.aspect] as PhotoEdit['aspect'] | undefined) ?? edit.aspect };
}

/** Voltea lo que se ve. Dos volteos iguales dejan la edición como estaba. */
export function flipEdit(edit: PhotoEdit, axis: 'x' | 'y'): PhotoEdit {
  return {
    ...edit,
    flipX: axis === 'x' ? !edit.flipX : edit.flipX,
    flipY: axis === 'y' ? !edit.flipY : edit.flipY,
    straighten: edit.straighten === 0 ? 0 : -edit.straighten,
    crop: mirrorRect(edit.crop, axis),
    perspective: edit.perspective ? mirrorQuad(edit.perspective, axis) : null,
  };
}

// ---- Recorte ----

export function aspectValue(aspect: PhotoEdit['aspect'], originalAspect: number): number | null {
  if (aspect === 'free') return null;
  if (aspect === 'original') return originalAspect;
  const [w, h] = aspect.split(':').map(Number) as [number, number];
  return w / h;
}

/**
 * El mayor recorte centrado con la proporción pedida, en fracciones. `space` es la
 * proporción del espacio donde vive el recorte (ancho entre alto, en píxeles).
 */
export function cropForAspect(current: CropRect, ratio: number, space: number): CropRect {
  // En fracciones, ancho/alto = ratio / space.
  const target = ratio / space;
  let width = current.width;
  let height = width / target;
  if (height > current.height) {
    height = current.height;
    width = height * target;
  }
  if (width > 1) {
    width = 1;
    height = width / target;
  }
  if (height > 1) {
    height = 1;
    width = height * target;
  }
  const cx = current.x + current.width / 2;
  const cy = current.y + current.height / 2;
  return clampCrop({ x: cx - width / 2, y: cy - height / 2, width, height });
}

/** Lleva un recorte dentro de la imagen sin cambiar su tamaño si cabe. */
export function clampCrop(rect: CropRect): CropRect {
  const width = Math.min(1, Math.max(MIN_CROP, rect.width));
  const height = Math.min(1, Math.max(MIN_CROP, rect.height));
  const x = Math.min(1 - width, Math.max(0, rect.x));
  const y = Math.min(1 - height, Math.max(0, rect.y));
  return roundCrop({ x, y, width, height });
}

const CROP_DIGITS = 1e6;

/** Seis decimales bastan y evitan que 0,1 + 0,2 deje un recorte de 1,0000000001. */
export function roundCrop(rect: CropRect): CropRect {
  const r = (value: number) => Math.round(value * CROP_DIGITS) / CROP_DIGITS;
  const full = rect.x <= 0 && rect.y <= 0 && rect.width >= 1 && rect.height >= 1;
  return full ? { ...FULL_CROP } : { x: r(rect.x), y: r(rect.y), width: r(rect.width), height: r(rect.height) };
}
