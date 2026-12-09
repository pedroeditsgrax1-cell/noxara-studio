// Crear en lote (versión 1.2.2): una página de plantilla + una lista → una página por renglón.
// En los textos, {{columna}} se cambia por el dato. Una imagen o marco cuyo nombre de capa es
// {{columna}} toma la imagen de la Biblioteca con ese nombre. Puro.
import type { DocumentObject, Page } from '../document/model';
import { clonePage } from '../document/pages';

export interface Table {
  headers: string[];
  rows: string[][];
}

const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g;
export const MAX_ROWS = 500;

/** Normaliza un nombre de columna para compararlo: sin mayúsculas, acentos ni espacios de más. */
export function fieldKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSeparator(firstLine: string): string {
  if (firstLine.includes('\t')) return '\t';
  const semicolons = firstLine.split(';').length;
  const commas = firstLine.split(',').length;
  return semicolons > commas ? ';' : ',';
}

/**
 * Lee una tabla pegada desde Excel, Google Sheets o un CSV. El primer renglón son los nombres
 * de las columnas. Respeta comillas ("Hola, mundo") y saltos de línea dentro de ellas.
 */
export function parseTable(text: string): Table {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const separator = detectSeparator(firstLine);
  const records: string[][] = [];
  let record: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < clean.length; index++) {
    const char = clean[index] as string;
    if (quoted) {
      if (char === '"' && clean[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === separator) {
      record.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[index + 1] === '\n') index++;
      record.push(cell);
      records.push(record);
      record = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || record.length > 0) {
    record.push(cell);
    records.push(record);
  }
  const filled = records.filter((row) => row.some((value) => value.trim() !== ''));
  const [head = [], ...rows] = filled;
  const headers = head.map((name) => name.trim());
  return { headers, rows: rows.slice(0, MAX_ROWS).map((row) => headers.map((_, column) => (row[column] ?? '').trim())) };
}

function walk(objects: readonly DocumentObject[], visit: (object: DocumentObject) => void): void {
  for (const object of objects) {
    visit(object);
    if (object.type === 'group') walk(object.children, visit);
  }
}

/** Los campos {{…}} que usa una página (en textos y en nombres de imágenes y marcos). */
export function pageFields(page: Page): string[] {
  const found = new Map<string, string>();
  const collect = (text: string) => {
    for (const match of text.matchAll(FIELD)) {
      const name = (match[1] ?? '').trim();
      if (name && !found.has(fieldKey(name))) found.set(fieldKey(name), name);
    }
  };
  walk(page.objects, (object) => {
    if (object.type === 'text') collect(object.text);
    if (object.type === 'image' || object.type === 'frame') collect(object.name);
  });
  return [...found.values()];
}

/** Campos de la página que no tienen columna en la tabla. */
export function missingFields(page: Page, table: Table): string[] {
  const columns = new Set(table.headers.map(fieldKey));
  return pageFields(page).filter((field) => !columns.has(fieldKey(field)));
}

/** Imágenes de la Biblioteca por nombre (sin extensión ni mayúsculas) → id. */
export function imageIndex(images: readonly { id: string; name: string }[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const image of images) {
    const key = fieldKey(image.name.replace(/\.[a-z0-9]{2,5}$/i, ''));
    if (!index.has(key)) index.set(key, image.id);
  }
  return index;
}

export interface MergeResult {
  pages: Page[];
  /** Nombres de imágenes que no se encontraron en la Biblioteca. */
  missingImages: string[];
}

/** Una página por renglón, con los datos puestos. */
export function mergeRows(template: Page, table: Table, images: ReadonlyMap<string, string>, nameColumn?: string): MergeResult {
  const columns = new Map(table.headers.map((header, index) => [fieldKey(header), index]));
  const missing = new Set<string>();
  const nameIndex = nameColumn ? columns.get(fieldKey(nameColumn)) : undefined;
  const pages = table.rows.map((row, rowIndex) => {
    const value = (name: string): string | undefined => {
      const column = columns.get(fieldKey(name));
      return column === undefined ? undefined : (row[column] ?? '');
    };
    const title = nameIndex !== undefined && row[nameIndex] ? row[nameIndex] : `${template.name} ${rowIndex + 1}`;
    const page = clonePage(template, title);
    walk(page.objects, (object) => {
      if (object.type === 'text') {
        object.text = object.text.replace(FIELD, (whole, name: string) => value(name) ?? whole);
      } else if (object.type === 'image' || object.type === 'frame') {
        const match = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(object.name);
        const wanted = match ? value(match[1] as string) : undefined;
        if (wanted === undefined || wanted === '') return;
        const id = images.get(fieldKey(wanted.replace(/\.[a-z0-9]{2,5}$/i, '')));
        if (id) object.src = `asset:${id}`;
        else missing.add(wanted);
      }
    });
    return page;
  });
  return { pages, missingImages: [...missing] };
}
