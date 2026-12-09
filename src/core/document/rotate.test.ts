import { describe, expect, it } from 'vitest';
import { canFlip, flipObject } from './flip';
import type { DocumentObject, GroupObject } from './model';
import { isStraight, nearestStraight, pullStraight, turnBy } from './rotate';

const base = { name: '', opacity: 1, locked: false, visible: true, shadow: null };
const shape = (type: 'rect' | 'polygon', rotation: number, extra: Record<string, unknown> = {}): DocumentObject =>
  ({ ...base, id: type, type, x: 0, y: 0, width: 10, height: 10, rotation, fill: { type: 'solid', color: '#000' }, stroke: null, strokeWidth: 0, cornerRadius: 0, sides: 3, ...extra }) as unknown as DocumentObject;

describe('giro recto', () => {
  it('se pega a 0, 90, 180 y 270 cuando está cerca', () => {
    expect(pullStraight(4)).toBe(0);
    expect(pullStraight(-5)).toBe(0);
    expect(pullStraight(87)).toBe(90);
    expect(pullStraight(184)).toBe(180);
    expect(pullStraight(266)).toBe(-90);
    expect(pullStraight(45)).toBe(45);
    expect(pullStraight(80)).toBe(80);
  });

  it('enderezar lleva al recto más cercano', () => {
    expect(nearestStraight(37)).toBe(0);
    expect(nearestStraight(50)).toBe(90);
    expect(nearestStraight(-140)).toBe(180);
    expect(isStraight(90)).toBe(true);
    expect(isStraight(89.5)).toBe(false);
  });

  it('girar 90° cae derecho aunque estuviera chueco', () => {
    expect(turnBy(11.9, 90)).toBe(90);
    expect(turnBy(-8, -90)).toBe(-90);
    expect(turnBy(0, 90)).toBe(90);
    expect(turnBy(90, 90)).toBe(180);
    expect(turnBy(180, 90)).toBe(-90);
    expect(turnBy(0, -90)).toBe(-90);
  });
});

describe('voltear en su lugar (grupos y figuras)', () => {
  it('un grupo pasa sus piezas al otro lado del mismo cuadro y no se mueve', () => {
    const left = { ...shape('rect', 0), id: 'a', x: 0, y: 0, width: 20, height: 10 };
    const text = { ...base, id: 't', type: 'text', x: 60, y: 40, width: 40, height: 10, rotation: 15 } as unknown as DocumentObject;
    const group: GroupObject = { ...base, id: 'g', type: 'group', x: 100, y: 50, width: 100, height: 50, rotation: 0, children: [left, text] };
    expect(canFlip(group, 'x')).toBe(true);
    const flipped = flipObject(group, 'x') as GroupObject;
    expect([flipped.x, flipped.y, flipped.width, flipped.height]).toEqual([100, 50, 100, 50]);
    expect(flipped.children[0]?.x).toBe(80);
    expect(flipped.children[1]?.x).toBe(0);
    expect(flipped.children[1]?.rotation).toBe(-15);
    const back = flipObject(flipped, 'x') as GroupObject;
    expect(back.children.map((child) => [child.x, child.rotation])).toEqual([
      [0, 0],
      [60, 15],
    ]);
    const vertical = flipObject(group, 'y') as GroupObject;
    expect(vertical.children[0]?.y).toBe(40);
  });

  it('un triángulo volteado en vertical queda con la punta abajo', () => {
    expect(canFlip(shape('polygon', 0), 'y')).toBe(true);
    expect(flipObject(shape('polygon', 0), 'y')?.rotation).toBe(180);
    expect(canFlip(shape('polygon', 0), 'x')).toBe(false);
  });

  it('un rectángulo girado cambia el signo de su giro; derecho no cambia nada', () => {
    expect(flipObject(shape('rect', 30), 'x')?.rotation).toBe(-30);
    expect(canFlip(shape('rect', 90), 'x')).toBe(false);
  });
});
