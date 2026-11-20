import { describe, expect, it } from 'vitest';
import { dragCrop, keyDelta } from './crop-drag';
import { fitImageBox } from './fit';
import {
  applyHomography,
  clampCrop,
  cropForAspect,
  flipEdit,
  isValidQuad,
  outputSize,
  outputToSource,
  rotateEdit,
  squareToQuad,
  straightenZoom,
} from './geometry';
import { editKey, imageKey, sourceSideFor } from './keys';
import { isNeutralEdit, neutralEdit, type PhotoEdit, type Quad } from './types';

describe('perspectiva', () => {
  it('la homografía lleva cada esquina del cuadrado a la del cuadrilátero', () => {
    const quad: Quad = [0.1, 0.05, 0.9, 0.2, 0.8, 0.95, 0.2, 0.85];
    const m = squareToQuad(quad);
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    corners.forEach(([u, v], index) => {
      const [x, y] = applyHomography(m, u as number, v as number);
      expect(x).toBeCloseTo(quad[index * 2] as number, 9);
      expect(y).toBeCloseTo(quad[index * 2 + 1] as number, 9);
    });
  });

  it('acepta cuadriláteros convexos y rechaza los cruzados, invertidos o diminutos', () => {
    expect(isValidQuad([0, 0, 1, 0, 1, 1, 0, 1])).toBe(true);
    expect(isValidQuad([0.1, 0.1, 0.9, 0.2, 0.8, 0.9, 0.2, 0.8])).toBe(true);
    expect(isValidQuad([0, 0, 1, 1, 1, 0, 0, 1])).toBe(false);
    expect(isValidQuad([0, 0, 0, 1, 1, 1, 1, 0])).toBe(false);
    expect(isValidQuad([0.5, 0.5, 0.51, 0.5, 0.51, 0.51, 0.5, 0.51])).toBe(false);
    expect(isValidQuad([0, 0, 1.2, 0, 1, 1, 0, 1])).toBe(false);
  });

  it('girar y voltear también giran y voltean el cuadrilátero, sin dejarlo inválido', () => {
    const edit: PhotoEdit = { ...neutralEdit(), perspective: [0.1, 0.05, 0.9, 0.2, 0.8, 0.95, 0.2, 0.85] };
    for (const changed of [rotateEdit(edit, 1), rotateEdit(edit, -1), flipEdit(edit, 'x'), flipEdit(edit, 'y')]) {
      expect(isValidQuad(changed.perspective as Quad)).toBe(true);
    }
  });
});

describe('enderezar', () => {
  it('amplía lo justo para cubrir el rectángulo', () => {
    expect(straightenZoom(0, { width: 4, height: 3 })).toBe(1);
    const zoom = straightenZoom(10, { width: 400, height: 300 });
    const r = (10 * Math.PI) / 180;
    expect(zoom).toBeCloseTo(Math.cos(r) + (4 / 3) * Math.sin(r));
  });

  it('el centro del resultado sigue siendo el centro del original', () => {
    const [x, y] = outputToSource({ ...neutralEdit(), straighten: 20 }, { width: 400, height: 300 }, 0.5, 0.5);
    expect(x).toBeCloseTo(0.5);
    expect(y).toBeCloseTo(0.5);
  });
});

describe('recorte', () => {
  it('el tamaño del resultado sale del recorte y de los giros', () => {
    const edit = { ...neutralEdit(), crop: { x: 0, y: 0, width: 0.5, height: 0.25 } };
    expect(outputSize({ width: 4000, height: 3000 }, edit)).toEqual({ width: 2000, height: 750 });
    expect(outputSize({ width: 4000, height: 3000 }, { ...edit, quarterTurns: 1 })).toEqual({ width: 1500, height: 1000 });
  });

  it('una proporción fija da el mayor recorte centrado posible', () => {
    // Imagen de 4:3 recortada a 1:1: el ancho pasa a 3/4 y queda centrado.
    const square = cropForAspect({ x: 0, y: 0, width: 1, height: 1 }, 1, 4 / 3);
    expect(square.width).toBeCloseTo(0.75);
    expect(square.height).toBe(1);
    expect(square.x).toBeCloseTo(0.125);
  });

  it('un recorte no sale de la imagen ni baja del mínimo', () => {
    expect(clampCrop({ x: 0.9, y: -0.2, width: 0.3, height: 0.5 })).toEqual({ x: 0.7, y: 0, width: 0.3, height: 0.5 });
    expect(clampCrop({ x: 0, y: 0, width: 0, height: 2 }).width).toBeGreaterThan(0);
  });
});

describe('recorte con ratón y teclado', () => {
  const start = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };

  it('mover no cambia el tamaño ni sale de la imagen', () => {
    expect(dragCrop(start, 'move', 0.1, -0.1, null)).toEqual({ x: 0.3, y: 0.1, width: 0.5, height: 0.5 });
    expect(dragCrop(start, 'move', 0.9, 0.9, null)).toEqual({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 });
  });

  it('un asa libre mueve solo su borde', () => {
    expect(dragCrop(start, 'e', 0.1, 0.3, null)).toEqual({ x: 0.2, y: 0.2, width: 0.6, height: 0.5 });
    expect(dragCrop(start, 'nw', -0.1, -0.1, null)).toEqual({ x: 0.1, y: 0.1, width: 0.6, height: 0.6 });
  });

  it('con proporción fija el otro lado se ajusta y no se sale', () => {
    const wide = dragCrop(start, 'se', 0.2, 0, 2);
    expect(wide.width / wide.height).toBeCloseTo(2);
    const huge = dragCrop(start, 'se', 5, 5, 1);
    expect(huge.x + huge.width).toBeLessThanOrEqual(1);
    expect(huge.y + huge.height).toBeLessThanOrEqual(1);
    expect(huge.width / huge.height).toBeCloseTo(1);
  });

  it('las flechas mueven solo lo que tiene sentido para cada asa', () => {
    expect(keyDelta('e', 'ArrowRight', 0.01)).toEqual({ dx: 0.01, dy: 0 });
    expect(keyDelta('e', 'ArrowUp', 0.01)).toBeNull();
    expect(keyDelta('move', 'ArrowUp', 0.1)).toEqual({ dx: 0, dy: -0.1 });
  });
});

describe('caja del objeto', () => {
  const box = { x: 100, y: 100, width: 400, height: 300, rotation: 0, fit: 'contain' as const };
  const source = { width: 4000, height: 3000 };

  it('al recortar, lo que queda se queda en su sitio', () => {
    const after = { ...neutralEdit(), crop: { x: 0.5, y: 0, width: 0.5, height: 0.5 } };
    expect(fitImageBox(box, source, null, after)).toEqual({ x: 300, y: 100, width: 200, height: 150 });
  });

  it('al girar 90° conserva el centro y la escala', () => {
    expect(fitImageBox(box, source, null, rotateEdit(neutralEdit(), 1))).toEqual({ x: 150, y: 50, width: 300, height: 400 });
  });

  it('sin cambios de geometría no toca la caja', () => {
    const toned = { ...neutralEdit(), adjust: { ...neutralEdit().adjust, contrast: 40 } };
    expect(fitImageBox(box, source, null, toned)).toBeNull();
  });
});

describe('claves', () => {
  it('sin edición la clave es el recurso y con edición cambia con ella', () => {
    expect(imageKey('asset:abc', null)).toBe('abc');
    expect(imageKey('asset:abc', neutralEdit())).toBe('abc');
    const a = { ...neutralEdit(), straighten: 3 };
    const b = { ...neutralEdit(), straighten: 4 };
    expect(imageKey('asset:abc', a)).not.toBe(imageKey('asset:abc', b));
    expect(editKey({ ...a, aspect: '1:1' })).toBe(editKey(a));
  });

  it('un recorte pequeño pide leer más detalle del original, hasta el tope', () => {
    expect(sourceSideFor(null, 2048, 4096)).toBe(2048);
    expect(sourceSideFor({ ...neutralEdit(), crop: { x: 0, y: 0, width: 0.5, height: 0.5 } }, 2048, 8192)).toBe(4096);
    expect(sourceSideFor({ ...neutralEdit(), crop: { x: 0, y: 0, width: 0.1, height: 0.1 } }, 2048, 4096)).toBe(4096);
  });

  it('la proporción elegida sola no cuenta como edición', () => {
    expect(isNeutralEdit({ ...neutralEdit(), aspect: '16:9' })).toBe(true);
    expect(isNeutralEdit({ ...neutralEdit(), filter: { id: 'alba', amount: 0 } })).toBe(true);
    expect(isNeutralEdit({ ...neutralEdit(), flipX: true })).toBe(false);
  });
});
