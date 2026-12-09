import { describe, expect, it } from 'vitest';
import { checkLock, createLock, isLock, validLock } from './lock';

describe('clave secreta de Pedidos', () => {
  it('solo la clave correcta abre; la clave no se guarda', async () => {
    const lock = await createLock('Pines-Imperial-2026', 2000);
    expect(isLock(lock)).toBe(true);
    expect(JSON.stringify(lock)).not.toContain('Pines');
    expect(await checkLock(lock, 'Pines-Imperial-2026')).toBe(true);
    expect(await checkLock(lock, 'pines-imperial-2026')).toBe(false);
    expect(await checkLock(lock, '')).toBe(false);
  });

  it('la misma clave da huellas distintas (sal al azar)', async () => {
    const a = await createLock('clave123', 2000);
    const b = await createLock('clave123', 2000);
    expect(a.hash).not.toBe(b.hash);
  });

  it('pide al menos 6 caracteres sin espacios a los lados', () => {
    expect(validLock('abc')).toBe(false);
    expect(validLock(' abcdef')).toBe(false);
    expect(validLock('abcdef')).toBe(true);
  });
});

describe('límite de intentos de la clave', async () => {
  const { afterFailure, waitLeft, NO_ATTEMPTS } = await import('./attempts');
  it('los primeros 4 fallos no hacen esperar; el 5.º, 30 s, y luego se duplica', () => {
    let state = NO_ATTEMPTS;
    for (let index = 0; index < 4; index++) state = afterFailure(state, 0);
    expect(waitLeft(state, 0)).toBe(0);
    state = afterFailure(state, 0);
    expect(waitLeft(state, 0)).toBe(30_000);
    state = afterFailure(state, 0);
    expect(waitLeft(state, 0)).toBe(60_000);
    expect(waitLeft(state, 60_000)).toBe(0);
  });
  it('nunca más de una hora', () => {
    let state = NO_ATTEMPTS;
    for (let index = 0; index < 30; index++) state = afterFailure(state, 0);
    expect(waitLeft(state, 0)).toBe(60 * 60 * 1000);
  });
});
