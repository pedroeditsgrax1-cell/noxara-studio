import { describe, expect, it } from 'vitest';
import { cropForFraming, framingForCrop, panFraming } from './framing';

const wide = { width: 2000, height: 1000 };
const square = { width: 100, height: 100 };

describe('acomodar la foto en el marco', () => {
  it('sin zoom, una foto ancha llena un marco cuadrado tomando el centro', () => {
    expect(cropForFraming(wide, square, { zoom: 1, cx: 0.5, cy: 0.5 })).toEqual({ x: 0.25, y: 0, width: 0.5, height: 1 });
  });

  it('con zoom se ve una parte más chica y nunca se sale de la foto', () => {
    expect(cropForFraming(wide, square, { zoom: 2, cx: 0.5, cy: 0.5 })).toEqual({ x: 0.375, y: 0.25, width: 0.25, height: 0.5 });
    expect(cropForFraming(wide, square, { zoom: 2, cx: 0, cy: 1 })).toEqual({ x: 0, y: 0.5, width: 0.25, height: 0.5 });
    expect(cropForFraming(wide, square, { zoom: 0.3, cx: 0.5, cy: 0.5 }).width).toBe(0.5);
  });

  it('del recorte guardado se recupera el zoom y el centro', () => {
    const crop = cropForFraming(wide, square, { zoom: 3, cx: 0.4, cy: 0.6 });
    const back = framingForCrop(wide, square, crop);
    expect(back.zoom).toBeCloseTo(3, 4);
    expect(back.cx).toBeCloseTo(0.4, 4);
    expect(back.cy).toBeCloseTo(0.6, 4);
  });

  it('arrastrar a la derecha enseña lo que estaba a la izquierda, hasta la orilla', () => {
    const start = { zoom: 2, cx: 0.5, cy: 0.5 };
    const moved = panFraming(wide, square, start, 20, 0);
    expect(moved.cx).toBeLessThan(0.5);
    const far = panFraming(wide, square, start, 10_000, 0);
    expect(cropForFraming(wide, square, far).x).toBe(0);
  });
});
