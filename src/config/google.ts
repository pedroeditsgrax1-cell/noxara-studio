// Inicio de sesión con Google (versión 1.2.2).
//
// El «ID de cliente» se crea gratis en Google Cloud (ver docs/cuentas-google.md). No es secreto:
// Google lo muestra en cada inicio de sesión. Mientras esté vacío, Noxara funciona como antes
// (sin pantalla de cuentas), para que nadie se quede sin entrar a sus proyectos.
export const GOOGLE_CLIENT_ID = '74353932358-hm8aulgqdjdmfsqjkmvponjeki0iqgjd.apps.googleusercontent.com';

/** Dirección de la web publicada: la app de escritorio abre ahí el inicio de sesión con Google. */
export const WEB_APP_URL = 'https://noxara-studio.vercel.app';

export function googleConfigured(): boolean {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID);
}
