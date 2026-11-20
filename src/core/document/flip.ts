// Voltear objetos (mejora, bloque 1; menú del clic derecho). Solo lo que se puede voltear sin
// inventar un campo nuevo en el modelo: fotos (con su edición, no destructiva), dibujos
// vectoriales (sus piezas) y líneas (en horizontal se cambian sus extremos).
import { flipEdit } from '../photo/geometry';
import { isNeutralEdit, neutralEdit } from '../photo/types';
import { normalizeAngle } from './bounds';
import type { DocumentObject, VectorPart } from './model';

export type FlipAxis = 'x' | 'y';

export function canFlip(object: DocumentObject, axis: FlipAxis): boolean {
  if (object.type === 'image' || object.type === 'vector') return true;
  if (object.type === 'frame') return object.src !== null;
  // Una línea horizontal volteada en vertical queda igual; girada, cambia de inclinación.
  if (object.type === 'line') return (axis === 'x' && object.startCap !== object.endCap) || normalizeAngle(object.rotation) % 180 !== 0;
  return false;
}

/** Matriz [a, b, c, d, e, f] reflejada sobre el cuadro de vista del dibujo. */
function flipPart(part: VectorPart, axis: FlipAxis, width: number, height: number): VectorPart {
  const [a, b, c, d, e, f] = part.transform ?? [1, 0, 0, 1, 0, 0];
  const m = (value: number | undefined) => value ?? 0;
  const transform =
    axis === 'x' ? [-m(a), m(b), -m(c), m(d), width - m(e), m(f)] : [m(a), -m(b), m(c), -m(d), m(e), height - m(f)];
  return { ...part, transform };
}

/**
 * El objeto volteado en su sitio (como en un espejo de la página: un objeto girado cambia también
 * el signo de su giro), o `null` si no se puede.
 */
export function flipObject(object: DocumentObject, axis: FlipAxis): DocumentObject | null {
  if (!canFlip(object, axis)) return null;
  const rotation = normalizeAngle(-object.rotation);
  switch (object.type) {
    case 'image':
    case 'frame': {
      const edit = flipEdit(object.edit ?? neutralEdit(), axis);
      return { ...object, rotation, edit: isNeutralEdit(edit) && edit.aspect === 'free' ? null : edit } as DocumentObject;
    }
    case 'vector':
      return { ...object, rotation, parts: object.parts.map((part) => flipPart(part, axis, object.viewWidth, object.viewHeight)) };
    case 'line':
      return axis === 'x' ? { ...object, rotation, startCap: object.endCap, endCap: object.startCap } : { ...object, rotation };
    default:
      return null;
  }
}
