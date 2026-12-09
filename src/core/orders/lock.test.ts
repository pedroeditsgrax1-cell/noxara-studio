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
