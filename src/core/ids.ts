// Identificadores aleatorios. getRandomValues también funciona fuera de HTTPS.
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

export function newId(length = 21): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let id = '';
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return id;
}

/** Forma segura de un id: se usa también para validar rutas dentro de .noxara. */
export const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
