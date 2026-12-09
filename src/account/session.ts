// Cuentas (versión 1.2.2): con Google, o como invitado.
//
// - Con Google: los proyectos se guardan en esta computadora, en una base propia de esa cuenta.
//   La primera cuenta que entra se queda con la base de siempre: así los proyectos que ya había
//   aparecen en su cuenta.
// - Invitado: una base aparte que se borra. La sesión vive en sessionStorage, que el navegador (o
//   la app de escritorio) olvida al cerrar; al volver a abrir, la base del invitado se borra.
import { DB_NAME } from '../storage/db';

export interface Profile {
  /** Identificador de Google de la cuenta (no cambia aunque cambie el correo). */
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

export type Session = { kind: 'guest' } | ({ kind: 'google' } & Profile);

const ACCOUNT_KEY = 'noxara.cuenta';
const GUEST_KEY = 'noxara.invitado';
const OWNER_KEY = 'noxara.cuenta.base';
export const GUEST_DB = 'noxara-invitado';

function read(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(storage: Storage | undefined, key: string, value: string | null): void {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Sin almacenamiento la sesión dura solo hasta recargar.
  }
}

const local = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage);
const session = (): Storage | undefined => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage);

function parseProfile(text: string | null): Profile | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<Profile>;
    if (typeof value.sub !== 'string' || !/^[\w-]{1,128}$/.test(value.sub)) return null;
    if (typeof value.email !== 'string') return null;
    return {
      sub: value.sub,
      email: value.email,
      name: typeof value.name === 'string' && value.name.trim() !== '' ? value.name : value.email,
      picture: typeof value.picture === 'string' && value.picture.startsWith('https://') ? value.picture : null,
    };
  } catch {
    return null;
  }
}

export function readSession(): Session | null {
  const profile = parseProfile(read(local(), ACCOUNT_KEY));
  if (profile) return { kind: 'google', ...profile };
  if (read(session(), GUEST_KEY) === '1') return { kind: 'guest' };
  return null;
}

export function saveGoogleSession(profile: Profile): void {
  write(local(), ACCOUNT_KEY, JSON.stringify(profile));
  write(session(), GUEST_KEY, null);
}

export function startGuestSession(): void {
  write(session(), GUEST_KEY, '1');
}

export function clearSession(): void {
  write(local(), ACCOUNT_KEY, null);
  write(session(), GUEST_KEY, null);
}

/** ¿Alguna cuenta se quedó ya con la base de siempre? (si no, quien entre primero la recibe). */
export function baseOwner(): string | null {
  return read(local(), OWNER_KEY);
}

/** Nombre de la base de esta sesión. La primera cuenta de Google se queda con la de siempre. */
export function databaseFor(current: Session): string {
  if (current.kind === 'guest') return GUEST_DB;
  const owner = baseOwner();
  if (!owner) {
    write(local(), OWNER_KEY, current.sub);
    return DB_NAME;
  }
  return owner === current.sub ? DB_NAME : `noxara-cuenta-${current.sub.replace(/[^\w-]/g, '')}`;
}
