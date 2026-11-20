import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosaver, type AutosaverOptions, type SaveOutcome, type SaveStatus } from './autosave';

function setup(overrides: Partial<AutosaverOptions> = {}) {
  const statuses: SaveStatus[] = [];
  const save = vi.fn<(seq: number) => Promise<SaveOutcome>>(async () => 'saved');
  const saver = new Autosaver({
    save,
    isBlocked: () => false,
    onStatus: (status) => statuses.push(status),
    delayMs: 800,
    retryMs: 1000,
    maxRetryMs: 4000,
    ...overrides,
  });
  return { saver, save, statuses };
}

describe('autoguardado', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('espera a que dejes de editar', async () => {
    const { saver, save } = setup();
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(500);
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(2);
    expect(saver.isDirty).toBe(false);
  });

  it('informa guardando y guardado de verdad', async () => {
    const { saver, statuses } = setup();
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    expect(statuses).toEqual(['pending', 'saving', 'saved']);
  });

  it('no guarda durante un gesto', async () => {
    let dragging = true;
    const { saver, save } = setup({ isBlocked: () => dragging });
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
    dragging = false;
    await vi.advanceTimersByTimeAsync(200);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('nunca solapa dos guardados y guarda lo que llegó durante el primero', async () => {
    let finish: (value: SaveOutcome) => void = () => undefined;
    let running = 0;
    let peak = 0;
    const { saver, save } = setup();
    save.mockImplementation(
      () =>
        new Promise<SaveOutcome>((resolve) => {
          running += 1;
          peak = Math.max(peak, running);
          finish = (value) => {
            running -= 1;
            resolve(value);
          };
        }),
    );
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
    finish('saved');
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    finish('saved');
    await vi.advanceTimersByTimeAsync(0);
    expect(peak).toBe(1);
    expect(saver.isDirty).toBe(false);
  });

  it('un fallo se muestra, no borra nada y se reintenta con espera creciente', async () => {
    const error = new Error('sin espacio');
    const { saver, save, statuses } = setup();
    save.mockRejectedValueOnce(error).mockRejectedValueOnce(error);
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    expect(statuses.at(-1)).toBe('error');
    expect(saver.isDirty).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('reintentar a mano no espera', async () => {
    const { saver, save } = setup();
    save.mockRejectedValueOnce(new Error('x'));
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    saver.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('un conflicto detiene los guardados hasta que se resuelva', async () => {
    const { saver, save, statuses } = setup();
    save.mockResolvedValueOnce('conflict');
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    expect(statuses.at(-1)).toBe('conflict');
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
    saver.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('forzar el guardado no espera y funciona aunque haya un gesto', async () => {
    const { saver, save } = setup({ isBlocked: () => true });
    saver.markDirty();
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.isDirty).toBe(false);
  });

  it('forzar sin cambios no guarda', async () => {
    const { saver, save } = setup();
    await saver.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('forzar espera al guardado en curso y guarda lo último', async () => {
    let finish: () => void = () => undefined;
    const { saver, save } = setup();
    save.mockImplementationOnce(
      () =>
        new Promise<SaveOutcome>((resolve) => {
          finish = () => resolve('saved');
        }),
    );
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(800);
    saver.markDirty();
    const flushed = saver.flush();
    finish();
    await flushed;
    expect(save).toHaveBeenLastCalledWith(2);
    expect(saver.isDirty).toBe(false);
  });

  it('al cerrar no quedan temporizadores', async () => {
    const { saver, save } = setup();
    saver.markDirty();
    saver.close();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });
});
