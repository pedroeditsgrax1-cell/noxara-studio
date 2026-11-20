// Del catálogo al modelo: una semilla describe el elemento y aquí se le da caja. Sin datos
// pesados, para que insertar no obligue a cargar el catálogo entero.
import { DESIGN_DEFAULTS } from '../document/defaults';
import type {
  BaseObject,
  DocumentObject,
  FrameShape,
  LineCap,
  LineDash,
  VectorPart,
} from '../document/model';

export type ElementSeed =
  | { type: 'rect'; cornerRadius: number }
  | { type: 'ellipse' }
  | { type: 'polygon'; sides: number }
  | { type: 'star'; points: number; innerRatio: number }
  | { type: 'line'; dash: LineDash; startCap: LineCap; endCap: LineCap }
  | { type: 'vector'; viewWidth: number; viewHeight: number; parts: VectorPart[] }
  | { type: 'frame'; shape: FrameShape };

const SHAPE_STYLE = { fill: DESIGN_DEFAULTS.violet, stroke: null, strokeWidth: 0, gradient: null };
const MIN_LINE_HEIGHT = 32;

/** Proporción ancho entre alto con la que nace cada elemento. */
export function seedAspect(seed: ElementSeed): number {
  if (seed.type === 'vector') return seed.viewWidth / seed.viewHeight;
  return seed.type === 'line' ? 4 : 1;
}

export function objectFromSeed(seed: ElementSeed, base: BaseObject): DocumentObject {
  switch (seed.type) {
    case 'rect':
      return { ...base, ...SHAPE_STYLE, type: 'rect', cornerRadius: seed.cornerRadius };
    case 'ellipse':
      return { ...base, ...SHAPE_STYLE, fill: DESIGN_DEFAULTS.violetLight, type: 'ellipse' };
    case 'polygon':
      return { ...base, ...SHAPE_STYLE, type: 'polygon', sides: seed.sides };
    case 'star':
      return { ...base, ...SHAPE_STYLE, type: 'star', points: seed.points, innerRatio: seed.innerRatio };
    case 'line': {
      const strokeWidth = Math.max(2, Math.round(base.width / 60));
      const height = Math.max(MIN_LINE_HEIGHT, strokeWidth * 5);
      return {
        ...base,
        y: base.y + (base.height - height) / 2,
        height,
        type: 'line',
        stroke: DESIGN_DEFAULTS.ink,
        strokeWidth,
        dash: seed.dash,
        startCap: seed.startCap,
        endCap: seed.endCap,
      };
    }
    case 'vector':
      return { ...base, type: 'vector', viewWidth: seed.viewWidth, viewHeight: seed.viewHeight, parts: seed.parts };
    case 'frame':
      return {
        ...base,
        type: 'frame',
        shape: seed.shape,
        src: null,
        fit: 'cover',
        fill: DESIGN_DEFAULTS.frameFill,
        stroke: null,
        strokeWidth: 0,
      };
  }
}
