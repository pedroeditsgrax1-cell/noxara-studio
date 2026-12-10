import { beforeEach, describe, expect, it } from 'vitest';
import {
  COOKIE,
  claveCorrecta,
  firmar,
  galletaValida,
  leerGalleta,
  olvidarIntentos,
  paginaDeEntrada,
  puertaFamiliar,
  rutaPublica,
  rutaSegura,
} from './puerta';

const CLAVE = 'familia-secreta-123';
const SITE = 'https://noxara-studio.vercel.app';
const AHORA = Date.UTC(2026, 11, 10);

function get(path: string, init: { cookie?: string; accept?: string } = {}): Request {
  const headers = new Headers();
  if (init.cookie) headers.set('cookie', init.cookie);
  if (init.accept) headers.set('accept', init.accept);
  return new Request(`${SITE}${path}`, { headers });
}

function post(clave: string, volver = '/', ip = '1.2.3.4'): Request {
  const body = new URLSearchParams({ clave, volver });
  return new Request(`${SITE}/familia/entrar`, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': ip },
  });
}

async function galletaDe(response: Response): Promise<string> {
  const header = response.headers.get('set-cookie') ?? '';
  return header.split(';')[0] ?? '';
}

describe('puerta familiar', () => {
  beforeEach(() => olvidarIntentos());

  it('sin clave en Vercel deja pasar todo (como antes)', async () => {
    expect(await puertaFamiliar(get('/'), undefined, AHORA)).toBeUndefined();
    expect(await puertaFamiliar(get('/assets/app.js'), '', AHORA)).toBeUndefined();
  });

  it('sin galleta pide la clave en las páginas y no manda la app', async () => {
    const response = await puertaFamiliar(get('/proyectos?x=1', { accept: 'text/html' }), CLAVE, AHORA);
    expect(response?.status).toBe(401);
    const text = await response!.text();
    expect(text).toContain('Clave familiar');
    expect(text).toContain('value="/proyectos?x=1"');
    expect(text).not.toContain(CLAVE);
    expect(response!.headers.get('cache-control')).toBe('no-store');
  });

  it('sin galleta tampoco salen los archivos de la app', async () => {
    const response = await puertaFamiliar(get('/assets/index-abc.js', { accept: '*/*' }), CLAVE, AHORA);
    expect(response?.status).toBe(401);
    expect(await response!.text()).toBe('Solo para la familia.');
    expect((await puertaFamiliar(get('/version.json'), CLAVE, AHORA))?.status).toBe(401);
  });

  it('sin galleta, el service worker que se instala se quita solo', async () => {
    const response = await puertaFamiliar(get('/sw.js'), CLAVE, AHORA);
    expect(response?.status).toBe(200);
    const text = await response!.text();
    expect(text).toContain('unregister');
    expect(text).toContain("startsWith('noxara-')");
  });

  it('deja abiertas /api, los iconos y las páginas legales', async () => {
    for (const path of ['/api/tally', '/marca/favicon.svg', '/privacidad.html', '/condiciones.html']) {
      expect(rutaPublica(path)).toBe(true);
      expect(await puertaFamiliar(get(path), CLAVE, AHORA)).toBeUndefined();
    }
    expect(rutaPublica('/apix')).toBe(false);
  });

  it('con la clave correcta da una galleta que abre la app', async () => {
    const response = await puertaFamiliar(post(CLAVE, '/pedidos'), CLAVE, AHORA);
    expect(response?.status).toBe(303);
    expect(response!.headers.get('location')).toBe('/pedidos');
    const header = response!.headers.get('set-cookie') ?? '';
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Secure');
    expect(header).toContain('SameSite=Lax');
    expect(header).not.toContain(CLAVE);
    const cookie = await galletaDe(response!);
    expect(cookie.startsWith(`${COOKIE}=v1.`)).toBe(true);
    expect(await puertaFamiliar(get('/', { cookie: `otra=1; ${cookie}` }), CLAVE, AHORA)).toBeUndefined();
    expect(await puertaFamiliar(get('/sw.js', { cookie }), CLAVE, AHORA)).toBeUndefined();
  });

  it('con la clave equivocada no da galleta', async () => {
    const response = await puertaFamiliar(post('otra-clave'), CLAVE, AHORA);
    expect(response?.status).toBe(401);
    expect(response!.headers.get('set-cookie')).toBeNull();
    expect(await response!.text()).toContain('Esa no es la clave');
  });

  it('frena a quien intenta adivinar', async () => {
    for (let i = 0; i < 10; i++) expect((await puertaFamiliar(post('mal'), CLAVE, AHORA))?.status).toBe(401);
    expect((await puertaFamiliar(post(CLAVE), CLAVE, AHORA))?.status).toBe(429);
    // Otra dirección no se ve afectada.
    expect((await puertaFamiliar(post(CLAVE, '/', '5.6.7.8'), CLAVE, AHORA))?.status).toBe(303);
  });

  it('cambiar la clave en Vercel saca a todos', async () => {
    const cookie = await galletaDe((await puertaFamiliar(post(CLAVE), CLAVE, AHORA))!);
    expect((await puertaFamiliar(get('/', { cookie }), 'clave-nueva-456', AHORA))?.status).toBe(401);
  });

  it('una clave corta en Vercel no abre nada y lo avisa', async () => {
    const response = await puertaFamiliar(get('/'), '1234', AHORA);
    expect(response?.status).toBe(401);
    expect(await response!.text()).toContain('muy corta');
    expect((await puertaFamiliar(post('1234'), '1234', AHORA))?.status).toBe(503);
  });

  it('no manda a otro sitio después de entrar', async () => {
    for (const volver of ['https://malo.example', '//malo.example', '/\\malo.example']) {
      const response = await puertaFamiliar(post(CLAVE, volver, `9.9.9.${volver.length}`), CLAVE, AHORA);
      expect(response!.headers.get('location')).toBe('/');
    }
    expect(rutaSegura('/editor?id=3')).toBe('/editor?id=3');
  });

  it('la entrada solo acepta POST', async () => {
    const response = await puertaFamiliar(get('/familia/entrar'), CLAVE, AHORA);
    expect(response?.status).toBe(303);
  });
});

describe('galleta firmada', () => {
  it('vence', async () => {
    const vence = Math.floor(AHORA / 1000) + 60;
    const valor = await firmar(CLAVE, vence);
    expect(await galletaValida(CLAVE, valor, AHORA)).toBe(true);
    expect(await galletaValida(CLAVE, valor, (vence + 1) * 1000)).toBe(false);
  });

  it('no se puede alargar ni inventar', async () => {
    const vence = Math.floor(AHORA / 1000) + 60;
    const [version, , firma] = (await firmar(CLAVE, vence)).split('.');
    expect(await galletaValida(CLAVE, `${version}.${vence + 999999}.${firma}`, AHORA)).toBe(false);
    expect(await galletaValida(CLAVE, 'v1.9999999999.abc', AHORA)).toBe(false);
    expect(await galletaValida(CLAVE, null, AHORA)).toBe(false);
    expect(await galletaValida(CLAVE, 'basura', AHORA)).toBe(false);
  });

  it('lee la galleta entre otras', () => {
    const request = get('/', { cookie: `a=1; ${COOKIE}=v1.2.x; b=2` });
    expect(leerGalleta(request)).toBe('v1.2.x');
    expect(leerGalleta(get('/'))).toBeNull();
  });

  it('compara claves', async () => {
    expect(await claveCorrecta(CLAVE, CLAVE)).toBe(true);
    expect(await claveCorrecta(`${CLAVE} `, CLAVE)).toBe(false);
  });

  it('la página escapa lo que lleva', () => {
    expect(paginaDeEntrada('/"><script>')).not.toContain('<script>');
  });
});
