// Versión 1.2.2: cuentas de Google e invitado.
import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME } from '../storage/db';
import { GUEST_DB, baseOwner, clearSession, databaseFor, readSession, saveGoogleSession, startGuestSession } from './session';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}

const ana = { sub: '1001', email: 'ana@gmail.com', name: 'Ana', picture: 'https://lh3.googleusercontent.com/a/x' };
const beto = { sub: '2002', email: 'beto@gmail.com', name: 'Beto', picture: null };

beforeEach(() => {
  Object.assign(globalThis, { localStorage: new MemoryStorage(), sessionStorage: new MemoryStorage() });
});

describe('cuentas', () => {
  it('sin sesión pide elegir; con Google la recuerda', () => {
    expect(readSession()).toBeNull();
    saveGoogleSession(ana);
    expect(readSession()).toEqual({ kind: 'google', ...ana });
    clearSession();
    expect(readSession()).toBeNull();
  });

  it('el invitado vive solo en la sesión y usa su propia base', () => {
    startGuestSession();
    expect(readSession()).toEqual({ kind: 'guest' });
    expect(databaseFor({ kind: 'guest' })).toBe(GUEST_DB);
    // Cerrar la app borra sessionStorage: la próxima vez vuelve a preguntar.
    Object.assign(globalThis, { sessionStorage: new MemoryStorage() });
    expect(readSession()).toBeNull();
  });

  it('la primera cuenta se queda con la base de siempre; las demás tienen la suya', () => {
    expect(databaseFor({ kind: 'google', ...ana })).toBe(DB_NAME);
    expect(baseOwner()).toBe('1001');
    expect(databaseFor({ kind: 'google', ...beto })).toBe('noxara-cuenta-2002');
    expect(databaseFor({ kind: 'google', ...ana })).toBe(DB_NAME);
  });

  it('una sesión guardada con datos raros no cuenta', () => {
    localStorage.setItem('noxara.cuenta', '{"sub":"../x","email":"a"}');
    expect(readSession()).toBeNull();
    localStorage.setItem('noxara.cuenta', 'no es json');
    expect(readSession()).toBeNull();
  });
});
