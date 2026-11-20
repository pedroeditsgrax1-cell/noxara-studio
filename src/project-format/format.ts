// Constantes y nombres del formato .noxara (ZIP con extensión propia).
export const NOXARA_FORMAT = 'noxara';
// v2: las fuentes importadas viajan en assets/ con su nombre en el manifiesto.
export const NOXARA_VERSION = 2;
export const NOXARA_EXTENSION = '.noxara';
export const NOXARA_MIME = 'application/vnd.noxara+zip';

export const MANIFEST_PATH = 'manifest.json';
export const DOCUMENT_PATH = 'document.json';

/** Tamaño máximo del archivo y de su contenido descomprimido. */
export const MAX_NOXARA_BYTES = 512 * 1024 * 1024;
export const MAX_ENTRIES = 5000;
export const MAX_JSON_BYTES = 64 * 1024 * 1024;

export interface NoxaraManifest {
  format: typeof NOXARA_FORMAT;
  version: number;
  appVersion: string;
  createdAt: string;
  name: string;
  /** Nombre visible de cada fuente incluida: el archivo solo lleva su id. */
  fonts?: { id: string; name: string }[];
}

/** Nombre de archivo válido en Windows, macOS y Linux. */
export function noxaraFileName(projectName: string): string {
  const base = projectName
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base);
  return `${base === '' || reserved ? 'proyecto' : base}${NOXARA_EXTENSION}`;
}
