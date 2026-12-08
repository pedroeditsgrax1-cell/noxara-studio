// Versión 1.2.2: lectura del pase de Google y la página que usa la app de escritorio.
import { describe, expect, it, vi } from 'vitest';
import { desktopCallbackUrl, desktopLoginRequest, isCancelled, profileFromAccessToken, profileFromCredential } from './google';

vi.mock('../config/google', () => ({ GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com', WEB_APP_URL: 'https://noxara-studio.vercel.app', googleConfigured: () => true }));

function token(claims: Record<string, unknown>): string {
  // Como Google: el JSON va en UTF-8 y luego en base64url.
  const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode(claims)}.firma`;
}

const NOW = 1_800_000_000_000;
const good = {
  iss: 'https://accounts.google.com',
  aud: '123-abc.apps.googleusercontent.com',
  sub: '1001',
  email: 'ana@gmail.com',
  email_verified: true,
  name: 'Ana Pérez',
  picture: 'https://lh3.googleusercontent.com/a/x',
  exp: NOW / 1000 + 3600,
};

describe('pase de Google', () => {
  it('lee el perfil (con acentos) de un pase válido', () => {
    expect(profileFromCredential(token(good), NOW)).toEqual({ sub: '1001', email: 'ana@gmail.com', name: 'Ana Pérez', picture: good.picture });
  });

  it('rechaza pases de otra app, vencidos, sin correo verificado o rotos', () => {
    expect(() => profileFromCredential(token({ ...good, aud: 'otro.apps.googleusercontent.com' }), NOW)).toThrow();
    expect(() => profileFromCredential(token({ ...good, exp: NOW / 1000 - 1 }), NOW)).toThrow();
    expect(() => profileFromCredential(token({ ...good, email_verified: false }), NOW)).toThrow();
    expect(() => profileFromCredential(token({ ...good, iss: 'https://malo.example' }), NOW)).toThrow();
    expect(() => profileFromCredential('no-es-un-pase', NOW)).toThrow();
  });
});

describe('inicio de sesión de la app de escritorio', () => {
  const state = 'a'.repeat(32);

  it('acepta solo un puerto válido y una clave con forma correcta', () => {
    expect(desktopLoginRequest(`?escritorio-login=51234&state=${state}`)).toEqual({ port: 51234, state });
    expect(desktopLoginRequest(`?escritorio-login=80&state=${state}`)).toBeNull();
    expect(desktopLoginRequest(`?escritorio-login=abc&state=${state}`)).toBeNull();
    expect(desktopLoginRequest('?escritorio-login=51234&state=corta')).toBeNull();
    expect(desktopLoginRequest('')).toBeNull();
  });

  it('devuelve el pase solo a este mismo equipo', () => {
    const url = new URL(desktopCallbackUrl({ port: 51234, state }, 'x.y.z'));
    expect(url.origin).toBe('http://127.0.0.1:51234');
    expect(url.pathname).toBe('/callback');
    expect(url.searchParams.get('state')).toBe(state);
    expect(url.searchParams.get('credential')).toBe('x.y.z');
  });
});

describe('permiso de Google (ventana de Google)', () => {
  const reply = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;
  const fetcher = (aud: string, user: Record<string, unknown>) =>
    (async (url: RequestInfo | URL) => (String(url).includes('tokeninfo') ? reply({ aud }) : reply(user))) as typeof fetch;
  const user = { sub: '1001', email: 'ana@gmail.com', email_verified: true, name: 'Ana Pérez', picture: 'https://lh3.googleusercontent.com/a/x' };

  it('lee el perfil si el permiso es para Noxara', async () => {
    await expect(profileFromAccessToken('pase', fetcher('123-abc.apps.googleusercontent.com', user))).resolves.toEqual({
      sub: '1001',
      email: 'ana@gmail.com',
      name: 'Ana Pérez',
      picture: user.picture,
    });
  });

  it('rechaza permisos de otra app o sin correo verificado', async () => {
    await expect(profileFromAccessToken('pase', fetcher('otro.apps.googleusercontent.com', user))).rejects.toThrow();
    await expect(profileFromAccessToken('pase', fetcher('123-abc.apps.googleusercontent.com', { ...user, email_verified: false }))).rejects.toThrow();
  });

  it('cerrar la ventana de Google no cuenta como error', () => {
    expect(isCancelled(new Error('popup_closed'))).toBe(true);
    expect(isCancelled(new Error('google-invalid'))).toBe(false);
  });
});
