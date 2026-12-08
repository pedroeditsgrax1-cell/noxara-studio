import { describe, expect, it } from 'vitest';
import type { Bounds } from '../core/document/bounds';
import { buildTargets, snapMove, snapResize, snapScale } from './snap';

const PAGE = { width: 1000, height: 800 };
const box = (left: number, top: number, width = 100, height = 100): Bounds => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('ajuste al mover', () => {
  const targets = buildTargets({ page: PAGE, others: [] });

  it('se pega a los bordes de la página', () => {
    expect(snapMove(box(4, 300), targets, 6)).toMatchObject({ dx: -4, dy: 0 });
    expect(snapMove(box(896, 300), targets, 6).dx).toBe(4);
  });

  it('se pega al centro de la página y lo dibuja', () => {
    const result = snapMove(box(447, 300), targets, 6);
    expect(result.dx).toBe(3);
    expect(result.lines).toContainEqual({ axis: 'x', position: 500, start: 0, end: 800 });
  });

  it('no hace nada fuera del umbral', () => {
    expect(snapMove(box(120, 280), targets, 6)).toEqual({ dx: 0, dy: 0, lines: [] });
  });

  it('elige la corrección más pequeña', () => {
    const result = snapMove(box(-3, 300, 1006), targets, 6);
    expect(result.dx).toBe(0);
  });

  it('se alinea con bordes y centros de otros objetos', () => {
    const others = [box(600, 200, 100, 50)];
    const scene = buildTargets({ page: PAGE, others });
    const left = snapMove(box(595, 400), scene, 6);
    expect(left.dx).toBe(5);
    const center = snapMove(box(603, 400), scene, 6);
    expect(center.dx).toBe(-3);
    const line = center.lines.find((item) => item.axis === 'x');
    expect(line).toMatchObject({ position: 600, start: 200, end: 500 });
  });

  it('se pega a las guías', () => {
    const scene = buildTargets({
      page: PAGE,
      others: [],
      guides: [{ id: 'g', axis: 'y', position: 333 }],
    });
    expect(snapMove(box(120, 330), scene, 6).dy).toBe(3);
  });

  it('se pega a la cuadrícula solo si existe', () => {
    const scene = buildTargets({ page: PAGE, others: [], gridSize: 50 });
    expect(snapMove(box(148, 202), scene, 6)).toMatchObject({ dx: 2, dy: -2 });
    expect(snapMove(box(148, 202), targets, 6)).toMatchObject({ dx: 0, dy: 0 });
  });

  it('un umbral menor con más zoom exige más precisión', () => {
    expect(snapMove(box(4, 300), targets, 1).dx).toBe(0);
  });
});

describe('pegado entre piezas', () => {
  // Una pieza de 100×100 en (200,200): su borde derecho queda en 300.
  const scene = buildTargets({ page: PAGE, others: [box(200, 200)] });

  it('se pega al borde de la vecina sin dejar hueco, aunque esté algo lejos', () => {
    // La pieza arrastrada está a 12 de pegarse (umbral 6): el pegado llega 4 veces más lejos.
    const result = snapMove(box(312, 200), scene, 6);
    expect(result.dx).toBe(-12);
    expect(result.dy).toBe(0);
  });

  it('también por el otro lado y por arriba o abajo', () => {
    expect(snapMove(box(88, 200), scene, 6).dx).toBe(12);
    expect(snapMove(box(200, 312), scene, 6).dy).toBe(-12);
  });

  it('en diagonal, justo debajo, se acomoda en los dos sentidos', () => {
    // Queda 15 por debajo y 15 a la derecha de la esquina de la vecina.
    const result = snapMove(box(215, 315), scene, 6);
    expect(result.dy).toBe(-15);
    expect(result.dx).toBe(-15);
  });

  it('no se pega a una pieza de otra fila', () => {
    expect(snapMove(box(312, 500), scene, 6).dx).toBe(0);
  });

  it('más allá del alcance no hace nada', () => {
    expect(snapMove(box(330, 200), scene, 6).dx).toBe(0);
  });
});

describe('ajuste al redimensionar', () => {
  const targets = buildTargets({ page: PAGE, others: [box(600, 0, 100, 100)] });

  it('solo mira el borde que se arrastra', () => {
    const result = snapResize(box(100, 300, 495), { x: 'right', y: null }, targets, 6);
    expect(result).toMatchObject({ dx: 5, dy: 0 });
    expect(result.lines[0]).toMatchObject({ axis: 'x', position: 600 });
  });

  it('ignora el borde fijo aunque esté cerca de una referencia', () => {
    const result = snapResize(box(2, 300, 200), { x: 'right', y: null }, targets, 6);
    expect(result.dx).toBe(0);
  });

  it('funciona con esquinas en los dos ejes', () => {
    const result = snapResize(box(100, 100, 496, 696), { x: 'right', y: 'bottom' }, targets, 6);
    expect(result).toMatchObject({ dx: 4, dy: 4 });
  });
});

describe('ajuste al redimensionar girado', () => {
  const targets = buildTargets({ page: { width: 1000, height: 1000 }, others: [] });

  it('lleva el asa a la parada más cercana con un solo factor', () => {
    const { factor, lines } = snapScale({ x: 100, y: 100 }, { x: 997, y: 700 }, targets, 6);
    expect(100 + (997 - 100) * factor).toBeCloseTo(1000);
    expect(lines.some((line) => line.axis === 'x' && line.position === 1000)).toBe(true);
  });

  it('fuera del umbral no toca nada', () => {
    expect(snapScale({ x: 100, y: 100 }, { x: 800, y: 700 }, targets, 6)).toEqual({ factor: 1, lines: [] });
  });

  it('nunca invierte el objeto', () => {
    expect(snapScale({ x: 2, y: 400 }, { x: -1, y: 400 }, targets, 6).factor).toBeGreaterThan(0);
  });
});
