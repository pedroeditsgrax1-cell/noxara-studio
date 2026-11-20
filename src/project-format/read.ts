// Lectura y validación de archivos .noxara. Aquí no se escribe nada en la base.
import { strFromU8, unzipSync, type Unzipped } from 'fflate';
import {
  isFontMime,
  isMediaMime,
  maxBytesFor,
  mediaMatches,
  mimeForExtension,
  sniffFont,
  sniffImage,
  sniffMedia,
  type AssetExt,
  type AssetMime,
} from '../core/assets/types';
import { collectFontIds, collectImageIds, collectMediaIds, type NoxaraDocument } from '../core/document/model';
import { inspectFont } from '../core/fonts/inspect';
import { parseDocument } from '../core/document/validate';
import { NoxaraError } from '../core/errors';
import {
  DOCUMENT_PATH,
  MANIFEST_PATH,
  MAX_ENTRIES,
  MAX_JSON_BYTES,
  MAX_NOXARA_BYTES,
  NOXARA_FORMAT,
  NOXARA_VERSION,
  type NoxaraManifest,
} from './format';

const ASSET_PATH = /^assets\/([A-Za-z0-9_-]{1,64})\.(png|jpg|webp|gif|svg|ttf|otf|woff|woff2|mp4|webm|mp3|wav|ogg|m4a)$/;
const MAX_FONT_NAME = 200;

export interface ParsedAsset {
  id: string;
  type: AssetMime;
  bytes: Uint8Array;
}

export interface ParsedNoxara {
  manifest: NoxaraManifest;
  document: NoxaraDocument;
  assets: ParsedAsset[];
}

/** Rechaza rutas que intenten salir del paquete o que no pertenezcan al formato. */
function checkPath(path: string): void {
  const unsafe =
    path.includes('\\') ||
    path.includes('\0') ||
    path.startsWith('/') ||
    /^[A-Za-z]:/.test(path) ||
    path.split('/').some((part) => part === '..' || part === '.');
  if (unsafe) throw new NoxaraError('noxara-unsafe-path');
  if (path !== MANIFEST_PATH && path !== DOCUMENT_PATH && !ASSET_PATH.test(path)) {
    throw new NoxaraError('noxara-unknown-file');
  }
}

function unpack(bytes: Uint8Array): Unzipped {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new NoxaraError('noxara-not-zip');
  const seen = new Set<string>();
  let total = 0;
  try {
    return unzipSync(bytes, {
      // Se comprueba antes de descomprimir: así un archivo trampa no llena la memoria.
      filter(file) {
        checkPath(file.name);
        if (seen.has(file.name)) throw new NoxaraError('noxara-damaged');
        seen.add(file.name);
        total += file.originalSize;
        if (seen.size > MAX_ENTRIES) throw new NoxaraError('noxara-too-large');
        if (total > MAX_NOXARA_BYTES) throw new NoxaraError('noxara-too-large');
        return true;
      },
    });
  } catch (error) {
    throw error instanceof NoxaraError ? error : new NoxaraError('noxara-damaged');
  }
}

function readJson(entries: Unzipped, path: string): unknown {
  const bytes = entries[path];
  if (!bytes) throw new NoxaraError('noxara-unknown-format');
  if (bytes.length > MAX_JSON_BYTES) throw new NoxaraError('noxara-too-large');
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    throw new NoxaraError('noxara-damaged');
  }
}

function parseManifest(value: unknown): NoxaraManifest {
  if (typeof value !== 'object' || value === null) throw new NoxaraError('noxara-unknown-format');
  const raw = value as Record<string, unknown>;
  if (raw.format !== NOXARA_FORMAT) throw new NoxaraError('noxara-unknown-format');
  const { version, appVersion, createdAt, name, fonts } = raw;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new NoxaraError('noxara-damaged');
  }
  if (version > NOXARA_VERSION) throw new NoxaraError('noxara-newer-version');
  if (typeof appVersion !== 'string' || typeof createdAt !== 'string' || typeof name !== 'string') {
    throw new NoxaraError('noxara-damaged');
  }
  return { format: NOXARA_FORMAT, version, appVersion, createdAt, name, fonts: parseFontNames(fonts) };
}

function parseFontNames(value: unknown): { id: string; name: string }[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new NoxaraError('noxara-damaged');
  return value.map((entry: unknown) => {
    const { id, name } = (entry ?? {}) as { id?: unknown; name?: unknown };
    if (typeof id !== 'string' || typeof name !== 'string' || name.length > MAX_FONT_NAME) throw new NoxaraError('noxara-damaged');
    return { id, name };
  });
}

/** El contenido debe ser del tipo que dice su extensión. */
function checkAssetBytes(bytes: Uint8Array, type: AssetMime): void {
  if (isMediaMime(type)) {
    if (!mediaMatches(sniffMedia(bytes), type)) throw new NoxaraError('noxara-damaged');
    return;
  }
  if (!isFontMime(type)) {
    if (sniffImage(bytes) !== type) throw new NoxaraError('noxara-damaged');
    return;
  }
  if (sniffFont(bytes) !== type) throw new NoxaraError('noxara-damaged');
  try {
    inspectFont(bytes);
  } catch {
    throw new NoxaraError('noxara-damaged');
  }
}

function readAssets(entries: Unzipped, doc: NoxaraDocument): ParsedAsset[] {
  // Imágenes, vídeos y audio son obligatorios. Una fuente puede faltar: el texto usa la de respaldo.
  const images = [...collectImageIds(doc), ...collectMediaIds(doc)];
  const needed = new Set([...images, ...collectFontIds(doc)]);
  const assets = new Map<string, ParsedAsset>();
  for (const [path, bytes] of Object.entries(entries)) {
    const match = ASSET_PATH.exec(path);
    if (!match) continue;
    const [, id, ext] = match as unknown as [string, string, AssetExt];
    if (!needed.has(id)) throw new NoxaraError('noxara-unknown-file');
    const type = mimeForExtension(ext);
    if (assets.has(id) || bytes.length > maxBytesFor(type)) throw new NoxaraError('noxara-damaged');
    checkAssetBytes(bytes, type);
    assets.set(id, { id, type, bytes });
  }
  if (images.some((id) => !assets.has(id))) throw new NoxaraError('noxara-missing-asset');
  return [...assets.values()];
}

/** Valida el archivo completo. Si algo falla lanza NoxaraError con un motivo claro. */
export function parseNoxara(bytes: Uint8Array): ParsedNoxara {
  if (bytes.length > MAX_NOXARA_BYTES) throw new NoxaraError('noxara-too-large');
  const entries = unpack(bytes);
  const manifest = parseManifest(readJson(entries, MANIFEST_PATH));
  const document = parseDocument(readJson(entries, DOCUMENT_PATH));
  return { manifest, document, assets: readAssets(entries, document) };
}
