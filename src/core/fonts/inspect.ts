// Comprueba por dentro un archivo de fuente sin ejecutarlo ni dibujarlo. Sin DOM.
// El navegador lo decodifica después; esto rechaza antes lo que no es una fuente y lee su
// nombre y sus permisos de incrustación.
import { unzlibSync } from 'fflate';
import { MAX_FONT_BYTES, sniffFont, type FontMime } from '../assets/types';
import { NoxaraError } from '../errors';

export interface FontInfo {
  mime: FontMime;
  /** Nombre que declara la propia fuente, si se puede leer. */
  name: string | null;
  /** `false` si la fuente prohíbe incrustarla en documentos. */
  embeddable: boolean;
}

const MIN_BYTES = 12;
const MAX_TABLES = 512;
const HEAD_MAGIC = 0x5f0f3cf5;
const FS_TYPE_RESTRICTED = 0x0002;
const NAME_FULL = 4;
const NAME_FAMILY = 1;

interface TableEntry {
  offset: number;
  length: number;
  /** Comprimida con zlib dentro de un WOFF. */
  compressed: boolean;
}

function damaged(): never {
  throw new NoxaraError('font-damaged');
}

function tag(view: DataView, offset: number): string {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
}

function sfntTables(view: DataView, size: number): Map<string, TableEntry> {
  const count = view.getUint16(4);
  if (count === 0 || count > MAX_TABLES || 12 + count * 16 > size) damaged();
  const tables = new Map<string, TableEntry>();
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16;
    const offset = view.getUint32(record + 8);
    const length = view.getUint32(record + 12);
    if (offset + length > size) damaged();
    tables.set(tag(view, record), { offset, length, compressed: false });
  }
  return tables;
}

function woffTables(view: DataView, size: number): Map<string, TableEntry> {
  if (size < 44 || view.getUint32(8) !== size) damaged();
  const count = view.getUint16(12);
  if (count === 0 || count > MAX_TABLES || 44 + count * 20 > size) damaged();
  const tables = new Map<string, TableEntry>();
  for (let index = 0; index < count; index += 1) {
    const record = 44 + index * 20;
    const offset = view.getUint32(record + 4);
    const length = view.getUint32(record + 8);
    const original = view.getUint32(record + 12);
    if (offset + length > size) damaged();
    tables.set(tag(view, record), { offset, length, compressed: length < original });
  }
  return tables;
}

function checkSfnt(view: DataView, tables: Map<string, TableEntry>, mime: FontMime): void {
  const outlines = tables.has('glyf') || tables.has('CFF ') || tables.has('CFF2');
  if (!tables.has('cmap') || !tables.has('head') || !outlines) damaged();
  // En un WOFF las tablas van comprimidas: su contenido lo revisa el navegador.
  if (mime === 'font/woff') return;
  const head = tables.get('head');
  if (!head || head.length < 16 || view.getUint32(head.offset + 12) !== HEAD_MAGIC) damaged();
}

function tableBytes(bytes: Uint8Array, entry: TableEntry | undefined): DataView | null {
  if (!entry) return null;
  const raw = bytes.subarray(entry.offset, entry.offset + entry.length);
  try {
    const plain = entry.compressed ? unzlibSync(raw) : raw;
    return new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
  } catch {
    return null;
  }
}

function decodeName(table: DataView, start: number, length: number, utf16: boolean): string {
  let text = '';
  for (let index = 0; index + (utf16 ? 1 : 0) < length; index += utf16 ? 2 : 1) {
    text += String.fromCharCode(utf16 ? table.getUint16(start + index) : table.getUint8(start + index));
  }
  return text;
}

/** Busca el nombre completo y, si no, la familia. Prefiere la entrada Unicode de Windows. */
function readName(table: DataView | null): string | null {
  if (!table || table.byteLength < 6) return null;
  const count = table.getUint16(2);
  const storage = table.getUint16(4);
  let best: { score: number; text: string } | null = null;
  for (let index = 0; index < count; index += 1) {
    const record = 6 + index * 12;
    if (record + 12 > table.byteLength) break;
    const platform = table.getUint16(record);
    const nameId = table.getUint16(record + 6);
    const length = table.getUint16(record + 8);
    const offset = storage + table.getUint16(record + 10);
    if ((nameId !== NAME_FULL && nameId !== NAME_FAMILY) || offset + length > table.byteLength) continue;
    const score = (nameId === NAME_FULL ? 2 : 0) + (platform === 3 ? 1 : 0);
    if (best && best.score >= score) continue;
    const text = decodeName(table, offset, length, platform !== 1).replace(/\p{C}/gu, '').trim();
    if (text !== '') best = { score, text };
  }
  return best?.text ?? null;
}

function readEmbeddable(table: DataView | null): boolean {
  if (!table || table.byteLength < 10) return true;
  return (table.getUint16(8) & 0x000f) !== FS_TYPE_RESTRICTED;
}

/** Devuelve lo que se sabe de la fuente, o un `NoxaraError` con un motivo que se pueda explicar. */
export function inspectFont(bytes: Uint8Array): FontInfo {
  if (bytes.length > MAX_FONT_BYTES) throw new NoxaraError('font-too-large');
  const mime = sniffFont(bytes);
  if (!mime) throw new NoxaraError('font-unsupported');
  if (bytes.length < MIN_BYTES) damaged();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (mime === 'font/woff2') {
      // Sus tablas van en un solo bloque Brotli: se confía en la cabecera y en el navegador.
      if (bytes.length < 48 || view.getUint32(8) !== bytes.length || view.getUint16(12) === 0) damaged();
      return { mime, name: null, embeddable: true };
    }
    const tables = mime === 'font/woff' ? woffTables(view, bytes.length) : sfntTables(view, bytes.length);
    checkSfnt(view, tables, mime);
    return {
      mime,
      name: readName(tableBytes(bytes, tables.get('name'))),
      embeddable: readEmbeddable(tableBytes(bytes, tables.get('OS/2'))),
    };
  } catch (error) {
    if (error instanceof NoxaraError) throw error;
    return damaged();
  }
}

/** Huella del contenido: importar dos veces la misma fuente no la duplica. */
export async function fontHash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
