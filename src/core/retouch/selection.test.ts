import { describe, expect, it } from 'vitest';
import { SelectionHistory, fullRect } from './history';
import {
  createSelection,
  dabsBetween,
  featherSelection,
  fillPolygon,
  fillRect,
  growSelection,
  isEmptySelection,
  paintDabs,
  selectionBounds,
  selectionCoverage,
  selectionFor,
  steadyPoint,
} from './selection';

const at = (selection: ReturnType<typeof createSelection>, x: number, y: number) => selection.data[y * selection.width + x] as number;

describe('selección', () => {
  it('tiene la proporción de la foto con 2048 px de lado mayor', () => {
    expect(selectionFor(4 / 3)).toMatchObject({ width: 2048, height: 1536 });
    expect(selectionFor(0.5)).toMatchObject({ width: 1024, height: 2048 });
  });

  it('el pincel duro marca su círculo y no fuera; restar lo quita', () => {
    const sel = createSelection(100, 100);
    const dirty = paintDabs(sel, [{ x: 50, y: 50, radius: 10 }], 100, 'add');
    expect(at(sel, 50, 50)).toBe(255);
    expect(at(sel, 50, 58)).toBe(255);
    expect(at(sel, 50, 62)).toBe(0);
    expect(dirty).toEqual({ x: 40, y: 40, width: 21, height: 21 });
    paintDabs(sel, [{ x: 50, y: 50, radius: 4 }], 100, 'subtract');
    expect(at(sel, 50, 50)).toBe(0);
    expect(at(sel, 50, 58)).toBe(255);
  });

  it('la dureza baja deja un borde gradual', () => {
    const sel = createSelection(100, 100);
    paintDabs(sel, [{ x: 50, y: 50, radius: 20 }], 0, 'add');
    const center = at(sel, 50, 50);
    const mid = at(sel, 50, 60);
    const edge = at(sel, 50, 68);
    expect(center).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(edge);
    expect(edge).toBeGreaterThan(0);
  });

  it('un trazo es continuo aunque el puntero salte', () => {
    const dabs = dabsBetween({ x: 0, y: 0, radius: 4 }, { x: 40, y: 0, radius: 4 });
    expect(dabs.length).toBeGreaterThanOrEqual(40);
    const sel = createSelection(60, 20);
    paintDabs(sel, dabs, 100, 'add');
    for (let x = 2; x < 40; x += 1) expect(at(sel, x, 1)).toBe(255);
  });

  it('la precisión estabiliza el pulso', () => {
    expect(steadyPoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toEqual({ x: 10, y: 0 });
    expect(steadyPoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 100).x).toBeCloseTo(1);
  });

  it('el polígono rellena su interior con bordes suaves (par-impar)', () => {
    const sel = createSelection(50, 50);
    fillPolygon(
      sel,
      [
        { x: 10, y: 10 },
        { x: 40, y: 10 },
        { x: 10, y: 40 },
      ],
      'add',
    );
    expect(at(sel, 12, 12)).toBe(255);
    expect(at(sel, 35, 35)).toBe(0);
    // En la diagonal la cobertura es parcial.
    const diagonal = at(sel, 24, 25);
    expect(diagonal).toBeGreaterThan(0);
    expect(diagonal).toBeLessThan(255);
    // Un área de unos 450 px²: medio cuadrado de 30.
    expect(selectionCoverage(sel) * 2500).toBeCloseTo(450, -1);
  });

  it('el rectángulo acepta esquinas en cualquier orden y fracciones', () => {
    const sel = createSelection(20, 20);
    fillRect(sel, 15.5, 12, 5, 4, 'add');
    expect(selectionBounds(sel)).toEqual({ x: 5, y: 4, width: 11, height: 8 });
    expect(at(sel, 15, 8)).toBe(128);
    fillRect(sel, 0, 0, 20, 20, 'subtract');
    expect(isEmptySelection(sel)).toBe(true);
  });

  it('expandir y contraer mueven el borde los píxeles pedidos', () => {
    const sel = createSelection(60, 60);
    fillRect(sel, 20, 20, 40, 40, 'add');
    growSelection(sel, 5);
    expect(selectionBounds(sel, 127)).toEqual({ x: 15, y: 15, width: 30, height: 30 });
    growSelection(sel, -8);
    expect(selectionBounds(sel, 127)).toEqual({ x: 23, y: 23, width: 14, height: 14 });
  });

  it('suavizar difumina el borde sin mover el centro', () => {
    const sel = createSelection(60, 60);
    fillRect(sel, 20, 20, 40, 40, 'add');
    featherSelection(sel, 4);
    expect(at(sel, 30, 30)).toBe(255);
    const border = at(sel, 20, 30);
    expect(border).toBeGreaterThan(80);
    expect(border).toBeLessThan(180);
    expect(at(sel, 17, 30)).toBeGreaterThan(0);
  });
});

describe('historial de la selección', () => {
  it('deshace y rehace por trazo guardando solo la zona tocada', () => {
    const sel = createSelection(100, 100);
    const history = new SelectionHistory();
    history.begin(sel);
    const first = paintDabs(sel, [{ x: 20, y: 20, radius: 5 }], 100, 'add');
    expect(history.commit(sel, first)).toBe(true);
    history.begin(sel);
    const second = paintDabs(sel, [{ x: 70, y: 70, radius: 5 }], 100, 'add');
    history.commit(sel, second);
    expect(at(sel, 70, 70)).toBe(255);
    history.undo(sel);
    expect(at(sel, 70, 70)).toBe(0);
    expect(at(sel, 20, 20)).toBe(255);
    history.undo(sel);
    expect(isEmptySelection(sel)).toBe(true);
    expect(history.canUndo).toBe(false);
    history.redo(sel);
    history.redo(sel);
    expect(at(sel, 70, 70)).toBe(255);
    expect(history.canRedo).toBe(false);
  });

  it('un paso sin cambios no cuenta y uno nuevo borra lo rehacible', () => {
    const sel = createSelection(10, 10);
    const history = new SelectionHistory();
    history.begin(sel);
    expect(history.commit(sel, fullRect(sel))).toBe(false);
    history.begin(sel);
    fillRect(sel, 0, 0, 5, 5, 'add');
    history.commit(sel, fullRect(sel));
    history.undo(sel);
    expect(history.canRedo).toBe(true);
    history.begin(sel);
    fillRect(sel, 5, 5, 10, 10, 'add');
    history.commit(sel, fullRect(sel));
    expect(history.canRedo).toBe(false);
  });
});
