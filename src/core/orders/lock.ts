// Clave secreta de Pedidos (versión 1.2.4): abre los pedidos en línea donde no está la cuenta de
// Google de la persona (la app del celular o el modo invitado). Nunca se guarda la clave: solo una
// huella PBKDF2-SHA256 con sal al azar. Puro (usa WebCrypto, que existe en el navegador y en Node).

export interface OrdersLock {
  salt: string;
  hash: string;
  iterations: number;
}

export const LOCK_ITERATIONS = 210_000;
export const MIN_LOCK_LENGTH = 6;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function derive(secret: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** ¿Sirve como clave? Al menos 6 caracteres sin espacios a los lados. */
export function validLock(secret: string): boolean {
  return secret.trim().length >= MIN_LOCK_LENGTH && secret === secret.trim();
}

export async function createLock(secret: string, iterations = LOCK_ITERATIONS): Promise<OrdersLock> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toBase64(salt), hash: toBase64(await derive(secret, salt, iterations)), iterations };
}

/** Compara sin cortar a la primera diferencia (para no dar pistas por el tiempo). */
export async function checkLock(lock: OrdersLock, secret: string): Promise<boolean> {
  const expected = fromBase64(lock.hash);
  const actual = await derive(secret, fromBase64(lock.salt), lock.iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < actual.length; index++) diff |= (actual[index] as number) ^ (expected[index] as number);
  return diff === 0;
}

export function isLock(value: unknown): value is OrdersLock {
  const raw = value as Partial<OrdersLock> | null;
  return !!raw && typeof raw.salt === 'string' && typeof raw.hash === 'string' && typeof raw.iterations === 'number' && raw.iterations >= 1000;
}
