// Pedidos en línea (versión 1.2.3): Noxara lee las respuestas de la página de Tally de la persona.
// Esta función solo pasa la petición a Tally con la llave que manda la app (la llave vive en la
// cuenta de Noxara de la persona; aquí no se guarda nada). También baja las imágenes de los
// pedidos, que Tally no deja leer directo desde el navegador.
//   GET /api/tally?form=<código>&page=1     → respuestas (JSON de Tally)
//   GET /api/tally?file=<url de storage.tally.so> → la imagen
// Encabezado obligatorio: x-tally-key: tly-…

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'x-tally-key',
  'Access-Control-Max-Age': '86400',
};

const FORM_ID = /^[A-Za-z0-9]{3,16}$/;
const KEY = /^tly-[A-Za-z0-9_-]{8,200}$/;
const MAX_FILE = 25 * 1024 * 1024;

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// Versión 1.2.5: límite de peticiones por dirección (en cada copia de la función). Frena a quien
// intente adivinar llaves a lo bruto; el uso normal de Noxara queda muy por debajo.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const seen = new Map<string, { start: number; count: number }>();

function tooMany(request: Request): boolean {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'sin-ip';
  const now = Date.now();
  const entry = seen.get(ip);
  if (!entry || now - entry.start > WINDOW_MS) {
    seen.set(ip, { start: now, count: 1 });
    if (seen.size > 5000) for (const [key, value] of seen) if (now - value.start > WINDOW_MS) seen.delete(key);
    return false;
  }
  entry.count++;
  return entry.count > MAX_PER_WINDOW;
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request: Request): Promise<Response> {
  if (tooMany(request)) return reply(429, { error: 'espera' });
  const key = request.headers.get('x-tally-key') ?? '';
  if (!KEY.test(key)) return reply(401, { error: 'llave' });
  const url = new URL(request.url);
  const file = url.searchParams.get('file');
  if (file) {
    let target: URL;
    try {
      target = new URL(file);
    } catch {
      return reply(400, { error: 'archivo' });
    }
    if (target.protocol !== 'https:' || target.hostname !== 'storage.tally.so') return reply(400, { error: 'archivo' });
    // El enlace ya viene firmado; si Tally lo pide, se manda también la llave.
    let response = await fetch(target);
    if (response.status === 401 || response.status === 403) response = await fetch(target, { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) return reply(response.status, { error: 'archivo' });
    const type = response.headers.get('content-type') ?? 'application/octet-stream';
    if (!/^image\//.test(type)) return reply(415, { error: 'tipo' });
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > MAX_FILE) return reply(413, { error: 'grande' });
    return new Response(bytes, { status: 200, headers: { ...CORS, 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' } });
  }
  const form = url.searchParams.get('form') ?? '';
  if (!FORM_ID.test(form)) return reply(400, { error: 'pagina' });
  const page = Math.max(1, Math.min(1000, Number(url.searchParams.get('page')) || 1));
  const response = await fetch(`https://api.tally.so/forms/${form}/submissions?page=${page}&limit=100&filter=completed`, {
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  const text = await response.text();
  if (!response.ok) return reply(response.status, { error: response.status === 401 || response.status === 403 ? 'llave' : 'tally' });
  return new Response(text, { status: 200, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
