// Utilidades sobre el árbol de objetos de una página. Nunca mutan la entrada:
// lo que no cambia se comparte, y así el historial cuesta muy poca memoria.
import { newId } from '../ids';
import { refitGroup } from './groups';
import { walkObjects, type DocumentObject, type GroupObject } from './model';

export function findObject(objects: readonly DocumentObject[], id: string): DocumentObject | undefined {
  for (const object of objects) {
    if (object.id === id) return object;
    if (object.type === 'group') {
      const found = findObject(object.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

/** Id del objeto de primer nivel que contiene a `id` (él mismo si ya es de primer nivel). */
export function topLevelIdOf(objects: readonly DocumentObject[], id: string): string | undefined {
  return objects.find((object) => object.id === id || (object.type === 'group' && findObject(object.children, id)))?.id;
}

/** Grupos que contienen a `id`, del más externo al más interno. Vacío si es de primer nivel. */
export function ancestorsOf(objects: readonly DocumentObject[], id: string): GroupObject[] {
  for (const object of objects) {
    if (object.type !== 'group') continue;
    if (object.children.some((child) => child.id === id)) return [object];
    const inner = ancestorsOf(object.children, id);
    if (inner.length > 0) return [object, ...inner];
  }
  return [];
}

/** Grupo directo de `id`, o `null` si es de primer nivel o no existe. */
export function parentOf(objects: readonly DocumentObject[], id: string): GroupObject | null {
  return ancestorsOf(objects, id).at(-1) ?? null;
}

/** Bloqueado él o alguno de sus grupos. */
export function isLockedInTree(objects: readonly DocumentObject[], id: string): boolean {
  if (findObject(objects, id)?.locked) return true;
  return ancestorsOf(objects, id).some((group) => group.locked);
}

/** Sustituye un objeto en cualquier nivel del árbol. */
export function replaceObject(
  objects: DocumentObject[],
  id: string,
  change: (object: DocumentObject) => DocumentObject,
): DocumentObject[] {
  let touched = false;
  const next = objects.map((object) => {
    if (object.id === id) {
      touched = true;
      return change(object);
    }
    if (object.type === 'group') {
      const children = replaceObject(object.children, id, change);
      if (children !== object.children) {
        touched = true;
        return { ...object, children };
      }
    }
    return object;
  });
  return touched ? next : objects;
}

/** Cambia una lista de hermanos: la de primer nivel o la de un grupo, que se reajusta. */
export function changeSiblings(
  objects: DocumentObject[],
  parentId: string | null,
  change: (list: DocumentObject[]) => DocumentObject[],
): DocumentObject[] {
  if (parentId === null) return change(objects);
  const parent = findObject(objects, parentId);
  if (parent?.type !== 'group') return objects;
  const children = change(parent.children);
  if (children === parent.children) return objects;
  return refitAncestors(
    replaceObject(objects, parentId, (group) => ({ ...(group as GroupObject), children })),
    parentId,
  );
}

/** Reajusta la caja de `id`, si es un grupo, y la de los grupos que lo contienen. */
export function refitAncestors(objects: DocumentObject[], id: string): DocumentObject[] {
  const chain = ancestorsOf(objects, id).map((group) => group.id).reverse();
  let current = objects;
  for (const groupId of [id, ...chain]) {
    current = replaceObject(current, groupId, (object) => (object.type === 'group' ? refitGroup(object) : object));
  }
  return current;
}

export function countObjects(objects: readonly DocumentObject[]): number {
  let count = 0;
  walkObjects(objects, () => {
    count += 1;
  });
  return count;
}

/** Copia con ids nuevos en el objeto y en todos sus hijos. */
export function withNewIds<T extends DocumentObject>(object: T): T {
  const copy = { ...object, id: newId() };
  if (copy.type === 'group') copy.children = copy.children.map(withNewIds);
  return copy;
}
