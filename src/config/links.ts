// Enlaces públicos de la app. Si cambia el repositorio o el nombre del instalador, solo se toca aquí.

/** Descarga directa del instalador de Windows de la última versión publicada. */
export const WINDOWS_DOWNLOAD_URL =
  'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO-Setup.exe';

/** Página con todas las versiones publicadas y sus notas. */
export const RELEASES_URL = 'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest';

/**
 * Buzón de quejas y sugerencias (mejora, bloque 8): formulario de Google de la persona autora.
 * Se envía con POST y `mode: 'no-cors'` (la respuesta es opaca). Los campos están en `core/feedback.ts`.
 */
export const FEEDBACK_POST_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdltkk8AE8VxzXTV6dvm6m-9Z2dDBxLj1C8BDwbZRXiaVfcVw/formResponse';

/** El mismo formulario para abrirlo en el navegador si el envío desde la app no funciona. */
export const FEEDBACK_VIEW_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdltkk8AE8VxzXTV6dvm6m-9Z2dDBxLj1C8BDwbZRXiaVfcVw/viewform';

/** La app de escritorio sirve esta misma web con el protocolo propio `app://`. */
export function isDesktopApp(): boolean {
  return typeof location !== 'undefined' && location.protocol === 'app:';
}
