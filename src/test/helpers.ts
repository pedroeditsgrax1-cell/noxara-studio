// Datos de prueba compartidos.
import { createDocument, createDocumentFromImage } from '../core/document/create';
import type { NoxaraDocument } from '../core/document/model';
import { DPI_SCREEN } from '../core/document/units';
import { newId } from '../core/ids';
import type { AssetRecord } from '../storage/types';

export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
export const SVG_TEXT = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';

export function makeDocument(name = 'Prueba'): NoxaraDocument {
  return createDocument({ name, kind: 'square', width: 1080, height: 1080, unit: 'px', dpi: DPI_SCREEN }, 'Página 1');
}

export function makeAsset(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: newId(),
    name: 'imagen',
    type: 'image/png',
    category: 'photo',
    size: PNG_BYTES.length,
    width: 100,
    height: 50,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob: new Blob([PNG_BYTES], { type: 'image/png' }),
    ...overrides,
  };
}

export function makeImageDocument(assetId: string): NoxaraDocument {
  return createDocumentFromImage({ name: 'Con imagen', assetId, width: 100, height: 50 }, 'Página 1');
}
