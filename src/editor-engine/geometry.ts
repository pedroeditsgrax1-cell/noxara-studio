// Traducción entre el modelo y los valores que entiende el lienzo. Sin Fabric ni DOM:
// aquí vive todo lo que se puede probar de la conversión.
import { normalizeAngle, rotatePoint, roundCoord } from '../core/document/bounds';
import { scaleContent } from '../core/document/groups';
import { fontAssetIdFrom, type BaseObject, type DocumentObject, type GradientPaint, type ImageObject, type TextObject } from '../core/document/model';

/** Fabric multiplica la altura de línea por este factor; el modelo no. */
export const TEXT_LINE_FACTOR = 1.13;

/** Colocación de un objeto en el lienzo: el centro, porque se gira a su alrededor. */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  scaleX: number;
  scaleY: number;
}

type Box = Pick<BaseObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>;

export function modelFrame(model: Box): Frame {
  return {
    left: model.x + model.width / 2,
    top: model.y + model.height / 2,
    width: model.width,
    height: model.height,
    angle: model.rotation,
    scaleX: 1,
    scaleY: 1,
  };
}

/**
 * El alto de un texto lo decide el lienzo al medir las líneas. Para que el borde superior
 * se quede donde dice el modelo, el centro baja o sube la mitad de la diferencia, girada.
 */
export function textCenter(model: TextObject, measuredHeight: number): { left: number; top: number } {
  const frame = modelFrame(model);
  const shift = (measuredHeight - model.height) / 2;
  const center = { x: frame.left, y: frame.top };
  const moved = rotatePoint({ x: center.x, y: center.y + shift }, center, model.rotation);
  return { left: moved.x, top: moved.y };
}

/** Lee lo que dejó un gesto. Lo que no es geometría se conserva tal cual en el modelo. */
export function frameToPatch(model: DocumentObject, frame: Frame): Partial<DocumentObject> {
  const scaleX = Math.abs(frame.scaleX);
  const scaleY = Math.abs(frame.scaleY);
  const width = Math.max(1, frame.width * scaleX);
  const height = Math.max(1, frame.height * scaleY);
  const geometry = {
    x: roundCoord(frame.left - width / 2),
    y: roundCoord(frame.top - height / 2),
    width: roundCoord(width),
    height: roundCoord(height),
    rotation: normalizeAngle(frame.angle),
  };
  if (scaleX === 1 && scaleY === 1) return geometry;
  return { ...scaleContent(model, scaleX, scaleY), ...geometry };
}

export function strokeProps(style: { stroke: string | null; strokeWidth: number }): { stroke: string | null; strokeWidth: number } {
  return { stroke: style.stroke, strokeWidth: style.stroke ? style.strokeWidth : 0 };
}

export function cornerRadius(model: { cornerRadius: number; width: number; height: number }): number {
  return Math.min(model.cornerRadius, model.width / 2, model.height / 2);
}

export interface TextStyle {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  underline: boolean;
  fill: string;
  textAlign: TextObject['align'];
  lineHeight: number;
  charSpacing: number;
  stroke: string | null;
  strokeWidth: number;
  paintFirst: 'stroke';
  strokeLineJoin: 'round';
}

/** Si una fuente importada no está, el texto se ve con la de la app y no con la del sistema. */
export function fontStack(family: string): string {
  return fontAssetIdFrom(family) ? `"${family}", "Inter Variable", sans-serif` : family;
}

/** Declaración CSS de una fuente, igual a la que usa el lienzo. */
export function cssFont(model: Pick<TextObject, 'italic' | 'fontWeight' | 'fontSize' | 'fontFamily'>): string {
  const family = fontAssetIdFrom(model.fontFamily) ? fontStack(model.fontFamily) : `"${model.fontFamily}"`;
  return `${model.italic ? 'italic ' : ''}${model.fontWeight} ${model.fontSize}px ${family}`;
}

export function textStyle(model: TextObject): TextStyle {
  return {
    text: model.text,
    fontFamily: fontStack(model.fontFamily),
    fontSize: model.fontSize,
    fontWeight: model.fontWeight,
    fontStyle: model.italic ? 'italic' : 'normal',
    underline: model.underline,
    fill: model.color,
    textAlign: model.align,
    lineHeight: model.lineHeight / TEXT_LINE_FACTOR,
    // Fabric lo mide en milésimas del tamaño de letra; el modelo, en píxeles.
    charSpacing: (model.letterSpacing / model.fontSize) * 1000,
    ...strokeProps(model),
    // El contorno va detrás del relleno: engorda la letra sin comerse su forma.
    paintFirst: 'stroke',
    strokeLineJoin: 'round',
  };
}

/** Cambio que deja una edición de texto. Sin texto nuevo no hay nada que guardar. */
export function textEditPatch(model: TextObject, text: string, frame: Frame): Partial<TextObject> | null {
  if (text === model.text) return null;
  return { ...(frameToPatch(model, frame) as Partial<TextObject>), text };
}

/** Coordenadas de un degradado sobre una caja con el origen en su esquina. */
export function gradientStops(gradient: GradientPaint): { offset: number; color: string }[] {
  return [
    { offset: 0, color: gradient.from },
    { offset: 1, color: gradient.to },
  ];
}

export interface DrawRects {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Qué parte de la imagen va en qué parte de la caja. Con el origen en el centro de la
 * caja. Equivale al `slice` y `meet` del SVG, para que lienzo y miniatura coincidan.
 */
export function imageRects(
  fit: ImageObject['fit'],
  image: { width: number; height: number },
  box: { width: number; height: number },
): DrawRects {
  const scale =
    fit === 'cover'
      ? Math.max(box.width / image.width, box.height / image.height)
      : Math.min(box.width / image.width, box.height / image.height);
  if (fit === 'contain') {
    const dw = image.width * scale;
    const dh = image.height * scale;
    return { sx: 0, sy: 0, sw: image.width, sh: image.height, dx: -dw / 2, dy: -dh / 2, dw, dh };
  }
  const sw = box.width / scale;
  const sh = box.height / scale;
  return {
    sx: (image.width - sw) / 2,
    sy: (image.height - sh) / 2,
    sw,
    sh,
    dx: -box.width / 2,
    dy: -box.height / 2,
    dw: box.width,
    dh: box.height,
  };
}
