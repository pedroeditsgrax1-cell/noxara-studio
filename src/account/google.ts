// Inicio de sesión con Google (versión 1.2.2).
// En la web se usa el botón oficial de Google (Google Identity Services). La app de escritorio
// no puede mostrarlo (su dirección es app://), así que abre la web en el navegador y recibe el
// resultado en este mismo equipo (ver desktop/src/main.cjs).
import { GOOGLE_CLIENT_ID } from '../config/google';
import type { Profile } from './session';

interface CredentialResponse {
  credential?: string;
}

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: Record<string, unknown>): void;
      renderButton(element: HTMLElement, options: Record<string, unknown>): void;
      disableAutoSelect(): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
    /** Lo que expone la app de escritorio (desktop/src/preload.cjs). */
    noxaraEscritorio?: {
      iniciarSesionGoogle(clientId: string): Promise<Profile>;
    };
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleIdentity> | null = null;

function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!loading) {
    loading = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.onload = () => (window.google ? resolve(window.google) : reject(new Error('google-unavailable')));
      script.onerror = () => {
        loading = null;
        reject(new Error('google-unavailable'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

function base64UrlDecode(part: string): string {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Lee el perfil que manda Google. Comprueba que el pase es para Noxara, de Google, vigente y con el
 * correo verificado. No se verifica la firma aquí: la cuenta solo separa proyectos en este equipo
 * (nada viaja a un servidor), y quien usa la computadora ya puede ver sus archivos.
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

/** Dibuja el botón oficial «Continuar con Google» y avisa con el pase de Google al terminar. */
export async function renderGoogleButton(container: HTMLElement, onCredential: (credential: string) => void, width = 300): Promise<void> {
  const google = await loadGoogle();
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response: CredentialResponse) => {
      if (response.credential) onCredential(response.credential);
    },
    auto_select: false,
    cancel_on_tap_outside: true,
    ux_mode: 'popup',
  });
  container.replaceChildren();
  // El botón llega dentro de un iframe. Si su esquema de color no coincide con el de la página
  // (oscuro), el navegador le pinta un fondo blanco: se le pone «normal», como su contenido.
  const observer = new MutationObserver(() => {
    for (const frame of container.querySelectorAll('iframe')) frame.style.colorScheme = 'normal';
  });
  observer.observe(container, { childList: true, subtree: true });
  google.accounts.id.renderButton(container, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'left',
    locale: 'es-419',
    width,
  });
}

/** Al cerrar sesión, Google no vuelve a elegir la cuenta sola. */
export function forgetGoogleChoice(): void {
  try {
    window.google?.accounts.id.disableAutoSelect();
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
 * devuelve el pase a este mismo equipo (127.0.0.1) y a un puerto con número válido.
 */
export function desktopLoginRequest(search: string): { port: number; state: string } | null {
  const params = new URLSearchParams(search);
  const port = Number(params.get('escritorio-login'));
  const state = params.get('state') ?? '';
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  if (!/^[a-f0-9]{32}$/.test(state)) return null;
  return { port, state };
}

export function desktopCallbackUrl(request: { port: number; state: string }, credential: string): string {
  const query = new URLSearchParams({ state: request.state, credential });
  return `http://127.0.0.1:${request.port}/callback?${query.toString()}`;
}
