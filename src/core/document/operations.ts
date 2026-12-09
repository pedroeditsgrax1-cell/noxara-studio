// Operaciones puras sobre una página. Cada una devuelve una página nueva o la misma si
// no hubo cambios, de modo que el estado puede detectar los pasos que no hacen nada.
// Las que trabajan con una selección aceptan hermanos de cualquier nivel: los de la página
// o los hijos de un mismo grupo.
import { alignObjects, distributeObjects, packObjects, type AlignMode, type Axis } from './align';
import { rotatePoint, roundCoord, unionBounds, type Bounds } from './bounds';
import { groupObjects, ungroupObject } from './groups';
import { bringIntoPage } from './measures';
import { pageBoundsOf, positionOffsets, type PagePosition } from './position';
import type { DocumentObject, Page } from './model';
import { ancestorsOf, changeSiblings, findObject, parentOf, refitAncestors, replaceObject, withNewIds } from './tree';

export type ObjectPatch = { id: string; patch: Partial<DocumentObject> };

const GEOMETRY_KEYS = ['x', 'y', 'width', 'height', 'rotation'] as const;

export function patchObjects(page: Page, patches: readonly ObjectPatch[]): Page {
  let objects = page.objects;
  for (const { id, patch } of patches) {
    objects = replaceObject(objects, id, (object) => ({ ...object, ...patch }) as DocumentObject);
    // Mover un hijo puede sacarlo de la caja de su grupo.
    if (parentOf(objects, id) && GEOMETRY_KEYS.some((key) => key in patch)) objects = refitAncestors(objects, id);
  }
  return objects === page.objects ? page : { ...page, objects };
}

export function insertObjects(page: Page, objects: readonly DocumentObject[]): Page {
  return objects.length === 0 ? page : { ...page, objects: [...page.objects, ...objects] };
}

/** Grupo común de unos ids, o `null` si son de primer nivel. */
function commonParent(page: Page, ids: readonly string[]): string | null {
  const [first] = ids;
  return first ? (parentOf(page.objects, first)?.id ?? null) : null;
}

function withoutIds(list: DocumentObject[], gone: ReadonlySet<string>): DocumentObject[] {
  let changed = false;
  const next: DocumentObject[] = [];
  for (const object of list) {
    if (gone.has(object.id)) {
      changed = true;
      continue;
    }
    if (object.type === 'group') {
      const children = withoutIds(object.children, gone);
      if (children !== object.children) {
        changed = true;
        // Un grupo que se queda sin hijos deja de existir.
        if (children.length > 0) next.push({ ...object, children });
        continue;
      }
    }
    next.push(object);
  }
  return changed ? next : list;
}

export function removeObjects(page: Page, ids: readonly string[]): Page {
  const parents = ids.flatMap((id) => parentOf(page.objects, id)?.id ?? []);
  let objects = withoutIds(page.objects, new Set(ids));
  if (objects === page.objects) return page;
  for (const parent of parents) objects = refitAncestors(objects, parent);
  return { ...page, objects };
}

function moveBy(objects: readonly DocumentObject[], offsets: readonly { id: string; dx: number; dy: number }[]): ObjectPatch[] {
  const patches: ObjectPatch[] = [];
  for (const { id, dx, dy } of offsets) {
    const object = findObject(objects, id);
    if (!object || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) continue;
    patches.push({ id, patch: { x: roundCoord(object.x + dx), y: roundCoord(object.y + dy) } });
  }
  return patches;
}

export function nudgeObjects(page: Page, ids: readonly string[], dx: number, dy: number): Page {
  return patchObjects(page, moveBy(page.objects, ids.map((id) => ({ id, dx, dy }))));
}

/** Los elegidos que comparten nivel, en el orden de esa lista. */
function pick(page: Page, ids: readonly string[]): DocumentObject[] {
  const wanted = new Set(ids);
  const parentId = commonParent(page, ids);
  const parent = parentId ? findObject(page.objects, parentId) : null;
  const list = parent?.type === 'group' ? parent.children : page.objects;
  return list.filter((object) => wanted.has(object.id));
}

export function alignInPage(page: Page, ids: readonly string[], mode: AlignMode, size: { width: number; height: number }): Page {
  const objects = pick(page, ids);
  return patchObjects(page, moveBy(objects, alignObjects(objects, mode, size)));
}

/** Lleva lo elegido (como bloque) a un sitio de la página, con margen. Un solo cambio. */
export function positionInPage(page: Page, ids: readonly string[], position: PagePosition, size: { width: number; height: number }, margin = 0): Page {
  const objects = pick(page, ids);
  return patchObjects(page, moveBy(page.objects, positionOffsets(page.objects, objects.map((object) => object.id), position, size, margin)));
}

/**
 * «Traer a la página» (mejora, bloque 4): lo elegido, como bloque, vuelve dentro de la página. Si
 * es más grande que ella, se achica proporcionalmente (solo los de primer nivel; un hijo de grupo
 * solo se mueve). Un solo cambio; la misma página si ya estaba dentro.
 */
export function bringIntoPageOp(page: Page, ids: readonly string[], size: { width: number; height: number }): Page {
  const objects = pick(page, ids);
  const boxes = objects.map((object) => pageBoundsOf(page.objects, object.id)).filter((box): box is Bounds => box !== null);
  const union = unionBounds(boxes);
  if (!union) return page;
  const nested = commonParent(page, ids) !== null;
  const move = bringIntoPage(union, size);
  const scale = nested ? 1 : move.scale;
  const shift = nested && move.scale !== 1 ? { dx: size.width / 2 - (union.left + union.right) / 2, dy: size.height / 2 - (union.top + union.bottom) / 2 } : move;
  if (scale === 1) {
    const rotation = ancestorsOf(page.objects, objects[0]?.id ?? '').reduce((sum, group) => sum + group.rotation, 0);
    const local = rotatePoint({ x: shift.dx, y: shift.dy }, { x: 0, y: 0 }, -rotation);
    return patchObjects(page, moveBy(page.objects, objects.map((object) => ({ id: object.id, dx: local.x, dy: local.y }))));
  }
  const cx = (union.left + union.right) / 2;
  const cy = (union.top + union.bottom) / 2;
  const patches: ObjectPatch[] = objects.map((object) => {
    const ox = object.x + object.width / 2;
    const oy = object.y + object.height / 2;
    const width = object.width * scale;
    const height = object.height * scale;
    const nx = size.width / 2 + (ox - cx) * scale;
    const ny = size.height / 2 + (oy - cy) * scale;
    const patch: Partial<DocumentObject> = { x: roundCoord(nx - width / 2), y: roundCoord(ny - height / 2), width: roundCoord(width), height: roundCoord(height) };
    if (object.type === 'text') Object.assign(patch, { fontSize: Math.max(1, roundCoord(object.fontSize * scale)), strokeWidth: roundCoord(object.strokeWidth * scale) });
    return { id: object.id, patch };
  });
  return patchObjects(page, patches);
}

export function distributeInPage(page: Page, ids: readonly string[], axis: Axis): Page {
  const objects = pick(page, ids);
  return patchObjects(page, moveBy(objects, distributeObjects(objects, axis)));
}

/** Junta las piezas en filas, pegadas, sin huecos. */
export function packInPage(page: Page, ids: readonly string[]): Page {
  const objects = pick(page, ids);
  return patchObjects(page, moveBy(objects, packObjects(objects)));
}

/** Copias justo encima de cada original, desplazadas. */
export function duplicateObjects(page: Page, ids: readonly string[], offset: number): { page: Page; ids: string[] } {
  const copies = pick(page, ids).map((object) => ({
    ...withNewIds(object),
    x: object.x + offset,
    y: object.y + offset,
    locked: false,
  }));
  const objects = changeSiblings(page.objects, commonParent(page, ids), (list) => [...list, ...copies]);
  return { page: copies.length === 0 ? page : { ...page, objects }, ids: copies.map((copy) => copy.id) };
}

export type LayerMove = 'forward' | 'backward' | 'front' | 'back';

function reorderList(list: DocumentObject[], ids: readonly string[], move: LayerMove): DocumentObject[] {
  const selected = new Set(ids);
  const objects = [...list];
  if (move === 'front' || move === 'back') {
    const chosen = objects.filter((object) => selected.has(object.id));
    const others = objects.filter((object) => !selected.has(object.id));
    const next = move === 'front' ? [...others, ...chosen] : [...chosen, ...others];
    return next.every((object, index) => object === list[index]) ? list : next;
  }
  const step = move === 'forward' ? 1 : -1;
  const from = move === 'forward' ? objects.length - 2 : 1;
  const stop = move === 'forward' ? -1 : objects.length;
  let changed = false;
  for (let index = from; index !== stop; index -= step) {
    const current = objects[index];
    const neighbour = objects[index + step];
    if (!current || !neighbour || !selected.has(current.id) || selected.has(neighbour.id)) continue;
    objects[index] = neighbour;
    objects[index + step] = current;
    changed = true;
  }
  return changed ? objects : list;
}

/** Cambia el orden de capas. Varios seleccionados se mueven como bloque, sin saltarse entre sí. */
export function reorderObjects(page: Page, ids: readonly string[], move: LayerMove): Page {
  const objects = changeSiblings(page.objects, commonParent(page, ids), (list) => reorderList(list, ids, move));
  return objects === page.objects ? page : { ...page, objects };
}

/** Lleva un objeto a una posición concreta de su lista (arrastrar en el panel de capas). */
export function moveObjectTo(page: Page, id: string, index: number): Page {
  const objects = changeSiblings(page.objects, commonParent(page, [id]), (list) => {
    const from = list.findIndex((object) => object.id === id);
    const object = list[from];
    if (!object) return list;
    const target = Math.max(0, Math.min(list.length - 1, index));
    if (target === from) return list;
    const next = list.filter((item) => item.id !== id);
    next.splice(target, 0, object);
    return next;
  });
  return objects === page.objects ? page : { ...page, objects };
}

/** Agrupa en la posición del objeto superior. Hacen falta al menos dos del mismo nivel. */
export function groupInPage(page: Page, ids: readonly string[], name: string): { page: Page; id: string | null } {
  const objects = pick(page, ids);
  const group = objects.length >= 2 ? groupObjects(objects, name) : null;
  if (!group) return { page, id: null };
  const last = objects[objects.length - 1];
  const chosen = new Set(objects.map((object) => object.id));
  const next = changeSiblings(page.objects, commonParent(page, ids), (list) => {
    const rebuilt: DocumentObject[] = [];
    for (const object of list) {
      if (object === last) rebuilt.push(group);
      else if (!chosen.has(object.id)) rebuilt.push(object);
    }
    return rebuilt;
  });
  return { page: { ...page, objects: next }, id: group.id };
}

/** Sustituye cada grupo por sus hijos en el mismo lugar del orden de capas. */
export function ungroupInPage(page: Page, ids: readonly string[]): { page: Page; ids: string[] } {
  const chosen = new Set(ids);
  const released: string[] = [];
  const next = changeSiblings(page.objects, commonParent(page, ids), (list) => {
    const rebuilt: DocumentObject[] = [];
    for (const object of list) {
      if (object.type === 'group' && chosen.has(object.id)) {
        const children = ungroupObject(object);
        rebuilt.push(...children);
        released.push(...children.map((child) => child.id));
      } else {
        rebuilt.push(object);
      }
    }
    return released.length === 0 ? list : rebuilt;
  });
  return released.length === 0 ? { page, ids: [] } : { page: { ...page, objects: next }, ids: released };
}
