import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, History } from './history';

describe('historial', () => {
  it('deshace y rehace en orden', () => {
    const history = new History<string>();
    history.record('a');
    history.record('b');
    expect(history.undo('c')).toBe('b');
    expect(history.undo('b')).toBe('a');
    expect(history.undo('a')).toBeNull();
    expect(history.redo('a')).toBe('b');
    expect(history.redo('b')).toBe('c');
    expect(history.redo('c')).toBeNull();
  });

  it('un cambio nuevo borra lo que se podía rehacer', () => {
    const history = new History<string>();
    history.record('a');
    history.undo('b');
    expect(history.canRedo).toBe(true);
    history.record('a');
    expect(history.canRedo).toBe(false);
  });

  it('guarda al menos 100 pasos y descarta los más antiguos', () => {
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(100);
    const history = new History<number>(100);
    for (let step = 0; step < 150; step += 1) history.record(step);
    expect(history.size).toBe(100);
    let oldest: number | null = null;
    let current = 150;
    for (;;) {
      const previous = history.undo(current);
      if (previous === null) break;
      oldest = previous;
      current = previous;
    }
    expect(oldest).toBe(50);
  });

  it('funde en un paso los cambios seguidos con la misma clave', () => {
    const history = new History<number>();
    const key = { id: 'opacidad' };
    history.record(1, key, 1000);
    history.record(2, key, 1100);
    history.record(3, key, 1200);
    expect(history.size).toBe(1);
    expect(history.undo(4)).toBe(1);
  });

  it('separa pasos si pasa el tiempo o cambia la clave', () => {
    const history = new History<number>();
    history.record(1, { id: 'a' }, 1000);
    history.record(2, { id: 'a' }, 3000);
    history.record(3, { id: 'b' }, 3050);
    expect(history.size).toBe(3);
  });

  it('una clave pegajosa no caduca: escribir con pausas es un solo paso', () => {
    const history = new History<number>();
    const key = { id: 'texto:1', sticky: true };
    history.record(1, key, 1000);
    history.record(2, key, 60000);
    expect(history.size).toBe(1);
  });

  it('tras deshacer no se funde con lo anterior', () => {
    const history = new History<number>();
    const key = { id: 'a' };
    history.record(1, key, 1000);
    history.undo(2, );
    history.record(1, key, 1001);
    expect(history.size).toBe(1);
    expect(history.undo(2)).toBe(1);
  });

  it('sin clave cada cambio es un paso', () => {
    const history = new History<number>();
    history.record(1);
    history.record(2);
    expect(history.size).toBe(2);
  });

  it('sellar corta la fusión', () => {
    const history = new History<number>();
    const key = { id: 'a', sticky: true };
    history.record(1, key, 1000);
    history.seal();
    history.record(2, key, 1001);
    expect(history.size).toBe(2);
  });
});
