// Versión 1.2.5: límite de intentos de la clave secreta. Tras 5 fallos seguidos hay que esperar,
// y cada fallo más duplica la espera (30 s, 1 min, 2 min… hasta 1 hora). Puro.

export interface Attempts {
  failures: number;
  /** Hasta cuándo (ms) no se puede volver a intentar. */
  lockedUntil: number;
}

export const FREE_TRIES = 5;
const FIRST_WAIT_MS = 30_000;
const MAX_WAIT_MS = 60 * 60 * 1000;

export function waitLeft(state: Attempts, now: number): number {
  return Math.max(0, state.lockedUntil - now);
}

export function afterFailure(state: Attempts, now: number): Attempts {
  const failures = state.failures + 1;
  if (failures < FREE_TRIES) return { failures, lockedUntil: 0 };
  const wait = Math.min(MAX_WAIT_MS, FIRST_WAIT_MS * 2 ** (failures - FREE_TRIES));
  return { failures, lockedUntil: now + wait };
}

export const NO_ATTEMPTS: Attempts = { failures: 0, lockedUntil: 0 };
