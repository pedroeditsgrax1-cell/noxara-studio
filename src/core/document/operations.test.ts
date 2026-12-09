import { describe, expect, it } from 'vitest';
import { alignObjects, distributeObjects, packObjects } from './align';
import { objectBounds } from './bounds';
import { groupObjects, refitGroup, scaleContent, ungroupObject } from './groups';
import type { DocumentObject, GroupObject, Page, RectObject, TextObject } from './model';
import {
  alignInPage,
  distributeInPage,
  duplicateObjects,
  groupInPage,
  moveObjectTo,
  nudgeObjects,
  patchObjects,
  removeObjects,
  reorderObjects,
  ungroupInPage,
} from './operations';
import { findObject, isLockedInTree, replaceObject, topLevelIdOf } from './tree';

function rect(id: string, x: number, y: number, width = 100, height = 100, rotation = 0): RectObject {
  return {
    id,
    type: 'rect',
    name: id,
    x,
    y,
    width,
    height,
    rotation,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fill: '#000000',
    stroke: null,
    strokeWidth: 0,
    cornerRadius: 0,
    gradient: null,
  };
}

function pageOf(...objects: DocumentObject[]): Page {
  return { id: 'p', name: 'P', background: { type: 'solid', color: '#FFFFFF' }, objects, guides: [], transition: { type: 'none', duration: 600 }, notes: '' };
}

const PAGE = { width: 1000, height: 800 };
const ids = (page: Page) => page.objects.map((object) => object.id);

describe('alinear', () => {
  it('con un objeto alinea respecto al lienzo', () => {
    const [left] = alignObjects([rect('a', 50, 60)], 'left', PAGE);
    expect(left).toMatchObject({ dx: -50, dy: 0 });
    const [right] = alignObjects([rect('a', 50, 60)], 'right', PAGE);
    expect(right?.dx).toBe(850);
    const [center] = alignObjects([rect('a', 50, 60)], 'center-y', PAGE);
    expect(center?.dy).toBe(290);
  });

  it('con varios alinea entre ellos, sin mirar el lienzo', () => {
    const offsets = alignObjects([rect('a', 100, 0), rect('b', 300, 0, 50, 50)], 'right', PAGE);
    expect(offsets).toEqual([
      { id: 'a', dx: 150, dy: 0 },
      { id: 'b', dx: 0, dy: 0 },
    ]);
    expect(alignObjects([rect('a', 0, 0), rect('b', 200, 100)], 'center-y', PAGE)).toEqual([
      { id: 'a', dx: 0, dy: 50 },
      { id: 'b', dx: 0, dy: -50 },
    ]);
  });

  it('usa la caja real de un objeto girado', () => {
    const turned = rect('a', 100, 100, 100, 100, 45);
    const box = objectBounds(turned);
    expect(box.left).toBeCloseTo(150 - Math.SQRT2 * 50);
    const [offset] = alignObjects([turned], 'left', PAGE);
    expect(offset?.dx).toBeCloseTo(-box.left);
  });

  it('aplica el resultado sobre la página y no crea cambios vacíos', () => {
    const page = pageOf(rect('a', 0, 0), rect('b', 300, 40));
    const moved = alignInPage(page, ['a', 'b'], 'top', PAGE);
    expect(moved.objects.map((object) => object.y)).toEqual([0, 0]);
    expect(alignInPage(moved, ['a', 'b'], 'top', PAGE)).toBe(moved);
  });
});

describe('distribuir', () => {
  it('deja huecos iguales y no mueve los extremos', () => {
    const offsets = distributeObjects([rect('a', 0, 0), rect('b', 130, 0), rect('c', 400, 0)], 'x');
    expect(offsets.find((item) => item.id === 'a')?.dx).toBe(0);
    expect(offsets.find((item) => item.id === 'c')?.dx).toBe(0);
    expect(offsets.find((item) => item.id === 'b')?.dx).toBe(70);
  });

  it('funciona con tamaños distintos, en vertical y en cualquier orden', () => {
    const page = pageOf(rect('c', 0, 500, 100, 100), rect('a', 0, 0, 100, 50), rect('b', 0, 60, 100, 200));
    const result = distributeInPage(page, ['a', 'b', 'c'], 'y');
    const [c, a, b] = result.objects as [RectObject, RectObject, RectObject];
    const firstGap = b.y - (a.y + a.height);
    const secondGap = c.y - (b.y + b.height);
    expect(firstGap).toBeCloseTo(secondGap);
  });

  it('necesita tres objetos', () => {
    expect(distributeObjects([rect('a', 0, 0), rect('b', 10, 0)], 'x')).toEqual([]);
  });
});

describe('juntar piezas', () => {
  const at = (offsets: ReturnType<typeof packObjects>, id: string, object: RectObject) => {
    const offset = offsets.find((item) => item.id === id);
    return { x: object.x + (offset?.dx ?? 0), y: object.y + (offset?.dy ?? 0) };
  };

  it('pega las piezas de una fila sin huecos, desde la primera', () => {
    const a = rect('a', 50, 40);
    const b = rect('b', 170, 45);
    const c = rect('c', 300, 38);
    const offsets = packObjects([c, a, b]);
    expect(at(offsets, 'a', a)).toEqual({ x: 50, y: 38 });
    expect(at(offsets, 'b', b)).toEqual({ x: 150, y: 38 });
    expect(at(offsets, 'c', c)).toEqual({ x: 250, y: 38 });
  });

  it('arma varias filas, cada una pegada a la de arriba', () => {
    const a = rect('a', 0, 0, 100, 150);
    const b = rect('b', 120, 10, 100, 150);
    const c = rect('c', 5, 200, 100, 150);
    const d = rect('d', 130, 210, 100, 150);
    const offsets = packObjects([a, b, c, d]);
    expect(at(offsets, 'b', b)).toEqual({ x: 100, y: 0 });
    expect(at(offsets, 'c', c)).toEqual({ x: 0, y: 150 });
    expect(at(offsets, 'd', d)).toEqual({ x: 100, y: 150 });
  });

  it('necesita dos piezas', () => {
    expect(packObjects([rect('a', 0, 0)])).toEqual([]);
  });
});

describe('grupos', () => {
  const children = () => [rect('a', 100, 100), rect('b', 300, 200, 50, 50, 30)];

  it('crea una caja que envuelve y coordenadas locales', () => {
    const group = groupObjects(children(), 'Grupo') as GroupObject;
    expect(group.x).toBe(100);
    expect(group.y).toBe(100);
    expect(group.children[0]).toMatchObject({ x: 0, y: 0 });
    expect(group.children[1]?.x).toBeCloseTo(200);
  });

  it('desagrupar devuelve exactamente lo agrupado', () => {
    const group = groupObjects(children(), 'Grupo') as GroupObject;
    const [a, b] = ungroupObject(group);
    expect(a).toMatchObject({ x: 100, y: 100, rotation: 0 });
    expect(b).toMatchObject({ x: 300, y: 200, rotation: 30 });
  });

  it('al desagrupar aplica el giro, la opacidad y los estados del grupo', () => {
    const group: GroupObject = {
      ...(groupObjects([rect('a', 0, 0), rect('b', 100, 0)], 'G') as GroupObject),
      rotation: 90,
      opacity: 0.5,
      locked: true,
    };
    // Caja de 200 × 100 centrada en (100, 50). Girada 90°, el hijo izquierdo queda arriba.
    const [left] = ungroupObject(group);
    expect(left?.rotation).toBe(90);
    expect(left?.x).toBeCloseTo(50);
    expect(left?.y).toBeCloseTo(-50);
    expect(left?.opacity).toBe(0.5);
    expect(left?.locked).toBe(true);
  });

  it('un hijo oculto sigue oculto y un grupo oculto oculta a sus hijos', () => {
    const base = groupObjects([{ ...rect('a', 0, 0), visible: false }, rect('b', 10, 0)], 'G') as GroupObject;
    expect(ungroupObject(base).map((child) => child.visible)).toEqual([false, true]);
    expect(ungroupObject({ ...base, visible: false }).map((child) => child.visible)).toEqual([false, false]);
  });

  it('escalar un grupo escala hijos, letra, esquinas y contornos', () => {
    const text: TextObject = {
      ...rect('t', 10, 20),
      type: 'text',
      text: 'Hola',
      fontFamily: 'Inter Variable',
      fontSize: 40,
      fontWeight: 400,
      italic: false,
      color: '#000000',
      align: 'left',
      lineHeight: 1.2,
      letterSpacing: 2,
      underline: false,
      curve: 0,
    } as TextObject;
    const box = { ...rect('r', 0, 0), cornerRadius: 10, stroke: '#000000', strokeWidth: 4 };
    const group = groupObjects([box, text], 'G') as GroupObject;
    const scaled = scaleContent(group, 2, 2);
    const [outBox, outText] = scaled.children as [RectObject, TextObject];
    expect(outBox).toMatchObject({ width: 200, cornerRadius: 20, strokeWidth: 8 });
    expect(outText).toMatchObject({ x: 20, y: 40, width: 200, fontSize: 80, letterSpacing: 4 });
  });

  it('agrupa en la posición del objeto superior', () => {
    const page = pageOf(rect('a', 0, 0), rect('b', 0, 0), rect('c', 0, 0), rect('d', 0, 0));
    const { page: next, id } = groupInPage(page, ['a', 'c'], 'G');
    expect(ids(next)).toEqual(['b', id, 'd']);
  });

  it('no agrupa un solo objeto', () => {
    const page = pageOf(rect('a', 0, 0));
    expect(groupInPage(page, ['a'], 'G').page).toBe(page);
  });

  it('desagrupa en el mismo lugar del orden', () => {
    const page = pageOf(rect('a', 0, 0), rect('b', 0, 0), rect('c', 0, 0));
    const { page: grouped, id } = groupInPage(page, ['a', 'b'], 'G');
    const { page: back, ids: released } = ungroupInPage(grouped, [id as string]);
    expect(ids(back)).toEqual(['a', 'b', 'c']);
    expect(released).toEqual(['a', 'b']);
  });
});

describe('orden de capas', () => {
  const page = () => pageOf(rect('a', 0, 0), rect('b', 0, 0), rect('c', 0, 0), rect('d', 0, 0));

  it('sube y baja una capa', () => {
    expect(ids(reorderObjects(page(), ['b'], 'forward'))).toEqual(['a', 'c', 'b', 'd']);
    expect(ids(reorderObjects(page(), ['b'], 'backward'))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('lleva al frente y al fondo conservando el orden relativo', () => {
    expect(ids(reorderObjects(page(), ['a', 'c'], 'front'))).toEqual(['b', 'd', 'a', 'c']);
    expect(ids(reorderObjects(page(), ['b', 'd'], 'back'))).toEqual(['b', 'd', 'a', 'c']);
  });

  it('varios seleccionados se mueven como bloque', () => {
    expect(ids(reorderObjects(page(), ['b', 'c'], 'forward'))).toEqual(['a', 'd', 'b', 'c']);
    expect(ids(reorderObjects(page(), ['b', 'c'], 'backward'))).toEqual(['b', 'c', 'a', 'd']);
  });

  it('no hace nada si ya está en el extremo', () => {
    const start = page();
    expect(reorderObjects(start, ['d'], 'forward')).toBe(start);
    expect(reorderObjects(start, ['a'], 'backward')).toBe(start);
    expect(reorderObjects(start, ['d'], 'front')).toBe(start);
  });

  it('mueve a una posición concreta', () => {
    expect(ids(moveObjectTo(page(), 'a', 2))).toEqual(['b', 'c', 'a', 'd']);
    expect(ids(moveObjectTo(page(), 'd', 0))).toEqual(['d', 'a', 'b', 'c']);
    const start = page();
    expect(moveObjectTo(start, 'b', 1)).toBe(start);
  });
});

describe('edición de objetos', () => {
  it('parchea también dentro de grupos y comparte lo que no cambia', () => {
    const group = groupObjects([rect('a', 0, 0), rect('b', 10, 0)], 'G') as GroupObject;
    const other = rect('c', 0, 0);
    const page = pageOf(group, other);
    const next = patchObjects(page, [{ id: 'b', patch: { name: 'nuevo' } }]);
    expect(findObject(next.objects, 'b')?.name).toBe('nuevo');
    expect(next.objects[1]).toBe(other);
    expect(topLevelIdOf(next.objects, 'b')).toBe(group.id);
  });

  it('no crea una página nueva si el objeto no existe', () => {
    const page = pageOf(rect('a', 0, 0));
    expect(patchObjects(page, [{ id: 'nada', patch: { name: 'x' } }])).toBe(page);
    expect(replaceObject(page.objects, 'nada', (object) => object)).toBe(page.objects);
    expect(removeObjects(page, ['nada'])).toBe(page);
  });

  it('duplica con ids nuevos, también en los hijos, y desbloqueado', () => {
    const group = { ...(groupObjects([rect('a', 0, 0), rect('b', 10, 0)], 'G') as GroupObject), locked: true };
    const { page, ids: created } = duplicateObjects(pageOf(group), [group.id], 20);
    const copy = page.objects[1] as GroupObject;
    expect(created).toEqual([copy.id]);
    expect(copy.id).not.toBe(group.id);
    expect(copy.children[0]?.id).not.toBe('a');
    expect(copy).toMatchObject({ x: group.x + 20, y: group.y + 20, locked: false });
  });

  it('mueve con las flechas', () => {
    const next = nudgeObjects(pageOf(rect('a', 5, 5)), ['a'], 10, -1);
    expect(next.objects[0]).toMatchObject({ x: 15, y: 4 });
  });
});

describe('operaciones sobre hijos de un grupo', () => {
  const rectAt = (id: string, x: number) => rect(id, x, 0);
  const groupOf = (...children: DocumentObject[]): GroupObject => ({ ...rect('g', 50, 50, 400, 100), type: 'group', children } as unknown as GroupObject);
  const pageWith = (...objects: DocumentObject[]): Page => ({ id: 'p', name: 'P', background: { type: 'solid', color: '#FFFFFF' }, guides: [], objects, transition: { type: 'none', duration: 600 }, notes: '' });
  const kids = (page: Page) => (page.objects[0] as GroupObject).children.map((child) => child.id);

  it('elimina un hijo y encoge el grupo sin mover lo demás', () => {
    const page = pageWith(groupOf(rectAt('a', 0), rectAt('b', 300)));
    const next = removeObjects(page, ['b']);
    const group = next.objects[0] as GroupObject;
    expect(kids(next)).toEqual(['a']);
    expect(group).toMatchObject({ x: 50, width: 100 });
  });

  it('un grupo sin hijos desaparece', () => {
    expect(removeObjects(pageWith(groupOf(rectAt('a', 0))), ['a']).objects).toEqual([]);
  });

  it('duplica dentro del mismo grupo y la caja sigue envolviendo', () => {
    const { page, ids } = duplicateObjects(pageWith(groupOf(rectAt('a', 0), rectAt('b', 300))), ['b'], 24);
    const group = page.objects[0] as GroupObject;
    expect(group.children).toHaveLength(3);
    expect(group.children.at(-1)?.id).toBe(ids[0]);
    expect(group.width).toBeGreaterThanOrEqual(424);
  });

  it('reordena entre hermanos, también al mover a un punto concreto', () => {
    const page = pageWith(groupOf(rectAt('a', 0), rectAt('b', 100), rectAt('c', 200)));
    expect(kids(reorderObjects(page, ['a'], 'forward'))).toEqual(['b', 'a', 'c']);
    expect(kids(moveObjectTo(page, 'c', 0))).toEqual(['c', 'a', 'b']);
  });

  it('agrupa hijos y conserva dónde estaban en la página', () => {
    const page = pageWith(groupOf(rectAt('a', 0), rectAt('b', 100), rectAt('c', 300)));
    const result = groupInPage(page, ['a', 'b'], 'Interno');
    const outer = result.page.objects[0] as GroupObject;
    const inner = outer.children.find((child) => child.type === 'group') as GroupObject;
    expect(inner.children.map((child) => child.id)).toEqual(['a', 'b']);
    expect(outer.x + inner.x + (inner.children[1]?.x ?? 0)).toBe(150);
  });

  it('desagrupa un subgrupo en su sitio', () => {
    const page = pageWith(groupOf(rectAt('a', 0), rectAt('b', 100), rectAt('c', 300)));
    const nested = groupInPage(page, ['a', 'b'], 'Interno');
    const { page: flat } = ungroupInPage(nested.page, [nested.id as string]);
    expect(kids(flat).sort()).toEqual(['a', 'b', 'c']);
  });

  it('mover un hijo con las flechas reajusta la caja del grupo', () => {
    const page = pageWith(groupOf(rectAt('a', 0), rectAt('b', 300)));
    const group = nudgeObjects(page, ['b'], 40, 0).objects[0] as GroupObject;
    expect(group.width).toBe(440);
  });

  it('reajustar un grupo girado no mueve a sus hijos en la página', () => {
    const rotated: GroupObject = { ...groupOf(rectAt('a', 0), rectAt('b', 300)), rotation: 30 };
    const fitted = refitGroup({ ...rotated, children: [rectAt('a', 40), rectAt('b', 300)] });
    const before = ungroupObject({ ...rotated, children: [rectAt('a', 40), rectAt('b', 300)] });
    const after = ungroupObject(fitted);
    expect(after[0]?.x).toBeCloseTo(before[0]?.x ?? 0, 1);
    expect(after[1]?.y).toBeCloseTo(before[1]?.y ?? 0, 1);
    expect(fitted.width).toBe(360);
  });

  it('el bloqueo de un grupo cuenta para sus hijos', () => {
    const objects = [{ ...groupOf(rectAt('a', 0)), locked: true }];
    expect(isLockedInTree(objects, 'a')).toBe(true);
    expect(isLockedInTree([groupOf(rectAt('a', 0))], 'a')).toBe(false);
  });

  it('escalar escala también contorno y sombra de un texto', () => {
    const text = {
      ...rect('t', 0, 0),
      type: 'text',
      fontSize: 40,
      letterSpacing: 2,
      strokeWidth: 4,
      shadow: { color: '#000000', blur: 10, offsetX: 2, offsetY: 4 },
    } as unknown as DocumentObject;
    expect(scaleContent(text, 2, 2)).toMatchObject({ fontSize: 80, strokeWidth: 8, shadow: { blur: 20, offsetX: 4, offsetY: 8 } });
  });
});
