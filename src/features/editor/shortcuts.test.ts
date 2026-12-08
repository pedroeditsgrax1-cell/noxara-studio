import { describe, expect, it } from 'vitest';
import type { GroupObject, RectObject } from '../../core/document/model';
import { prepareCopies } from '../../state/editor/clipboard';
import { isTypingTarget, matchShortcut } from './shortcuts';

const key = (name: string, mods: Partial<{ ctrl: boolean; shift: boolean; alt: boolean; meta: boolean }> = {}) =>
  matchShortcut({
    key: name,
    ctrlKey: mods.ctrl ?? false,
    shiftKey: mods.shift ?? false,
    altKey: mods.alt ?? false,
    metaKey: mods.meta ?? false,
  });

describe('atajos', () => {
  it('reconoce los del editor', () => {
    expect(key('Delete')).toEqual({ type: 'delete' });
    expect(key('Backspace')).toEqual({ type: 'delete' });
    expect(key('z', { ctrl: true })).toEqual({ type: 'undo' });
    expect(key('y', { ctrl: true })).toEqual({ type: 'redo' });
    expect(key('Z', { ctrl: true, shift: true })).toEqual({ type: 'redo' });
    expect(key('c', { ctrl: true })).toEqual({ type: 'copy' });
    expect(key('x', { ctrl: true })).toEqual({ type: 'cut' });
    expect(key('v', { ctrl: true })).toEqual({ type: 'paste' });
    expect(key('d', { ctrl: true })).toEqual({ type: 'duplicate' });
    expect(key('g', { ctrl: true })).toEqual({ type: 'group' });
    expect(key('G', { ctrl: true, shift: true })).toEqual({ type: 'ungroup' });
    expect(key('0', { ctrl: true })).toEqual({ type: 'fit' });
    expect(key('1', { ctrl: true })).toEqual({ type: 'zoom-100' });
  });

  it('funciona con Comando en Mac', () => {
    expect(key('z', { meta: true })).toEqual({ type: 'undo' });
  });

  it('las flechas mueven 1 px y con Mayús 10', () => {
    expect(key('ArrowLeft')).toEqual({ type: 'nudge', dx: -1, dy: 0 });
    expect(key('ArrowDown', { shift: true })).toEqual({ type: 'nudge', dx: 0, dy: 10 });
  });

  it('ignora lo demás', () => {
    expect(key('a')).toBeNull();
    expect(key('z')).toBeNull();
    expect(key('q', { ctrl: true })).toBeNull();
    expect(key('Delete', { alt: true })).toBeNull();
    expect(key('c', { ctrl: true, shift: true })).toBeNull();
  });
});

describe('mientras se escribe', () => {
  it('los campos no disparan atajos', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });

  it('un botón o el fondo sí', () => {
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTypingTarget({ tagName: 'BODY' })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('pegar', () => {
  const rect: RectObject = {
    id: 'a',
    type: 'rect',
    name: 'a',
    x: 100,
    y: 100,
    width: 50,
    height: 50,
    rotation: 0,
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

  it('crea ids nuevos, también en grupos, y desplaza', () => {
    const group: GroupObject = { ...rect, id: 'g', type: 'group', children: [rect] };
    const [copy] = prepareCopies([group], 24, { width: 1000, height: 1000 }) as [GroupObject];
    expect(copy.id).not.toBe('g');
    expect(copy.children[0]?.id).not.toBe('a');
    expect(copy).toMatchObject({ x: 124, y: 124 });
  });

  it('centra lo que caería fuera de una página más pequeña', () => {
    const far = { ...rect, x: 3000, y: 3000 };
    const [copy] = prepareCopies([far], 24, { width: 500, height: 500 });
    expect(copy).toMatchObject({ x: 225, y: 225 });
  });
});

describe('copiar y pegar estilo (versión 1.2.2)', () => {
  it('Ctrl+Alt+C copia el estilo y Ctrl+Alt+V lo pega', () => {
    expect(key('c', { ctrl: true, alt: true })).toEqual({ type: 'copy-style' });
    expect(key('v', { ctrl: true, alt: true })).toEqual({ type: 'paste-style' });
    expect(key('c', { ctrl: true })).toEqual({ type: 'copy' });
  });
});

describe('imprimir directo (versión 1.2.2)', () => {
  it('Ctrl+P abre la impresión de Noxara', () => {
    expect(key('p', { ctrl: true })).toEqual({ type: 'print' });
  });
});
