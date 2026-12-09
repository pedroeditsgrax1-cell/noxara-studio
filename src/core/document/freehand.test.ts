import { describe, expect, it } from 'vitest';
import { smoothPath, strokeToVector, thinPoints } from './freehand';

describe('dibujo a mano libre', () => {
  it('quita puntos casi encimados pero conserva el inicio y el final', () => {
    const points = [{ x: 0, y: 0 }, { x: 0.2, y: 0 }, { x: 5, y: 0 }, { x: 5.1, y: 0 }];
    expect(thinPoints(points, 2)).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5.1, y: 0 }]);
  });

  it('hace una curva suave que pasa por los puntos medios', () => {
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])).toBe('M0 0Q10 0 10 5L10 10');
    expect(smoothPath([{ x: 3, y: 4 }])).toBe('M3 4l0.01 0');
  });

  it('pone el trazo en su caja con espacio para el grosor', () => {
    const stroke = strokeToVector([{ x: 100, y: 50 }, { x: 140, y: 50 }, { x: 140, y: 90 }], 8)!;
    expect(stroke).toMatchObject({ x: 95, y: 45, width: 50, height: 50 });
    expect(stroke.d.startsWith('M5 5')).toBe(true);
    expect(strokeToVector([], 4)).toBeNull();
  });
});
