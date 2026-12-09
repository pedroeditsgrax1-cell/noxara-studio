// Qué guarda el service worker (mejora, bloque 6). Puro: lo usa el complemento de
// `vite.config.ts` al compilar y lo prueba Vitest.

/**
 * Lo pesado u opcional se guarda solo cuando se usa: el motor de IA (ORT y su .wasm de ~25 MB),
 * los muxers de video y GIF, ExcelJS (versión 1.2.3: solo al abrir una hoja), los mapas de código y las fuentes .woff de respaldo (los navegadores
 * actuales usan las .woff2).
 */
export const ON_DEMAND_FILE = /^assets\/(?:ort[.-]|mp4-muxer-|webm-muxer-|gifenc-|exceljs[.-])|\.(?:wasm|map|woff)$/i;

/** Lo del armazón: la página, el código y estilos de la app, las fuentes y los iconos. */
const SHELL_FILE = /^(?:index\.html|assets\/.+\.(?:js|mjs|css|woff2|svg))$/i;

/** Archivos de `public/` que forman parte del armazón (iconos y manifiesto). */
export const SHELL_PUBLIC = [
  '/manifest.webmanifest',
  '/marca/favicon.svg',
  '/marca/favicon-32.png',
  '/marca/apple-touch-icon.png',
  '/marca/icono-app.svg',
  '/marca/icono-192.png',
  '/marca/icono-512.png',
  '/marca/icono-maskable-192.png',
  '/marca/icono-maskable-512.png',
] as const;

export interface ServiceWorkerConfig {
  version: string;
  /** Rutas que se guardan al instalar. */
  precache: string[];
  /** Todo lo que trae esta versión en `/assets/` (para limpiar lo que ya no existe). */
  known: string[];
}

/** Reparte los archivos de la compilación (rutas relativas a `dist/`, con `/`). */
export function shellFiles(files: readonly string[]): Pick<ServiceWorkerConfig, 'precache' | 'known'> {
  const clean = [...new Set(files.map((file) => file.replace(/\\/g, '/').replace(/^\/+/, '')))].sort();
  const precache = clean.filter((file) => SHELL_FILE.test(file) && !ON_DEMAND_FILE.test(file)).map((file) => `/${file}`);
  return {
    precache: [...precache, ...SHELL_PUBLIC],
    known: clean.filter((file) => file.startsWith('assets/')).map((file) => `/${file}`),
  };
}

/** El service worker final: la plantilla con su configuración. */
export function serviceWorkerSource(template: string, config: ServiceWorkerConfig): string {
  if (!template.includes('__NOXARA_SW__')) throw new Error('La plantilla del service worker no tiene __NOXARA_SW__');
  return template.replace('__NOXARA_SW__', JSON.stringify(config));
}
