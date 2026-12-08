// Soltar una foto sobre una figura (versión 1.2.2), como en otros editores: un círculo, cuadrado,
// estrella o hexágono se vuelve un marco con esa forma y la foto lo llena sola. Puro.
import type { DocumentObject, FrameObject, FrameShape } from './model';

/** La forma de marco que corresponde a una figura, o `null` si esa figura no puede ser marco. */
export function frameShapeFor(object: DocumentObject): FrameShape | null {
  switch (object.type) {
    case 'ellipse':
      return 'circle';
    case 'rect':
      return object.cornerRadius > Math.min(object.width, object.height) * 0.04 ? 'rounded' : 'square';
    case 'star':
      return object.points === 5 ? 'star' : null;
    case 'polygon':
      return object.sides === 6 ? 'hexagon' : null;
    default:
      return null;
  }
}

/** La figura convertida en marco con la foto: mismo lugar, tamaño, giro, borde y nombre. */
export function shapeToFrame(object: DocumentObject, src: string): FrameObject | null {
  const shape = frameShapeFor(object);
  if (!shape) return null;
  // Lo común (lugar, giro, sombra, animación…) se queda; lo propio de la figura se va.
  const { fill, stroke, strokeWidth, ...rest } = object as Extract<DocumentObject, { type: 'rect' | 'ellipse' | 'star' | 'polygon' }>;
  const base = { ...rest } as Record<string, unknown>;
  for (const field of ['type', 'gradient', 'cornerRadius', 'sides', 'points', 'innerRatio']) delete base[field];
  return { ...(base as Omit<FrameObject, 'type'>), type: 'frame', shape, src, fit: 'cover', fill, stroke, strokeWidth, edit: null } as FrameObject;
}
