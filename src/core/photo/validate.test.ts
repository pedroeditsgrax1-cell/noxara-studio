import { describe, expect, it } from 'vitest';
import { NoxaraError } from '../errors';
import { DOCUMENT_SCHEMA_VERSION, collectAssetIds, collectMaskIds } from '../document/model';
import { parseDocument, upgradeLooseObjects, upgradeStoredDocument } from '../document/validate';
import { neutralEdit, type PhotoEdit } from './types';
import { parsePhotoEdit } from './validate';

const full = (): PhotoEdit => ({
  ...neutralEdit(),
  crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.6 },
  aspect: '4:3',
  quarterTurns: 1,
  straighten: -7.5,
  flipX: true,
  perspective: [0.05, 0, 1, 0.1, 0.95, 1, 0, 0.9],
  adjust: { ...neutralEdit().adjust, exposure: 20, levelsBlack: 10, levelsWhite: 240, hue: -90, blur: 5 },
  filter: { id: 'jade', amount: 60 },
  mask: { src: 'asset:mascara1', inverted: true, mode: 'limit' },
});

function damaged(value: unknown): void {
  expect(() => parsePhotoEdit(value)).toThrow(NoxaraError);
}

describe('validación de la edición', () => {
  it('conserva una edición completa y descarta lo desconocido', () => {
    const edit = full();
    expect(parsePhotoEdit({ ...edit, extra: 'x', adjust: { ...edit.adjust, inventado: 3 } })).toEqual(edit);
    expect(parsePhotoEdit(undefined)).toBeNull();
    expect(parsePhotoEdit(null)).toBeNull();
  });

  it.each([
    ['exposición fuera de rango', { adjust: { ...neutralEdit().adjust, exposure: 101 } }],
    ['tono fuera de rango', { adjust: { ...neutralEdit().adjust, hue: 181 } }],
    ['desenfoque negativo', { adjust: { ...neutralEdit().adjust, blur: -1 } }],
    ['blanco por debajo del negro', { adjust: { ...neutralEdit().adjust, levelsBlack: 200, levelsWhite: 202 } }],
    ['un ajuste que falta', { adjust: { exposure: 0 } }],
    ['un número que no es número', { adjust: { ...neutralEdit().adjust, contrast: 'mucho' } }],
    ['recorte que sale de la imagen', { crop: { x: 0.6, y: 0, width: 0.5, height: 1 } }],
    ['recorte vacío', { crop: { x: 0, y: 0, width: 0, height: 1 } }],
    ['giro de 90° decimal', { quarterTurns: 1.5 }],
    ['giro de 90° de más', { quarterTurns: 4 }],
    ['enderezado excesivo', { straighten: 60 }],
    ['perspectiva cruzada', { perspective: [0, 0, 1, 1, 1, 0, 0, 1] }],
    ['perspectiva fuera de la imagen', { perspective: [-0.1, 0, 1, 0, 1, 1, 0, 1] }],
    ['perspectiva corta', { perspective: [0, 0, 1, 0, 1, 1] }],
    ['filtro inventado', { filter: { id: 'otro', amount: 50 } }],
    ['intensidad de más', { filter: { id: 'alba', amount: 140 } }],
    ['máscara externa', { mask: { src: 'https://x.example/m.png', inverted: false, mode: 'hide' } }],
    ['modo de máscara inventado', { mask: { src: 'asset:abc', inverted: false, mode: 'borrar' } }],
    ['proporción inventada', { aspect: '7:5' }],
    ['volteo que no es sí o no', { flipX: 1 }],
  ])('rechaza %s', (_name, change) => {
    damaged({ ...neutralEdit(), ...change });
  });
});

const base = { name: 'x', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

function v3Document(): Record<string, unknown> {
  return {
    schemaVersion: 3,
    id: 'doc1',
    name: 'Antiguo',
    kind: 'square',
    width: 100,
    height: 100,
    unit: 'px',
    dpi: 72,
    createdAt: 1,
    updatedAt: 1,
    pages: [
      {
        id: 'p1',
        name: 'Página 1',
        background: { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1 },
        guides: [],
        objects: [
          { ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover' },
          {
            ...base,
            id: 'g1',
            type: 'group',
            children: [{ ...base, id: 'f1', type: 'frame', shape: 'heart', src: 'asset:foto', fit: 'cover', fill: '#FFFFFF', stroke: null, strokeWidth: 0 }],
          },
        ],
      },
    ],
  };
}

describe('migración 3 → 4', () => {
  it('un documento de la Etapa 3 se abre con todo sin editar', () => {
    const doc = parseDocument(v3Document());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    // La Etapa 8 subió el esquema a 7 (presentaciones); esta migración no cambia por ello.
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(6);
    const page = doc.pages[0];
    expect(page?.background).toMatchObject({ type: 'image', edit: null });
    expect(page?.objects[0]).toMatchObject({ type: 'image', edit: null });
    const group = page?.objects[1];
    expect(group?.type === 'group' && group.children[0]).toMatchObject({ type: 'frame', edit: null });
  });

  it('lo guardado en esta base también sube sin validar', () => {
    const upgraded = upgradeStoredDocument(v3Document() as never);
    expect(upgraded.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(upgraded.pages[0]?.objects[0]).toMatchObject({ edit: null });
  });

  it('un portapapeles antiguo recibe la edición vacía', () => {
    const [image] = upgradeLooseObjects([{ ...base, id: 'i', type: 'image', src: 'asset:a', fit: 'cover' } as never]);
    expect(image).toMatchObject({ edit: null, shadow: null });
  });

  it('las máscaras cuentan como recursos del documento', () => {
    const raw = v3Document();
    const doc = parseDocument({
      ...raw,
      schemaVersion: 4,
      pages: (raw.pages as Record<string, unknown>[]).map((page) => ({
        ...page,
        objects: [{ ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: full() }],
      })),
    });
    expect(collectMaskIds(doc)).toEqual(['mascara1']);
    expect(collectAssetIds(doc).sort()).toEqual(['fondo', 'foto', 'mascara1']);
  });

  it('una edición dañada en un documento lo rechaza entero', () => {
    const raw = v3Document();
    const bad = {
      ...raw,
      schemaVersion: 4,
      pages: (raw.pages as Record<string, unknown>[]).map((page) => ({
        ...page,
        objects: [{ ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: { ...full(), straighten: 99 } }],
      })),
    };
    expect(() => parseDocument(bad)).toThrow(NoxaraError);
  });
});
