// NOXARA solo para la familia.
//
// La web publicada (y la app de Android, que abre esa misma web) pide la «clave familiar» antes de
// mandar la app. La revisa el servidor de Vercel (middleware.ts, en la raíz), no el navegador: sin
// la clave no sale ni el index.html ni el código de la app.
//
// - La clave vive solo en Vercel, en la variable NOXARA_CLAVE_FAMILIAR. Mientras no exista, la web
//   funciona como antes (abierta), para que nadie se quede fuera al juntar este cambio.
// - Al escribirla bien, el equipo recibe una galleta firmada que dura un año. Cambiar la clave en
//   Vercel saca a todos los equipos a la vez (la firma usa la clave misma).
// - Quedan abiertas: las funciones de /api (la de pedidos ya pide su propia llave de Tally y la
//   llama la app de Windows), las páginas legales y los iconos.
// - A quien abrió Noxara antes sin clave, su copia guardada (service worker) se borra la próxima
//   vez que el navegador busque una versión nueva: recibe un service worker que se quita solo.

export const COOKIE = 'noxara_familia';
export const MIN_CLAVE = 8;
const DURACION_S = 365 * 24 * 60 * 60;
const VERSION = 'v1';

/** Lo que nunca pide clave. */
export function rutaPublica(path: string): boolean {
  return (
    path.startsWith('/api/') ||
    path.startsWith('/marca/') ||
    path === '/privacidad.html' ||
    path === '/condiciones.html' ||
    path === '/favicon.ico' ||
    path === '/robots.txt'
  );
}

const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Compara la clave escrita con la de Vercel sin dar pistas por el tiempo que tarda. */
export async function claveCorrecta(escrita: string, clave: string): Promise<boolean> {
  const [a, b] = await Promise.all([hmac('noxara-comparar', escrita), hmac('noxara-comparar', clave)]);
  return sameBytes(a, b);
}

/** Valor de la galleta: versión, vencimiento (segundos) y firma con la clave. */
export async function firmar(clave: string, vence: number): Promise<string> {
  const firma = await hmac(clave, `noxara-familia|${VERSION}|${vence}`);
  return `${VERSION}.${vence}.${base64Url(firma)}`;
}

export async function galletaValida(clave: string, valor: string | null, ahora = Date.now()): Promise<boolean> {
  if (!valor) return false;
  const [version, venceTexto, firma] = valor.split('.');
  if (version !== VERSION || !venceTexto || !firma || !/^\d{1,12}$/.test(venceTexto)) return false;
  const vence = Number(venceTexto);
  if (vence * 1000 <= ahora) return false;
  const esperada = await firmar(clave, vence);
  return sameBytes(encoder.encode(esperada), encoder.encode(valor));
}

export function leerGalleta(request: Request, nombre = COOKIE): string | null {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === nombre) return part.slice(index + 1).trim();
  }
  return null;
}

/** Solo rutas de este mismo sitio (nada de //otro-sitio ni direcciones completas). */
export function rutaSegura(volver: string | null | undefined): string {
  if (!volver || !volver.startsWith('/') || volver.startsWith('//') || volver.includes('\\') || volver.length > 2000) return '/';
  return volver;
}

// Límite de intentos por dirección (en cada copia de la función), como en /api/tally.
const VENTANA_MS = 10 * 60_000;
const MAX_INTENTOS = 10;
const intentos = new Map<string, { inicio: number; cuenta: number }>();

export function demasiadosIntentos(request: Request, ahora = Date.now()): boolean {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'sin-ip';
  const entry = intentos.get(ip);
  if (!entry || ahora - entry.inicio > VENTANA_MS) {
    intentos.set(ip, { inicio: ahora, cuenta: 1 });
    if (intentos.size > 5000) for (const [key, value] of intentos) if (ahora - value.inicio > VENTANA_MS) intentos.delete(key);
    return false;
  }
  entry.cuenta++;
  return entry.cuenta > MAX_INTENTOS;
}

/** Solo para las pruebas. */
export function olvidarIntentos(): void {
  intentos.clear();
}

const SEGURIDAD = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function escapar(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export type Aviso = 'mal' | 'espera' | 'corta' | null;

const AVISOS: Record<Exclude<Aviso, null>, string> = {
  mal: 'Esa no es la clave. Vuelve a intentarlo.',
  espera: 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
  corta: 'La clave familiar guardada en Vercel es muy corta. Pon una de 8 letras o más en NOXARA_CLAVE_FAMILIAR.',
};

export function paginaDeEntrada(volver: string, aviso: Aviso = null): string {
  const mensaje = aviso ? `<p class="aviso" role="alert">${escapar(AVISOS[aviso])}</p>` : '';
  return `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="noindex" />
<title>NOXARA STUDIO</title>
<link rel="icon" type="image/svg+xml" href="/marca/favicon.svg" />
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #000; color: #f5f5f5;
    font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding: 24px; }
  main { width: 100%; max-width: 360px; text-align: center; }
  img { width: 72px; height: 72px; }
  h1 { font-size: 1.35rem; margin: 16px 0 4px; }
  p { color: #b5b5b5; margin: 0 0 20px; }
  label { display: block; text-align: left; font-size: .9rem; margin-bottom: 6px; color: #d0d0d0; }
  input { width: 100%; padding: 12px 14px; border-radius: 10px; border: 1px solid #333; background: #111; color: #fff; font-size: 1rem; }
  input:focus { outline: 2px solid #8b5cf6; outline-offset: 1px; }
  button { width: 100%; margin-top: 14px; padding: 12px; border: 0; border-radius: 10px; background: #8b5cf6; color: #fff; font-size: 1rem; font-weight: 600; cursor: pointer; }
  .aviso { color: #fca5a5; margin: 14px 0 0; }
</style>
</head>
<body>
<main>
  <img src="/marca/noxara-simbolo.svg" alt="" />
  <h1>NOXARA STUDIO</h1>
  <p>Solo para la familia. Escribe la clave familiar para entrar.</p>
  <form method="post" action="/familia/entrar">
    <input type="hidden" name="volver" value="${escapar(volver)}" />
    <label for="clave">Clave familiar</label>
    <input id="clave" name="clave" type="password" autocomplete="current-password" required autofocus />
    <button type="submit">Entrar</button>
  </form>
  ${mensaje}
</main>
</body>
</html>`;
}

/** Se instala en lugar del de siempre cuando no hay clave: borra la copia guardada y se quita. */
export const SERVICE_WORKER_QUE_SE_QUITA = `// NOXARA STUDIO: sin clave familiar no hay copia guardada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('noxara-')) await caches.delete(name);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
`;

function html(body: string, status: number): Response {
  return new Response(body, { status, headers: { ...SEGURIDAD, 'Content-Type': 'text/html; charset=utf-8' } });
}

function esPagina(request: Request, path: string): boolean {
  const accept = request.headers.get('accept') ?? '';
  return request.method === 'GET' && (accept.includes('text/html') || !/\.[a-z0-9]+$/i.test(path));
}

async function entrar(request: Request, clave: string, ahora: number): Promise<Response> {
  let escrita = '';
  let volver = '/';
  try {
    const form = await request.formData();
    escrita = String(form.get('clave') ?? '');
    volver = rutaSegura(String(form.get('volver') ?? '/'));
  } catch {
    return html(paginaDeEntrada('/', 'mal'), 400);
  }
  if (clave.length < MIN_CLAVE) return html(paginaDeEntrada(volver, 'corta'), 503);
  if (demasiadosIntentos(request, ahora)) return html(paginaDeEntrada(volver, 'espera'), 429);
  if (!escrita || escrita.length > 500 || !(await claveCorrecta(escrita, clave))) return html(paginaDeEntrada(volver, 'mal'), 401);
  const vence = Math.floor(ahora / 1000) + DURACION_S;
  const valor = await firmar(clave, vence);
  return new Response(null, {
    status: 303,
    headers: {
      ...SEGURIDAD,
      Location: volver,
      'Set-Cookie': `${COOKIE}=${valor}; Path=/; Max-Age=${DURACION_S}; HttpOnly; Secure; SameSite=Lax`,
    },
  });
}

/**
 * La puerta. Devuelve `undefined` para dejar pasar (Vercel sigue con la web de siempre) o la
 * respuesta que toca: la página de la clave, la entrada o un «no».
 */
export async function puertaFamiliar(request: Request, clave: string | undefined, ahora = Date.now()): Promise<Response | undefined> {
  if (!clave) return undefined;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/familia/entrar') {
    if (request.method === 'POST') return entrar(request, clave, ahora);
    return Response.redirect(new URL('/', url), 303);
  }
  if (rutaPublica(path)) return undefined;
  if (clave.length >= MIN_CLAVE && (await galletaValida(clave, leerGalleta(request), ahora))) return undefined;
  if (path === '/sw.js') {
    return new Response(SERVICE_WORKER_QUE_SE_QUITA, {
      status: 200,
      headers: { ...SEGURIDAD, 'Content-Type': 'text/javascript; charset=utf-8' },
    });
  }
  if (esPagina(request, path)) {
    return html(paginaDeEntrada(rutaSegura(path + url.search), clave.length < MIN_CLAVE ? 'corta' : null), 401);
  }
  return new Response('Solo para la familia.', { status: 401, headers: { ...SEGURIDAD, 'Content-Type': 'text/plain; charset=utf-8' } });
}
