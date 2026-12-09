// Voltear objetos (mejora, bloque 1; menú del clic derecho). Solo lo que se puede voltear sin
// inventar un campo nuevo en el modelo: fotos (con su edición, no destructiva), dibujos
// vectoriales (sus piezas) y líneas (en horizontal se cambian sus extremos). Desde 1.2.3 también
// grupos (sus piezas cambian de lado dentro del mismo cuadro) y figuras giradas o con punta.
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
  if (object.type === 'group') return object.children.length > 0;
  // Figuras simétricas: solo cambia algo si están giradas (o, con punta, al voltear en vertical).
  if (object.type === 'rect' || object.type === 'ellipse') return normalizeAngle(object.rotation) % 90 !== 0;
  if (object.type === 'polygon' || object.type === 'star') return axis === 'y' || normalizeAngle(object.rotation) % 180 !== 0;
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
    case 'rect':
    case 'ellipse':
      return { ...object, rotation };
    // La punta mira hacia arriba: en vertical, reflejar es girar media vuelta.
    case 'polygon':
    case 'star':
      return { ...object, rotation: axis === 'y' ? normalizeAngle(180 - object.rotation) : rotation };
    case 'group':
      return {
        ...object,
        rotation,
        children: object.children.map((child) => {
          // Cada pieza pasa al otro lado del mismo cuadro; un texto se mueve pero sigue legible.
          const moved =
            axis === 'x' ? { ...child, x: object.width - child.x - child.width } : { ...child, y: object.height - child.y - child.height };
          return flipObject(moved, axis) ?? ({ ...moved, rotation: normalizeAngle(-child.rotation) } as DocumentObject);
        }),
      };
    default:
      return null;
  }
}
