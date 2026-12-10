// Versión 1.2.4: actualizar la app de Android. Casi todo se actualiza solo (la app abre la web
// publicada). Solo si cambia el «cascarón» nativo (permisos, icono, versión de Capacitor…) hace
// falta instalar una APK nueva: entonces se sube ANDROID_SHELL aquí (scripts/android.sh lo lee de
// este archivo), y las apps con un cascarón más viejo muestran un aviso con el botón para descargarla.
// Versión 1.3.0: cascarón 2 = Capacitor 9 con la firma fija (pide Android 8 o más nuevo).
export const ANDROID_SHELL = 2;
/** Android más viejo que puede instalar la APK actual (Capacitor 9 pide Android 8, API 26). */
export const ANDROID_MIN_VERSION = 8;
export const ANDROID_APK_URL = 'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO.apk';

/** El cascarón instalado, según la marca que pone en su navegador (las APK de antes no la traen: 1). */
export function installedAndroidShell(userAgent: string): number {
  const match = /NoxaraShell\/(\d+)/.exec(userAgent);
  return match ? Number(match[1]) : 1;
}

/** La versión de Android del celular, según su navegador (`null` si no la dice). */
export function androidVersion(userAgent: string): number | null {
  const match = /Android (\d+)/.exec(userAgent);
  return match ? Number(match[1]) : null;
}

export function androidUpdateNeeded(userAgent: string, latest = ANDROID_SHELL): boolean {
  // En Android 6 y 7 la APK nueva no se instala: ahí no se avisa y la app que ya tienen sigue funcionando.
  const version = androidVersion(userAgent);
  if (version !== null && version < ANDROID_MIN_VERSION) return false;
  return installedAndroidShell(userAgent) < latest;
}
