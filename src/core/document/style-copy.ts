// Copiar y pegar estilo (versión 1.2.2): pasa colores, letra, contorno, sombra y transparencia
// de un objeto a otros, sin tocar su contenido ni su posición. Puro: se prueba por separado.
import type { DocumentObject, GradientPaint, Shadow, TextObject } from './model';

/** Lo que se copia. Cada campo es opcional: un objeto solo da lo que tiene. */
export interface CopiedStyle {
  /** Color principal: relleno en formas, color de la letra en textos. */
  color?: string;
  gradient?: GradientPaint | null;
  stroke?: string | null;
  strokeWidth?: number;
  opacity?: number;
  shadow?: Shadow | null;
  cornerRadius?: number;
  text?: Pick<TextObject, 'fontFamily' | 'fontSize' | 'fontWeight' | 'italic' | 'underline' | 'lineHeight' | 'letterSpacing' | 'align'> & {
    box?: TextObject['box'];
  };
}

const SHAPES = new Set(['rect', 'ellipse', 'polygon', 'star']);

export function extractStyle(object: DocumentObject): CopiedStyle | null {
  const base: CopiedStyle = { opacity: object.opacity, shadow: object.shadow };
  switch (object.type) {
    case 'rect':
      return { ...base, color: object.fill, gradient: object.gradient, stroke: object.stroke, strokeWidth: object.strokeWidth, cornerRadius: object.cornerRadius };
    case 'ellipse':
    case 'polygon':
    case 'star':
      return { ...base, color: object.fill, gradient: object.gradient, stroke: object.stroke, strokeWidth: object.strokeWidth };
    case 'text':
      return {
        ...base,
        color: object.color,
        gradient: object.gradient,
        stroke: object.stroke,
        strokeWidth: object.strokeWidth,
        text: {
          fontFamily: object.fontFamily,
          fontSize: object.fontSize,
          fontWeight: object.fontWeight,
          italic: object.italic,
          underline: object.underline,
          lineHeight: object.lineHeight,
          letterSpacing: object.letterSpacing,
          align: object.align,
          box: object.box ?? null,
        },
      };
    case 'line':
      return { ...base, color: object.stroke, strokeWidth: object.strokeWidth };
    case 'frame':
      return { ...base, color: object.fill, stroke: object.stroke, strokeWidth: object.strokeWidth };
    case 'image':
    case 'video':
    case 'vector':
      return base;
    default:
      return null;
  }
}

/** Cambios para que `target` tome el estilo. Devuelve `null` si no hay nada que pasarle. */
export function styleFor(target: DocumentObject, style: CopiedStyle): Partial<DocumentObject> | null {
  const patch: Record<string, unknown> = {};
  if (style.opacity !== undefined) patch.opacity = style.opacity;
  if (style.shadow !== undefined && target.type !== 'group') patch.shadow = style.shadow;
  const stroke = () => {
    if (style.stroke !== undefined) patch.stroke = style.stroke;
    if (style.strokeWidth !== undefined) patch.strokeWidth = style.strokeWidth;
  };
  if (SHAPES.has(target.type)) {
    if (style.color !== undefined) patch.fill = style.color;
    if (style.gradient !== undefined) patch.gradient = style.gradient;
    stroke();
    if (target.type === 'rect' && style.cornerRadius !== undefined) patch.cornerRadius = style.cornerRadius;
  } else if (target.type === 'text') {
    if (style.color !== undefined) patch.color = style.color;
    if (style.gradient !== undefined) patch.gradient = style.gradient;
    stroke();
    if (style.text) {
      const { box, ...rest } = style.text;
      Object.assign(patch, rest);
      if (box !== undefined) patch.box = box;
    }
  } else if (target.type === 'line') {
    if (style.color !== undefined) patch.stroke = style.color;
    if (style.strokeWidth !== undefined && style.strokeWidth > 0) patch.strokeWidth = style.strokeWidth;
  } else if (target.type === 'frame') {
    if (style.color !== undefined) patch.fill = style.color;
    stroke();
  }
  // El trazo de una línea no puede quedar en «sin color».
  if (target.type === 'line' && patch.stroke === null) delete patch.stroke;
  return Object.keys(patch).length > 0 ? (patch as Partial<DocumentObject>) : null;
}
