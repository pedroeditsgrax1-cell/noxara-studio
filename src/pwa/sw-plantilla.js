// NOXARA STUDIO: service worker propio (mejora, bloque 6). Sin dependencias.
// Plantilla: al compilar, `vite.config.ts` (complemento `noxaraServiceWorker`) pone en CONFIG
// la versión y las listas de archivos (`src/pwa/precache.ts`) y la escribe en dist/sw.js.
// No se registra en `npm run dev` ni en el programa de Windows (ver src/pwa/register.ts).
//
// - Armazón (index.html, JS y CSS de la app, fuentes, iconos y manifiesto): se guarda al
//   instalar, así la app abre sin conexión. Una caché por versión.
// - Lo pesado y opcional (motor de IA .wasm, muxers de video…): se guarda la primera vez que se
//   usa, en una caché aparte que sobrevive a las versiones.
// - Nada de otro origen (modelos de Hugging Face, enlaces externos) ni peticiones que no sean
//   GET o con rango: el navegador las hace como siempre.
// - Una versión nueva espera a que la persona pulse «Actualizar» (mensaje NOXARA_ACTIVAR).
//   Los proyectos (IndexedDB) y los modelos (OPFS) no se tocan nunca: solo cachés «noxara-».
const CONFIG = __NOXARA_SW__;
const PREFIX = 'noxara-';
const SHELL = `${PREFIX}armazon-${CONFIG.version}`;
const ON_DEMAND = `${PREFIX}a-peticion`;
const PRECACHED = new Set(CONFIG.precache);
const KNOWN = new Set(CONFIG.known);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      // `reload`: siempre de la red, nunca una copia vieja de la caché HTTP.
      await cache.addAll(CONFIG.precache.map((url) => new Request(url, { cache: 'reload' })));
      // La primera vez no hay otra versión abierta: se activa enseguida.
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(`${PREFIX}armazon-`) && name !== SHELL) await caches.delete(name);
      }
      // De lo guardado a petición se quitan los archivos que esta versión ya no tiene.
      const demand = await caches.open(ON_DEMAND);
      for (const request of await demand.keys()) {
        const path = new URL(request.url).pathname;
        if (path.startsWith('/assets/') && !KNOWN.has(path)) await demand.delete(request);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'NOXARA_ACTIVAR') void self.skipWaiting();
  if (event.data && event.data.type === 'NOXARA_VERSION') event.source?.postMessage({ type: 'NOXARA_VERSION', version: CONFIG.version });
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Rutas de la app (sin extensión): siempre el index.html de esta versión.
    if (!/\.[a-z0-9]+$/i.test(url.pathname)) event.respondWith(page(request));
    return;
  }
  if (PRECACHED.has(url.pathname)) {
    event.respondWith(fromShell(event, url.pathname));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/marca/')) event.respondWith(onDemand(event));
});

async function page(request) {
  const cached = await caches.match('/index.html', { cacheName: SHELL });
  if (cached) return cached;
  return fetch(request);
}

async function fromShell(event, path) {
  const cached = await caches.match(path, { cacheName: SHELL });
  return cached ?? onDemand(event);
}

async function onDemand(event) {
  const request = event.request;
  const cache = await caches.open(ON_DEMAND);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Se responde ya y se guarda en segundo plano (el motor de IA pesa ~25 MB).
  if (response.ok && response.type === 'basic') event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
  return response;
}
