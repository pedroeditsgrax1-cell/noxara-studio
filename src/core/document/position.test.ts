// Mejora, bloque 1: «Posición» del menú del clic derecho y voltear.
import { describe, expect, it } from 'vitest';
import { matchShortcut } from '../../features/editor/shortcuts';
import { objectBounds } from './bounds';
import { canFlip, flipObject } from './flip';
import { groupObjects } from './groups';
import type { DocumentObject, Page } from './model';
import { positionInPage } from './operations';
import { PAGE_POSITIONS, pageBoundsOf, positionOffsets } from './position';

const PAGE = { width: 1000, height: 800 };

const rect = (id: string, x: number, y: number, width: number, height: number, rotation = 0): DocumentObject => ({
  id,
  name: id,
  type: 'rect',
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
  gradient: null,
  cornerRadius: 0,
});

const page = (objects: DocumentObject[]): Page => ({
  id: 'p',
  name: 'P',
  background: { type: 'solid', color: '#FFFFFF' },
  objects,
  guides: [],
  transition: { type: 'none', duration: 600 },
  notes: '',
});

const boxAfter = (p: Page, id: string) => pageBoundsOf(p.objects, id);
const close = (value: number | undefined, expected: number) => expect(value ?? NaN).toBeCloseTo(expected, 3);

describe('posición en la página', () => {
  it('hay 11 posiciones', () => {
    expect(PAGE_POSITIONS).toHaveLength(11);
  });

  it('cada posición lleva un objeto a su sitio exacto (sin margen y con margen)', () => {
    const base = page([rect('a', 100, 100, 200, 100)]);
    const expectations: Record<string, [number | null, number | null]> = {
      center: [400, 350],
      'center-x': [400, null],
      'center-y': [null, 350],
      'top-left': [0, 0],
      'top-center': [400, 0],
      'top-right': [800, 0],
      'middle-left': [0, 350],
      'middle-right': [800, 350],
      'bottom-left': [0, 700],
      'bottom-center': [400, 700],
      'bottom-right': [800, 700],
    };
    for (const [position, [left, top]] of Object.entries(expectations)) {
      const moved = positionInPage(base, ['a'], position as never, PAGE);
      const box = boxAfter(moved, 'a');
      close(box?.left, left ?? 100);
      close(box?.top, top ?? 100);
    }
    const withMargin = positionInPage(base, ['a'], 'bottom-right', PAGE, 40);
    close(boxAfter(withMargin, 'a')?.right, 960);
    close(boxAfter(withMargin, 'a')?.bottom, 760);
  });

  it('respeta el giro: usa la caja que el objeto ocupa de verdad', () => {
    const base = page([rect('a', 300, 300, 200, 100, 90)]);
    const moved = positionInPage(base, ['a'], 'top-left', PAGE);
    const box = boxAfter(moved, 'a');
    close(box?.left, 0);
    close(box?.top, 0);
    // Girado 90° ocupa 100 × 200.
    close((box?.right ?? 0) - (box?.left ?? 0), 100);
    close((box?.bottom ?? 0) - (box?.top ?? 0), 200);
  });

  it('varios objetos se mueven como bloque, sin cambiar su colocación entre ellos', () => {
    const base = page([rect('a', 100, 100, 100, 100), rect('b', 300, 250, 50, 50)]);
    const moved = positionInPage(base, ['a', 'b'], 'bottom-right', PAGE, 10);
    close(boxAfter(moved, 'b')?.right, 990);
    close(boxAfter(moved, 'b')?.bottom, 790);
    const a = boxAfter(moved, 'a');
    const b = boxAfter(moved, 'b');
    close((b?.left ?? 0) - (a?.left ?? 0), 200);
    close((b?.top ?? 0) - (a?.top ?? 0), 150);
  });

  it('dentro de un grupo girado, el hijo llega a su sitio en la página', () => {
    const group = groupObjects([rect('a', 200, 200, 100, 50), rect('b', 400, 300, 100, 100)], 'Grupo');
    if (!group) throw new Error('sin grupo');
    const rotated = { ...group, rotation: 30 };
    const base = page([rotated]);
    const moved = positionInPage(base, ['a'], 'top-left', PAGE);
    const box = boxAfter(moved, 'a');
    close(box?.left, 0);
    close(box?.top, 0);
  });

  it('el margen nunca pasa de la mitad de la página', () => {
    const offsets = positionOffsets([rect('a', 0, 0, 10, 10)], ['a'], 'top-left', PAGE, 5000);
    expect(offsets[0]?.dx).toBeCloseTo(400 - 0, 3);
  });

  it('un objeto sin girar tiene la caja de siempre', () => {
    const object = rect('a', 10, 20, 30, 40);
    expect(pageBoundsOf([object], 'a')).toEqual(objectBounds(object));
  });
});

describe('voltear', () => {
  const image: DocumentObject = { ...rect('i', 0, 0, 100, 50, 20), type: 'image', src: 'asset:foto', fit: 'cover' } as DocumentObject;

  it('una foto se voltea con su edición (no destructiva) y su giro cambia de signo; dos veces vuelve a ser igual', () => {
    const once = flipObject(image, 'x');
    expect(once?.type === 'image' && once.edit?.flipX).toBe(true);
    expect(once?.rotation).toBe(-20);
    const twice = once ? flipObject(once, 'x') : null;
    expect(twice?.type === 'image' && twice.edit).toBeNull();
    expect(twice?.rotation).toBe(20);
  });

  it('un dibujo vectorial refleja sus piezas sobre su cuadro', () => {
    const vector = { ...rect('v', 0, 0, 100, 100), type: 'vector', viewWidth: 24, viewHeight: 24, parts: [{ d: 'M0 0L10 0', fill: null, stroke: '#000', strokeWidth: 1, opacity: 1, linecap: 'butt', linejoin: 'miter', fillRule: 'nonzero', transform: null }] } as DocumentObject;
    const flipped = flipObject(vector, 'x');
    expect(flipped?.type === 'vector' && flipped.parts[0]?.transform).toEqual([-1, 0, -0, 1, 24, 0]);
    const flippedY = flipObject(vector, 'y');
    expect(flippedY?.type === 'vector' && flippedY.parts[0]?.transform).toEqual([1, -0, 0, -1, 0, 24]);
  });

  it('un rectángulo o un texto no se voltean (la opción sale desactivada)', () => {
    expect(canFlip(rect('r', 0, 0, 10, 10), 'x')).toBe(false);
    expect(flipObject(rect('r', 0, 0, 10, 10), 'x')).toBeNull();
  });
});

describe('atajos nuevos', () => {
  const key = (key: string, extra: Partial<{ code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {}) =>
    matchShortcut({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...extra });

  it('menú con la tecla Menú y Mayús + F10', () => {
    expect(key('ContextMenu')).toEqual({ type: 'context-menu' });
    expect(key('F10', { shiftKey: true })).toEqual({ type: 'context-menu' });
    expect(key('F10')).toBeNull();
  });

  it('orden de capas por la tecla física de los corchetes (sirve en teclado español)', () => {
    expect(key('`', { code: 'BracketLeft', ctrlKey: true })).toEqual({ type: 'layer', move: 'backward' });
    expect(key('+', { code: 'BracketRight', ctrlKey: true })).toEqual({ type: 'layer', move: 'forward' });
    expect(key('}', { code: 'BracketRight', ctrlKey: true, shiftKey: true })).toEqual({ type: 'layer', move: 'front' });
    expect(key('{', { code: 'BracketLeft', ctrlKey: true, shiftKey: true })).toEqual({ type: 'layer', move: 'back' });
  });

  it('seleccionar todo y bloquear', () => {
    expect(key('a', { ctrlKey: true })).toEqual({ type: 'select-all' });
    expect(key('L', { ctrlKey: true, shiftKey: true })).toEqual({ type: 'lock' });
    expect(key('l', { ctrlKey: true })).toBeNull();
  });
});
