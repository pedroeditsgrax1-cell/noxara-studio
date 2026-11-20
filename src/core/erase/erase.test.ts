// Borrador de imagen (mejora, bloque 1): zona de color, trazo semiautomático, capa de lo borrado
// en el procesado y migración 8 → 9.
import { describe, expect, it } from 'vitest';
import { NoxaraError } from '../errors';
import { DOCUMENT_SCHEMA_VERSION, collectAssetIds, collectEditAssetIds, collectEraseIds } from '../document/model';
import { parseDocument, upgradeLooseObjects, upgradeStoredDocument } from '../document/validate';
import { imageKey } from '../photo/keys';
import { processImage, type GrayImage, type RGBAImage } from '../photo/pipeline';
import { isNeutralEdit, neutralEdit, type PhotoEdit } from '../photo/types';
import { parsePhotoEdit } from '../photo/validate';
import { carryEdit } from '../upscale/carry';
import { brushWeight, colorDistance, colorRegion, combineLayer, erasedShare, isEmptyLayer, smartStroke, softAmount } from './region';

function image(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(paint(x, y), (y * width + x) * 4);
  }
  return { width, height, data };
}

/** Fondo azul con ruido y dos cuadrados rojos separados. */
const twoSquares = () =>
  image(60, 40, (x, y) => {
    const noise = ((x * 7 + y * 13) % 5) - 2;
    const red = (x >= 5 && x < 20 && y >= 5 && y < 20) || (x >= 35 && x < 50 && y >= 20 && y < 35);
    return red ? [220 + noise, 30, 40, 255] : [30, 60 + noise, 210, 255];
  });

const at = (layer: Uint8Array, width: number, x: number, y: number) => layer[y * width + x] as number;

describe('distancia de color', () => {
  it('es 0 entre iguales, ~100 entre negro y blanco, 0 entre dos transparentes y alta entre opaco y transparente', () => {
    expect(colorDistance(10, 20, 30, 255, 10, 20, 30, 255)).toBe(0);
    expect(colorDistance(0, 0, 0, 255, 255, 255, 255, 255)).toBeGreaterThan(95);
    expect(colorDistance(0, 0, 0, 0, 255, 0, 0, 0)).toBe(0);
    expect(colorDistance(30, 60, 210, 255, 30, 60, 210, 0)).toBeGreaterThan(95);
  });

  it('el paso es suave alrededor de la tolerancia', () => {
    expect(softAmount(0, 20)).toBe(1);
    expect(softAmount(40, 20)).toBe(0);
    const edge = softAmount(20, 20);
    expect(edge).toBeGreaterThan(0.2);
    expect(edge).toBeLessThan(0.8);
  });
});

describe('automático por color', () => {
  it('contiguo: solo el cuadrado donde se hace clic', () => {
    const img = twoSquares();
    const out = colorRegion(img, 10, 10, 15, true);
    expect(at(out, 60, 12, 12)).toBe(255);
    expect(at(out, 60, 40, 25)).toBe(0);
    expect(at(out, 60, 30, 10)).toBe(0);
  });

  it('en toda la foto: los dos cuadrados, nada del fondo', () => {
    const out = colorRegion(twoSquares(), 10, 10, 15, false);
    expect(at(out, 60, 12, 12)).toBe(255);
    expect(at(out, 60, 40, 25)).toBe(255);
    expect(at(out, 60, 30, 10)).toBe(0);
  });

  it('con poca tolerancia el ruido del fondo corta la zona; con más, la abarca entera', () => {
    const img = twoSquares();
    expect(erasedShare(colorRegion(img, 30, 2, 0, true))).toBeLessThan(0.3);
    const all = colorRegion(img, 30, 2, 12, true);
    expect(at(all, 60, 55, 2)).toBe(255);
    expect(at(all, 60, 12, 12)).toBe(0);
  });

  it('un borde suavizado queda a medias, sin dientes', () => {
    // Del azul al rojo en 5 píxeles.
    const img = image(20, 4, (x) => {
      const t = Math.min(1, Math.max(0, (x - 8) / 4));
      return [30 + t * 190, 60 - t * 30, 210 - t * 170, 255];
    });
    const out = colorRegion(img, 2, 2, 20, true);
    expect(at(out, 20, 2, 2)).toBe(255);
    expect(at(out, 20, 18, 2)).toBe(0);
    const middle = [9, 10, 11].map((x) => at(out, 20, x, 2));
    expect(middle.some((value) => value > 0 && value < 255)).toBe(true);
  });
});

describe('semiautomático (el borde se ajusta solo)', () => {
  it('pintando sobre el fondo junto a un sujeto, borra el fondo dentro del trazo y respeta el sujeto', () => {
    // Sujeto rojo a la izquierda (x < 30), fondo azul a la derecha.
    const img = image(60, 30, (x) => (x < 30 ? [210, 40, 40, 255] : [40, 70, 200, 255]));
    // Trazo vertical con el centro en el fondo, a 6 px del borde, radio 10 (el pincel pisa el sujeto).
    const dabs = Array.from({ length: 10 }, (_, k) => ({ x: 36, y: 3 + k * 3, radius: 10 }));
    const out = smartStroke(img, dabs, 100, 20);
    expect(at(out, 60, 33, 15)).toBe(255);
    expect(at(out, 60, 40, 15)).toBe(255);
    // El sujeto que el pincel tocó (x 26–29) no se borra.
    for (const x of [26, 27, 28, 29]) expect(at(out, 60, x, 15)).toBe(0);
    // Fuera del pincel no se borra nada.
    expect(at(out, 60, 50, 15)).toBe(0);
  });

  it('respeta la dureza del pincel en el borde del trazo', () => {
    expect(brushWeight(0, 10, 50)).toBe(1);
    expect(brushWeight(5, 10, 50)).toBe(1);
    expect(brushWeight(7.5, 10, 50)).toBeCloseTo(0.5, 5);
    expect(brushWeight(10, 10, 50)).toBe(0);
  });
});

describe('capa de lo borrado', () => {
  it('borrar se queda con el máximo y recuperar resta', () => {
    const layer = new Uint8Array([0, 100, 255, 0]);
    expect(combineLayer(layer, new Uint8Array([200, 50, 0, 0]), false)).toBe(true);
    expect([...layer]).toEqual([200, 100, 255, 0]);
    combineLayer(layer, new Uint8Array([255, 0, 128, 0]), true);
    expect([...layer]).toEqual([0, 100, 127, 0]);
    expect(combineLayer(layer, new Uint8Array(4), false)).toBe(false);
    expect(isEmptyLayer(new Uint8Array(3))).toBe(true);
    expect(isEmptyLayer(layer)).toBe(false);
  });

  it('en el procesado baja el alfa donde está borrado, sigue a la geometría y no toca el color', () => {
    const source = image(20, 10, (x) => [x * 10, 100, 50, 255]);
    // Capa a otra escala (40 × 20): borrada la mitad izquierda del original.
    const erase: GrayImage = { width: 40, height: 20, data: new Uint8Array(40 * 20) };
    for (let y = 0; y < 20; y += 1) for (let x = 0; x < 20; x += 1) erase.data[y * 40 + x] = 255;
    const edit: PhotoEdit = { ...neutralEdit(), erase: { src: 'asset:borrado1' } };
    const out = processImage(source, null, edit, { eraseMap: erase });
    expect(out.data[(5 * 20 + 2) * 4 + 3]).toBe(0);
    expect(out.data[(5 * 20 + 17) * 4 + 3]).toBe(255);
    expect(out.data[(5 * 20 + 17) * 4]).toBe(170);
    // Volteada: lo borrado (la izquierda del original) queda a la derecha.
    const flipped = processImage(source, null, { ...edit, flipX: true }, { eraseMap: erase });
    expect(flipped.data[(5 * 20 + 17) * 4 + 3]).toBe(0);
    expect(flipped.data[(5 * 20 + 2) * 4 + 3]).toBe(255);
    // Las vistas de comparar (sin luz ni color) no lo aplican; sin la capa cargada tampoco.
    expect(processImage(source, null, edit, { eraseMap: erase, tones: false }).data[(5 * 20 + 2) * 4 + 3]).toBe(255);
    // Con máscara en «limitar ajustes» lo borrado sigue borrado.
    const mask: GrayImage = { width: 20, height: 10, data: new Uint8Array(200).fill(255) };
    const both = processImage(source, mask, { ...edit, mask: { src: 'asset:m', inverted: false, mode: 'limit' }, adjust: { ...neutralEdit().adjust, brightness: 50 } }, { eraseMap: erase });
    expect(both.data[(5 * 20 + 2) * 4 + 3]).toBe(0);
    expect(both.data[(5 * 20 + 17) * 4 + 3]).toBe(255);
  });

  it('una edición con solo lo borrado no es neutra y cambia la clave de la imagen', () => {
    const edit: PhotoEdit = { ...neutralEdit(), erase: { src: 'asset:borrado1' } };
    expect(isNeutralEdit(edit)).toBe(false);
    expect(imageKey('asset:foto', edit)).not.toBe(imageKey('asset:foto', { ...edit, erase: { src: 'asset:borrado2' } }));
  });

  it('al ampliar se conserva si el encuadre no cambia y se quita si el contenido se movió', () => {
    const edit: PhotoEdit = { ...neutralEdit(), erase: { src: 'asset:borrado1' } };
    expect(carryEdit(edit, { moved: false })?.erase?.src).toBe('asset:borrado1');
    expect(carryEdit(edit, { moved: true })).toBeNull();
  });
});

const base = { name: 'x', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

/** Una edición tal como la guardaba el esquema 8: sin `erase`. */
function v8Edit(): Record<string, unknown> {
  const { erase: _erase, ...rest } = { ...neutralEdit(), adjust: { ...neutralEdit().adjust, exposure: 30 } };
  void _erase;
  return rest;
}

function v8Document(): Record<string, unknown> {
  return {
    schemaVersion: 8,
    id: 'doc1',
    name: 'Esquema 8',
    kind: 'square',
    width: 100,
    height: 100,
    unit: 'px',
    dpi: 72,
    createdAt: 1,
    updatedAt: 1,
    audio: [],
    pages: [
      {
        id: 'p1',
        name: 'Página 1',
        background: { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1, edit: v8Edit() },
        guides: [],
        transition: { type: 'none', duration: 600 },
        notes: '',
        duration: 5000,
        objects: [
          { ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: v8Edit() },
          { ...base, id: 'i2', type: 'image', src: 'asset:foto', fit: 'cover', edit: null },
          {
            ...base,
            id: 'g1',
            type: 'group',
            children: [{ ...base, id: 'f1', type: 'frame', shape: 'heart', src: 'asset:foto', fit: 'cover', fill: '#FFFFFF', stroke: null, strokeWidth: 0, edit: v8Edit() }],
          },
        ],
      },
    ],
  };
}

describe('migración 8 → 9 (Borrador)', () => {
  // Mejora, bloque 2: el esquema sube a 10 (pistas); lo del Borrador sigue igual.
  it('el esquema actual es 9 o más y lo guardado entra sin nada borrado en imágenes, marcos de grupos y fondos', () => {
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(9);
    const doc = parseDocument(v8Document());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const page = doc.pages[0];
    if (!page || page.background.type !== 'image') throw new Error('sin fondo');
    expect(page.background.edit?.erase).toBeNull();
    const [image, plain, group] = page.objects;
    expect(image?.type === 'image' && image.edit?.erase).toBeNull();
    expect(image?.type === 'image' && image.edit?.adjust.exposure).toBe(30);
    expect(plain?.type === 'image' && plain.edit).toBeNull();
    const frame = group?.type === 'group' ? group.children[0] : null;
    expect(frame?.type === 'frame' && frame.edit?.erase).toBeNull();
  });

  it('lo mismo desde la base (sin validar) y desde el portapapeles', () => {
    const stored = upgradeStoredDocument(v8Document() as never);
    const object = stored.pages[0]?.objects[0];
    expect(object?.type === 'image' && object.edit?.erase).toBeNull();
    const [loose] = upgradeLooseObjects([{ ...base, id: 'i9', type: 'image', src: 'asset:foto', fit: 'cover', edit: v8Edit() } as never]);
    expect(loose?.type === 'image' && loose.edit?.erase).toBeNull();
  });

  it('valida la capa: solo un recurso propio con id seguro; lo dañado rechaza el archivo', () => {
    const good = { ...neutralEdit(), erase: { src: 'asset:borrado1' } };
    expect(parsePhotoEdit(good)?.erase?.src).toBe('asset:borrado1');
    for (const src of ['https://fuera/x.png', 'asset:../x', 'data:image/png;base64,AAAA', 42]) {
      expect(() => parsePhotoEdit({ ...good, erase: { src } })).toThrow(NoxaraError);
    }
    const { erase: _erase, ...withoutField } = good;
    void _erase;
    expect(() => parsePhotoEdit(withoutField)).toThrow(NoxaraError);
  });

  it('la capa cuenta como recurso del documento (viaja en el .noxara, versiones y limpieza)', () => {
    const raw = v8Document();
    raw.schemaVersion = 9;
    const page = (raw.pages as Record<string, unknown>[])[0] as Record<string, unknown>;
    (page.objects as Record<string, unknown>[])[0] = { ...base, id: 'i1', type: 'image', src: 'asset:foto', fit: 'cover', edit: { ...neutralEdit(), erase: { src: 'asset:borrado1' } } };
    page.background = { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1, edit: { ...neutralEdit(), erase: null } };
    (page.objects as Record<string, unknown>[])[2] = { ...base, id: 'g1', type: 'group', children: [{ ...base, id: 'f1', type: 'frame', shape: 'heart', src: 'asset:foto', fit: 'cover', fill: '#FFFFFF', stroke: null, strokeWidth: 0, edit: null }] };
    const doc = parseDocument(raw);
    expect(collectEraseIds(doc)).toEqual(['borrado1']);
    expect(collectEditAssetIds(doc)).toContain('borrado1');
    expect(collectAssetIds(doc)).toContain('borrado1');
  });
});
