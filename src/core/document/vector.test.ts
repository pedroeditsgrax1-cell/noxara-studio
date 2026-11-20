import { describe, expect, it } from 'vitest';
import type { LineObject, PolygonObject, StarObject, VectorObject } from './model';
import { gradientLine, lineParts, polygonPoints, recolorVector, starPoints, vectorColors, vectorView } from './vector';

const base = { id: 'a', name: 'a', x: 0, y: 0, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

function extent(points: readonly { x: number; y: number }[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

describe('polígonos y estrellas', () => {
  it.each([3, 4, 5, 6, 8, 12])('un polígono de %i lados llena exactamente su caja', (sides) => {
    const box = extent(polygonPoints(sides, 300, 200));
    expect(box.left).toBeCloseTo(0);
    expect(box.top).toBeCloseTo(0);
    expect(box.right).toBeCloseTo(300);
    expect(box.bottom).toBeCloseTo(200);
  });

  it('tiene tantos puntos como lados y limita los valores raros', () => {
    expect(polygonPoints(6, 10, 10)).toHaveLength(6);
    expect(polygonPoints(1, 10, 10)).toHaveLength(3);
    expect(polygonPoints(500, 10, 10)).toHaveLength(12);
  });

  it('una estrella alterna puntas y valles', () => {
    expect(starPoints(5, 0.5, 100, 100)).toHaveLength(10);
    const box = extent(starPoints(5, 0.5, 100, 100));
    expect(box.right).toBeCloseTo(100);
    expect(box.bottom).toBeCloseTo(100);
  });

  it('polígono y estrella heredan relleno, contorno y degradado', () => {
    const style = { fill: '#123456', stroke: '#ABCDEF', strokeWidth: 4, gradient: { angle: 0, from: '#000000', to: '#FFFFFF' } };
    const polygon: PolygonObject = { ...base, ...style, type: 'polygon', sides: 6, width: 100, height: 100 };
    const star: StarObject = { ...base, ...style, type: 'star', points: 5, innerRatio: 0.5, width: 100, height: 100 };
    for (const object of [polygon, star]) {
      const [part] = vectorView(object).parts;
      expect(part).toMatchObject({ fill: '#123456', stroke: '#ABCDEF', strokeWidth: 4, gradient: style.gradient });
      expect(part?.d).toMatch(/^M.*Z$/);
    }
  });
});

describe('líneas', () => {
  const line: LineObject = {
    ...base,
    type: 'line',
    width: 400,
    height: 40,
    stroke: '#111111',
    strokeWidth: 8,
    dash: 'solid',
    startCap: 'none',
    endCap: 'none',
  };

  it('una línea simple es un solo trazo centrado en la caja', () => {
    const parts = lineParts(line);
    expect(parts).toHaveLength(1);
    expect(parts[0]?.d).toContain(' 20H');
    expect(parts[0]?.dash).toBeNull();
  });

  it('cada punta añade su pieza', () => {
    expect(lineParts({ ...line, endCap: 'arrow' })).toHaveLength(2);
    expect(lineParts({ ...line, startCap: 'circle', endCap: 'triangle' })).toHaveLength(3);
  });

  it('una punta sólida acorta el trazo para no asomar', () => {
    const plain = lineParts(line)[0]?.d ?? '';
    const capped = lineParts({ ...line, endCap: 'triangle' })[0]?.d ?? '';
    expect(plain).not.toBe(capped);
  });

  it('discontinua y punteada usan patrones proporcionales al grosor', () => {
    expect(lineParts({ ...line, dash: 'dashed' })[0]?.dash).toEqual([24, 16]);
    expect(lineParts({ ...line, dash: 'dotted' })[0]).toMatchObject({ dash: [0, 16], linecap: 'round' });
  });
});

describe('vectores', () => {
  const part = {
    d: 'M0 0H10',
    stroke: null,
    strokeWidth: 0,
    opacity: 1,
    linecap: 'butt' as const,
    linejoin: 'miter' as const,
    fillRule: 'nonzero' as const,
    transform: null,
  };
  const vector: VectorObject = {
    ...base,
    type: 'vector',
    width: 100,
    height: 100,
    viewWidth: 10,
    viewHeight: 10,
    parts: [
      { ...part, fill: '#ff0000' },
      { ...part, fill: '#00FF00', stroke: '#FF0000', strokeWidth: 1 },
    ],
  };

  it('lista los colores sin repetir y sin distinguir mayúsculas', () => {
    expect(vectorColors(vector)).toEqual(['#FF0000', '#00FF00']);
  });

  it('recolorear cambia el color en todas sus piezas, relleno y trazo', () => {
    const parts = recolorVector(vector, '#FF0000', '#0000FF');
    expect(parts[0]?.fill).toBe('#0000FF');
    expect(parts[1]).toMatchObject({ fill: '#00FF00', stroke: '#0000FF' });
  });
});

describe('degradados', () => {
  it('0 grados va de izquierda a derecha y 90 de arriba abajo', () => {
    expect(gradientLine(0, 100, 50)).toEqual({ x1: 0, y1: 25, x2: 100, y2: 25 });
    const down = gradientLine(90, 100, 50);
    expect(down.x1).toBeCloseTo(50);
    expect(down.y1).toBeCloseTo(0);
    expect(down.y2).toBeCloseTo(50);
  });
});
