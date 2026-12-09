// Versión 1.2.4: quién puede ver los pedidos en línea. Con la cuenta de Google de la persona pasa
// directo; sin ella (app del celular o invitado) hace falta su clave secreta. Una vez abierta, se
// queda abierta mientras la app siga abierta.
import { create } from 'zustand';
import { readSession } from '../../account/session';
import { afterFailure, NO_ATTEMPTS, waitLeft, type Attempts } from '../../core/orders/attempts';
import { checkLock, createLock, validLock } from '../../core/orders/lock';
import { loadOrdersLock, saveOrdersLock } from '../../storage/orders';

export type GateStatus = 'checking' | 'open' | 'locked' | 'no-lock';

export const useGate = create<{ status: GateStatus }>(() => ({ status: 'checking' }));

const OPEN_KEY = 'noxara:pedidos-abiertos';

function rememberedOpen(): boolean {
  try {
    return sessionStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    sessionStorage.setItem(OPEN_KEY, '1');
  } catch {
    // Sin almacenamiento de sesión: se vuelve a pedir la clave al recargar.
  }
}

/** ¿Hay sesión con la cuenta de Google? Ahí no se pide clave. */
export function trustedSession(): boolean {
  return readSession()?.kind === 'google';
}

export async function checkGate(): Promise<GateStatus> {
  let status: GateStatus;
  if (trustedSession() || rememberedOpen()) status = 'open';
  else status = (await loadOrdersLock().catch(() => null)) ? 'locked' : 'no-lock';
  useGate.setState({ status });
  return status;
}

export function gateOpen(): boolean {
  return useGate.getState().status === 'open' || trustedSession() || rememberedOpen();
}

const ATTEMPTS_KEY = 'noxara:pedidos-intentos';

function readAttempts(): Attempts {
  try {
    const raw = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? 'null') as Partial<Attempts> | null;
    return raw && typeof raw.failures === 'number' && typeof raw.lockedUntil === 'number' ? { failures: raw.failures, lockedUntil: raw.lockedUntil } : NO_ATTEMPTS;
  } catch {
    return NO_ATTEMPTS;
  }
}

function writeAttempts(state: Attempts): void {
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state));
  } catch {
    // Sin almacenamiento el límite dura mientras la app siga abierta.
  }
}

let attempts = readAttempts();

/** Versión 1.2.5: milisegundos que faltan para poder volver a intentar (0 si ya se puede). */
export function gateWait(now = Date.now()): number {
  return waitLeft(attempts, now);
}

export async function unlockGate(secret: string): Promise<boolean> {
  if (gateWait() > 0) return false;
  const lock = await loadOrdersLock();
  if (!lock || !(await checkLock(lock, secret))) {
    attempts = afterFailure(attempts, Date.now());
    writeAttempts(attempts);
    return false;
  }
  attempts = NO_ATTEMPTS;
  writeAttempts(attempts);
  remember();
  useGate.setState({ status: 'open' });
  return true;
}

/** Crea la clave (solo la primera vez en este aparato) y abre. */
export async function createGate(secret: string): Promise<boolean> {
  if (!validLock(secret) || (await loadOrdersLock())) return false;
  await saveOrdersLock(await createLock(secret));
  remember();
  useGate.setState({ status: 'open' });
  return true;
}
