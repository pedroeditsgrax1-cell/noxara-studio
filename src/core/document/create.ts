// Creación y copia de documentos.
import { newId } from '../ids';
import {
  DOCUMENT_SCHEMA_VERSION,
  assetRef,
  defaultTransition,
  type DesignKind,
  type ImageObject,
  type NoxaraDocument,
  type Page,
} from './model';
import { withNewIds } from './tree';
import { DPI_SCREEN, MAX_SIDE_PX, MIN_SIDE_PX, type Unit } from './units';

export interface NewDocumentInput {
  name: string;
  kind: DesignKind;
  width: number;
  height: number;
  unit: Unit;
  dpi: number;
}

export function newPage(name: string, color = '#FFFFFF'): Page {
  return { id: newId(), name, background: { type: 'solid', color }, objects: [], guides: [], transition: defaultTransition(), notes: '' };
}

export function createDocument(input: NewDocumentInput, firstPageName: string): NoxaraDocument {
  const now = Date.now();
  return {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    id: newId(),
    ...input,
    pages: [newPage(firstPageName)],
    createdAt: now,
    updatedAt: now,
  };
}

/** Copia profunda con ids nuevos para el documento, sus páginas y objetos. */
export function cloneDocument(doc: NoxaraDocument, name = doc.name): NoxaraDocument {
  const now = Date.now();
  const copy = structuredClone(doc);
  copy.id = newId();
  copy.name = name;
  copy.createdAt = now;
  copy.updatedAt = now;
  for (const page of copy.pages) {
    page.id = newId();
    page.objects = page.objects.map(withNewIds);
    for (const guide of page.guides) guide.id = newId();
  }
  return copy;
}

/** Documento del tamaño de una imagen, ajustado a los límites si hace falta. */
export function createDocumentFromImage(
  input: { name: string; assetId: string; width: number; height: number },
  firstPageName: string,
): NoxaraDocument {
  const longest = Math.max(input.width, input.height, 1);
  const scale = Math.min(1, 4096 / longest);
  const clamp = (side: number) => Math.min(MAX_SIDE_PX, Math.max(MIN_SIDE_PX, Math.round(side * scale)));
  const width = clamp(input.width);
  const height = clamp(input.height);
  const doc = createDocument(
    { name: input.name, kind: 'custom', width, height, unit: 'px', dpi: DPI_SCREEN },
    firstPageName,
  );
  const image: ImageObject = {
    id: newId(),
    type: 'image',
    name: input.name,
    src: assetRef(input.assetId),
    fit: 'contain',
    x: 0,
    y: 0,
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
  };
  doc.pages[0]?.objects.push(image);
  return doc;
}
