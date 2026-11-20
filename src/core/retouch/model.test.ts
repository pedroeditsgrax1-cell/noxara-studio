// Etapa 5 en el modelo de documento: migración 4 → 5, validación y recursos.
import { describe, expect, it } from 'vitest';
import { NoxaraError } from '../errors';
import { DOCUMENT_SCHEMA_VERSION, collectAssetIds, collectEditAssetIds, collectRetouchIds } from '../document/model';
import { parseDocument, upgradeLooseObjects, upgradeStoredDocument } from '../document/validate';
import { imageKey } from '../photo/keys';
import { isNeutralEdit, neutralEdit, type PhotoEdit } from '../photo/types';
import { parsePhotoEdit } from '../photo/validate';

const base = { name: 'x', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

const retouched = (): PhotoEdit => ({ ...neutralEdit(), retouch: { src: 'asset:parche1', rect: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, format: 2 } });

/** Una edición tal como la guardaba la Etapa 4: sin `retouch`. */
function v4Edit(): Record<string, unknown> {
  const { retouch: _retouch, ...rest } = { ...neutralEdit(), adjust: { ...neutralEdit().adjust, exposure: 30 } };
  void _retouch;
  return rest;
}

function v4Document(): Record<string, unknown> {
  return {
    schemaVersion: 4,
    id: 'doc1',
    name: 'Etapa 4',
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
        background: { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1, edit: v4Edit() },
        guides: [],
        objects: [
          { ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: v4Edit() },
          { ...base, id: 'i2', type: 'image', src: 'asset:foto', fit: 'cover', edit: null },
          {
            ...base,
            id: 'g1',
            type: 'group',
            children: [{ ...base, id: 'f1', type: 'frame', shape: 'heart', src: 'asset:foto', fit: 'cover', fill: '#FFFFFF', stroke: null, strokeWidth: 0, edit: v4Edit() }],
          },
        ],
      },
    ],
  };
}

/** Un documento de la Etapa 5 con lo eliminado: su parche no dice formato. */
function v5Document(): Record<string, unknown> {
  const raw = v4Document();
  const edit = { ...v4Edit(), retouch: { src: 'asset:parche1', rect: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 } } };
  const page = (raw.pages as Record<string, unknown>[])[0] as Record<string, unknown>;
  const objects = page.objects as Record<string, unknown>[];
  return {
    ...raw,
    schemaVersion: 5,
    pages: [
      {
        ...page,
        background: { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1, edit },
        objects: [
          { ...objects[0], edit },
          objects[1],
          { ...objects[2], children: [{ ...((objects[2] as { children: Record<string, unknown>[] }).children[0] as Record<string, unknown>), edit }] },
        ],
      },
    ],
  };
}

describe('migración 5 → 6 (formato del parche)', () => {
  it('los parches guardados pasan a formato 1 (se ven igual) en imágenes, marcos de grupos y fondos', () => {
    // Desde la Etapa 8 el esquema sigue subiendo (7): lo de la 6 se conserva igual.
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(6);
    const doc = parseDocument(v5Document());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const page = doc.pages[0];
    expect(page?.background).toMatchObject({ edit: { retouch: { src: 'asset:parche1', format: 1 }, adjust: { exposure: 30 } } });
    expect(page?.objects[0]).toMatchObject({ edit: { retouch: { format: 1 } } });
    expect(page?.objects[1]).toMatchObject({ edit: null });
    const group = page?.objects[2];
    expect(group?.type === 'group' && group.children[0]).toMatchObject({ edit: { retouch: { format: 1 } } });
    expect(collectRetouchIds(doc)).toEqual(['parche1']);
  });

  it('desde la base, el portapapeles y desde el esquema 4 también suben', () => {
    const stored = upgradeStoredDocument(v5Document() as never);
    expect(stored.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(stored.pages[0]?.objects[0]).toMatchObject({ edit: { retouch: { format: 1 } } });
    const edit = { ...v4Edit(), retouch: { src: 'asset:p', rect: { x: 0, y: 0, width: 1, height: 1 } } };
    const [image] = upgradeLooseObjects([{ ...base, id: 'i', type: 'image', src: 'asset:a', fit: 'cover', edit } as never]);
    expect(image).toMatchObject({ edit: { retouch: { format: 1 } } });
    // Uno nuevo copiado conserva su formato 2.
    const [fresh] = upgradeLooseObjects([{ ...base, id: 'j', type: 'image', src: 'asset:a', fit: 'cover', edit: retouched() } as never]);
    expect(fresh).toMatchObject({ edit: { retouch: { format: 2 } } });
    expect(parseDocument(v4Document()).schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
  });

  it('un formato desconocido o ausente en el esquema 6 se rechaza', () => {
    expect(() => parsePhotoEdit({ ...neutralEdit(), retouch: { src: 'asset:p', rect: { x: 0, y: 0, width: 1, height: 1 }, format: 3 } })).toThrow(NoxaraError);
    expect(() => parsePhotoEdit({ ...neutralEdit(), retouch: { src: 'asset:p', rect: { x: 0, y: 0, width: 1, height: 1 } } })).toThrow(NoxaraError);
  });
});

describe('migración 4 → 5', () => {
  it('las fotos editadas de la Etapa 4 se abren sin nada eliminado y conservan su edición', () => {
    const doc = parseDocument(v4Document());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const page = doc.pages[0];
    expect(page?.background).toMatchObject({ edit: { retouch: null, adjust: { exposure: 30 } } });
    expect(page?.objects[0]).toMatchObject({ edit: { retouch: null, adjust: { exposure: 30 } } });
    expect(page?.objects[1]).toMatchObject({ edit: null });
    const group = page?.objects[2];
    expect(group?.type === 'group' && group.children[0]).toMatchObject({ edit: { retouch: null } });
  });

  it('lo guardado en esta base y el portapapeles antiguo también suben', () => {
    const upgraded = upgradeStoredDocument(v4Document() as never);
    expect(upgraded.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(upgraded.pages[0]?.objects[0]).toMatchObject({ edit: { retouch: null } });
    const [image] = upgradeLooseObjects([{ ...base, id: 'i', type: 'image', src: 'asset:a', fit: 'cover', edit: v4Edit() } as never]);
    expect(image).toMatchObject({ edit: { retouch: null } });
  });

  it('el parche cuenta como recurso del documento', () => {
    const raw = v4Document();
    const doc = parseDocument({
      ...raw,
      schemaVersion: 5,
      pages: (raw.pages as Record<string, unknown>[]).map((page) => ({
        ...page,
        background: { type: 'solid', color: '#FFFFFF' },
        objects: [{ ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: retouched() }],
      })),
    });
    expect(collectRetouchIds(doc)).toEqual(['parche1']);
    expect(collectEditAssetIds(doc)).toEqual(['parche1']);
    expect(collectAssetIds(doc).sort()).toEqual(['foto', 'parche1']);
  });
});

describe('validación del parche', () => {
  it('conserva un parche válido', () => {
    expect(parsePhotoEdit(retouched())).toEqual(retouched());
  });

  const bad = (retouch: unknown) => () => parsePhotoEdit({ ...neutralEdit(), retouch });
  it.each([
    ['sin el campo (esquema 5)', undefined],
    ['origen externo', { src: 'https://x.example/p.png', rect: { x: 0, y: 0, width: 1, height: 1 } }],
    ['id con caracteres raros', { src: 'asset:../p', rect: { x: 0, y: 0, width: 1, height: 1 } }],
    ['rectángulo que sale de la foto', { src: 'asset:p', rect: { x: 0.8, y: 0, width: 0.5, height: 1 } }],
    ['rectángulo vacío', { src: 'asset:p', rect: { x: 0, y: 0, width: 0, height: 1 } }],
    ['rectángulo negativo', { src: 'asset:p', rect: { x: -0.1, y: 0, width: 0.5, height: 0.5 } }],
    ['sin rectángulo', { src: 'asset:p' }],
    ['número que no es número', { src: 'asset:p', rect: { x: 0, y: 0, width: 'todo', height: 1 } }],
  ])('rechaza %s', (_name, retouch) => {
    expect(bad(retouch)).toThrow(NoxaraError);
  });

  it('un parche cuenta como edición y cambia la clave de la imagen', () => {
    expect(isNeutralEdit(retouched())).toBe(false);
    expect(imageKey('asset:foto', retouched())).not.toBe(imageKey('asset:foto', null));
    const other = { ...retouched(), retouch: { src: 'asset:parche2', rect: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, format: 2 as const } };
    expect(imageKey('asset:foto', other)).not.toBe(imageKey('asset:foto', retouched()));
  });
});
