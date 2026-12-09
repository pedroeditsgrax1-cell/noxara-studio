// Inicio de sesión con Google (versión 1.2.2).
// En la web se abre la ventana de Google (Google Identity Services, sin el botón en iframe, que en
// los temas oscuros sale con un recuadro blanco). La app de escritorio no puede abrirla (su
// dirección es app://): abre la web en el navegador y recibe el resultado en este mismo equipo
// (ver desktop/src/main.cjs).
import { GOOGLE_CLIENT_ID } from '../config/google';
import type { Profile } from './session';

interface TokenResponse {
  access_token?: string;
  error?: string;
}

interface TokenClient {
  callback: (response: TokenResponse) => void;
  error_callback?: (error: { type?: string }) => void;
  requestAccessToken(options?: Record<string, unknown>): void;
}

interface GoogleIdentity {
  accounts: {
    id?: { disableAutoSelect(): void };
    oauth2: {
      initTokenClient(options: Record<string, unknown>): TokenClient;
      revoke?(token: string, done?: () => void): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
    /** Lo que expone la app de escritorio (desktop/src/preload.cjs). */
    noxaraEscritorio?: {
      iniciarSesionGoogle(clientId: string): Promise<Profile>;
      /** Versión 1.2.2: descarga una imagen arrastrada desde una página web. */
      descargarImagen?(url: string): Promise<{ bytes: Uint8Array; type: string }>;
      /** Versión 1.2.2: el siguiente .noxara abierto con doble clic (o `null`). */
      tomarArchivoAbierto?(): Promise<{ name: string; bytes: Uint8Array } | null>;
      /** Avisa cuando llega otro archivo con la app abierta. Devuelve cómo dejar de escuchar. */
      alAbrirArchivo?(listener: () => void): () => void;
      /** Versión 1.2.5: ventana de actualización. */
      versionApp?(): Promise<string>;
      alHaberActualizacion?(listener: (info: { version: string; lista: boolean }) => void): () => void;
      actualizarAhora?(): Promise<boolean>;
      buscarActualizacion?(): Promise<{ estado: 'nueva' | 'al-dia' | 'error' | 'sin-actualizador'; version: string }>;
      /** Versión 1.2.5: permiso de Drive (pase de corta duración) para la copia de seguridad. */
      permisoDrive?(clientId: string): Promise<string>;
    };
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPES = 'openid email profile';
/** Versión 1.2.5: copia en Google Drive. Solo deja tocar los archivos que la propia Noxara crea. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
let loading: Promise<GoogleIdentity> | null = null;
let tokenClient: TokenClient | null = null;
let driveClient: TokenClient | null = null;

function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  if (!loading) {
    loading = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google) : reject(new Error('google-unavailable')));
      script.onerror = () => {
        loading = null;
        reject(new Error('google-unavailable'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

/**
 * Carga Google antes del clic: el navegador solo deja abrir la ventana de Google si se abre en el
 * mismo momento del clic, sin esperar a descargar nada.
 */
export async function prepareGoogle(): Promise<void> {
  const google = await loadGoogle();
  tokenClient ??= google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: SCOPES,
    prompt: 'select_account',
    callback: () => undefined,
  });
}

/** Versión 1.2.5: prepara el permiso de Drive (llamar antes del clic, como prepareGoogle). */
export async function prepareDrive(hint?: string): Promise<void> {
  const google = await loadGoogle();
  driveClient ??= google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: DRIVE_SCOPE,
    prompt: '',
    ...(hint ? { hint } : {}),
    callback: () => undefined,
  });
}

/** Versión 1.2.5: pide (desde un clic) el permiso de Drive. Devuelve el pase de corta duración. */
export function requestDriveAccess(): Promise<string> {
  const client = driveClient;
  if (!client) return Promise.reject(new Error('google-unavailable'));
  return new Promise<string>((resolve, reject) => {
    client.callback = (response) => {
      if (response.access_token) resolve(response.access_token);
      else reject(new Error(response.error ?? 'google-cancelled'));
    };
    client.error_callback = (error) => reject(new Error(error.type ?? 'google-cancelled'));
    client.requestAccessToken();
  });
}

/** Con el permiso de Google, lee el perfil y comprueba que el permiso es para Noxara. */
export async function profileFromAccessToken(accessToken: string, fetcher: typeof fetch = fetch): Promise<Profile> {
  const info = await fetcher(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
  if (!info.ok) throw new Error('google-invalid');
  const token = (await info.json()) as { aud?: string; azp?: string };
  if (token.aud !== GOOGLE_CLIENT_ID && token.azp !== GOOGLE_CLIENT_ID) throw new Error('google-invalid');
  const response = await fetcher('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error('google-invalid');
  const user = (await response.json()) as Record<string, unknown>;
  const verified = user.email_verified === true || user.email_verified === 'true';
  if (typeof user.sub !== 'string' || typeof user.email !== 'string' || !verified) throw new Error('google-invalid');
  return {
    sub: user.sub,
    email: user.email,
    name: typeof user.name === 'string' && user.name.trim() !== '' ? user.name : user.email,
    picture: typeof user.picture === 'string' && user.picture.startsWith('https://') ? user.picture : null,
  };
}

/**
 * Abre la ventana de Google. Llamar desde el clic, después de prepareGoogle(). Devuelve el permiso
 * de Google (un pase de acceso de corta duración) sin leer el perfil todavía.
 */
export function requestGoogleAccess(): Promise<string> {
  const client = tokenClient;
  if (!client) return Promise.reject(new Error('google-unavailable'));
  return new Promise<string>((resolve, reject) => {
    client.callback = (response) => {
      if (response.access_token) resolve(response.access_token);
      else reject(new Error(response.error ?? 'google-cancelled'));
    };
    client.error_callback = (error) => reject(new Error(error.type ?? 'google-cancelled'));
    client.requestAccessToken();
  });
}

/** Web: ventana de Google y perfil de la cuenta elegida. */
export async function signInWithGoogle(): Promise<Profile> {
  return profileFromAccessToken(await requestGoogleAccess());
}

/** ¿Cerró la persona la ventana de Google sin elegir cuenta? (no es un error que mostrar). */
export function isCancelled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return message === 'popup_closed' || message === 'google-cancelled' || message === 'access_denied';
}

function base64UrlDecode(part: string): string {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Lee el perfil de un pase de identidad de Google (JWT). Comprueba que es para Noxara, de Google,
 * vigente y con el correo verificado. No se verifica la firma: la cuenta solo separa proyectos en
 * este equipo (nada viaja a un servidor).
 */
export function profileFromCredential(credential: string, now = Date.now()): Profile {
  const [, payload] = credential.split('.');
  if (!payload) throw new Error('google-invalid');
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(base64UrlDecode(payload)) as Record<string, unknown>;
  } catch {
    throw new Error('google-invalid');
  }
  const issuerOk = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
  const audienceOk = claims.aud === GOOGLE_CLIENT_ID;
  const fresh = typeof claims.exp === 'number' && claims.exp * 1000 > now;
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  if (!issuerOk || !audienceOk || !fresh || typeof claims.sub !== 'string' || typeof claims.email !== 'string' || !verified) {
    throw new Error('google-invalid');
  }
  return {
    sub: claims.sub,
    email: claims.email,
    name: typeof claims.name === 'string' && claims.name.trim() !== '' ? claims.name : claims.email,
    picture: typeof claims.picture === 'string' && claims.picture.startsWith('https://') ? claims.picture : null,
  };
}

/** Al cerrar sesión, Google no vuelve a elegir la cuenta sola. */
export function forgetGoogleChoice(): void {
  try {
    window.google?.accounts.id?.disableAutoSelect();
  } catch {
    // Si el script no cargó, no hay nada que olvidar.
  }
}

/** App de escritorio: abre el navegador para iniciar sesión y espera el perfil. */
export function canSignInFromDesktop(): boolean {
  return typeof window.noxaraEscritorio?.iniciarSesionGoogle === 'function';
}

export function signInFromDesktop(): Promise<Profile> {
  const bridge = window.noxaraEscritorio;
  if (!bridge) return Promise.reject(new Error('desktop-outdated'));
  return bridge.iniciarSesionGoogle(GOOGLE_CLIENT_ID);
}

/**
 * Página de la web que abre la app de escritorio: ?escritorio-login=PUERTO&state=CLAVE. Solo
 * devuelve el permiso a este mismo equipo (127.0.0.1) y a un puerto con número válido.
 */
export function desktopLoginRequest(search: string): { port: number; state: string; drive?: boolean } | null {
  const params = new URLSearchParams(search);
  const port = Number(params.get('escritorio-login'));
  const state = params.get('state') ?? '';
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  if (!/^[a-f0-9]{32}$/.test(state)) return null;
  // Versión 1.2.5: la app pide el permiso de Drive para guardar la copia de seguridad.
  return params.get('alcance') === 'drive' ? { port, state, drive: true } : { port, state };
}

export function desktopCallbackUrl(request: { port: number; state: string }, credential: string): string {
  const query = new URLSearchParams({ state: request.state, credential });
  return `http://127.0.0.1:${request.port}/callback?${query.toString()}`;
}
