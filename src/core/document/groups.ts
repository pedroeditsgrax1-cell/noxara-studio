// Agrupar, desagrupar y escalar contenido. Matemática pura sobre el modelo.
import { newId } from '../ids';
import { normalizeAngle, objectBounds, rotatePoint, roundCoord, unionBounds } from './bounds';
import type { DocumentObject, GroupObject, Shadow } from './model';

/** Crea un grupo sin girar que envuelve a los objetos, conservando su apariencia. */
export function groupObjects(objects: readonly DocumentObject[], name: string): GroupObject | null {
  const box = unionBounds(objects.map(objectBounds));
  if (!box) return null;
  return {
    id: newId(),
    type: 'group',
    name,
    x: roundCoord(box.left),
    y: roundCoord(box.top),
    width: roundCoord(box.right - box.left),
    height: roundCoord(box.bottom - box.top),
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    children: objects.map((object) => ({
      ...object,
      x: roundCoord(object.x - box.left),
      y: roundCoord(object.y - box.top),
    })),
  };
}

/** Devuelve los hijos con su lugar real en la página, heredando lo que aporta el grupo. */
export function ungroupObject(group: GroupObject): DocumentObject[] {
  const groupCenter = { x: group.x + group.width / 2, y: group.y + group.height / 2 };
  return group.children.map((child) => {
    const localCenter = {
      x: group.x + child.x + child.width / 2,
      y: group.y + child.y + child.height / 2,
    };
    const center = rotatePoint(localCenter, groupCenter, group.rotation);
    return {
      ...child,
      x: roundCoord(center.x - child.width / 2),
      y: roundCoord(center.y - child.height / 2),
      rotation: normalizeAngle(child.rotation + group.rotation),
      opacity: Math.round(child.opacity * group.opacity * 1000) / 1000,
      visible: child.visible && group.visible,
      locked: child.locked || group.locked,
    };
  });
}

/**
 * Tras cambiar un hijo, ajusta la caja del grupo a sus hijos sin mover nada en la página.
 * El grupo gira alrededor del centro de su caja, así que el centro nuevo también se gira.
 */
export function refitGroup(group: GroupObject): GroupObject {
  const box = unionBounds(group.children.map(objectBounds));
  if (!box) return group;
  const width = roundCoord(box.right - box.left);
  const height = roundCoord(box.bottom - box.top);
  if (Math.abs(box.left) < 1e-3 && Math.abs(box.top) < 1e-3 && width === group.width && height === group.height) return group;
  const center = { x: group.x + group.width / 2, y: group.y + group.height / 2 };
  const moved = rotatePoint(
    { x: group.x + (box.left + box.right) / 2, y: group.y + (box.top + box.bottom) / 2 },
    center,
    group.rotation,
  );
  return {
    ...group,
    x: roundCoord(moved.x - width / 2),
    y: roundCoord(moved.y - height / 2),
    width,
    height,
    children: group.children.map((child) => ({
      ...child,
      x: roundCoord(child.x - box.left),
      y: roundCoord(child.y - box.top),
    })),
  };
}

function scaledShadow(shadow: Shadow | null, uniform: number): Shadow | null {
  if (!shadow) return null;
  return {
    ...shadow,
    blur: roundCoord(shadow.blur * uniform),
    offsetX: roundCoord(shadow.offsetX * uniform),
    offsetY: roundCoord(shadow.offsetY * uniform),
  };
}

/** Escala lo que no es geometría: esquinas, letra y, en grupos, los hijos. */
export function scaleContent<T extends DocumentObject>(object: T, scaleX: number, scaleY: number): T {
  const uniform = Math.min(scaleX, scaleY);
  switch (object.type) {
    case 'rect':
      return { ...object, cornerRadius: roundCoord(object.cornerRadius * uniform) };
    case 'text':
      return {
        ...object,
        fontSize: Math.max(1, roundCoord(object.fontSize * uniform)),
        letterSpacing: roundCoord(object.letterSpacing * uniform),
        strokeWidth: roundCoord(object.strokeWidth * uniform),
        shadow: scaledShadow(object.shadow, uniform),
      };
    case 'group':
      return {
        ...object,
        children: object.children.map((child) => ({
          ...scaleContent(child, scaleX, scaleY),
          x: roundCoord(child.x * scaleX),
          y: roundCoord(child.y * scaleY),
          width: roundCoord(child.width * scaleX),
          height: roundCoord(child.height * scaleY),
          ...scaledStroke(child, uniform),
        })),
      };
    default:
      return object;
  }
}

/** Dentro de un grupo el contorno crece con el grupo: se ve igual antes y después de soltar. */
function scaledStroke(child: DocumentObject, uniform: number): { strokeWidth?: number; shadow?: Shadow | null } {
  const shadow = child.type === 'text' ? {} : { shadow: scaledShadow(child.shadow, uniform) };
  if (child.type === 'text' || child.type === 'image' || child.type === 'video' || child.type === 'vector' || child.type === 'group') return shadow;
  return { ...shadow, strokeWidth: roundCoord(child.strokeWidth * uniform) };
}
