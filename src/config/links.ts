// Enlaces públicos de la app. Si cambia el repositorio o el nombre del instalador, solo se toca aquí.

/** Descarga directa del instalador de Windows de la última versión publicada. */
export const WINDOWS_DOWNLOAD_URL =
  'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO-Setup.exe';

/** Página con todas las versiones publicadas y sus notas. */
export const RELEASES_URL = 'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest';

/** La app de escritorio sirve esta misma web con el protocolo propio `app://`. */
export function isDesktopApp(): boolean {
  return typeof location !== 'undefined' && location.protocol === 'app:';
}
