// Versión 1.2.4: quién puede ver los pedidos en línea. Con la cuenta de Google de la persona pasa
// directo; sin ella (app del celular o invitado) hace falta su clave secreta. Una vez abierta, se
// queda abierta mientras la app siga abierta.
import { create } from 'zustand';
import { readSession } from '../../account/session';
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

export async function unlockGate(secret: string): Promise<boolean> {
  const lock = await loadOrdersLock();
  if (!lock || !(await checkLock(lock, secret))) return false;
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
