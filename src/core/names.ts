import { NoxaraError } from './errors';

export const MAX_NAME_LENGTH = 120;

/** Limpia un nombre escrito por la persona o lanza un error amable. */
export function cleanName(input: string): string {
  const name = input.trim().replace(/\s+/g, ' ');
  if (name === '') throw new NoxaraError('name-required');
  if (name.length > MAX_NAME_LENGTH) throw new NoxaraError('name-too-long');
  return name;
}

/** Para nombres que no escribe la persona ahora: recorta en vez de fallar. */
export function fitName(input: string, fallback: string): string {
  const name = input.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH).trim();
  return name === '' ? fallback : name;
}

const compare = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-MX');

/**
 * Mejora, bloque 4: un nombre que no repite ninguno de `taken` (sin distinguir mayúsculas).
 * «Historia» ya existe → «Historia 2»; si también, «Historia 3». Si el nombre ya acaba en un número
 * de esa serie («Historia 2»), se sigue la serie desde su base.
 */
export function uniqueName(wanted: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map(compare));
  const name = fitName(wanted, wanted.trim() || '—');
  if (!used.has(compare(name))) return name;
  const match = /^(.*\S)\s+(\d{1,6})$/.exec(name);
  const base = match?.[1] && used.has(compare(match[1])) ? match[1] : name;
  for (let n = 2; n < 100000; n += 1) {
    const suffix = ` ${n}`;
    const candidate = `${base.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(compare(candidate))) return candidate;
  }
  return name;
}
