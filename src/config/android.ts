// Versión 1.2.4: actualizar la app de Android. Casi todo se actualiza solo (la app abre la web
// publicada). Solo si cambia el «cascarón» nativo (permisos, icono, versión de Capacitor…) hace
// falta instalar una APK nueva: entonces se sube ANDROID_SHELL aquí (scripts/android.sh lo lee de
// este archivo), y las apps con un cascarón más viejo muestran un aviso con el botón para descargarla.
export const ANDROID_SHELL = 1;
export const ANDROID_APK_URL = 'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO.apk';

/** El cascarón instalado, según la marca que pone en su navegador (las APK de antes no la traen: 1). */
export function installedAndroidShell(userAgent: string): number {
  const match = /NoxaraShell\/(\d+)/.exec(userAgent);
  return match ? Number(match[1]) : 1;
}

export function androidUpdateNeeded(userAgent: string, latest = ANDROID_SHELL): boolean {
  return installedAndroidShell(userAgent) < latest;
}
