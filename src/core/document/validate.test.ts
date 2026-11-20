import { describe, expect, it } from 'vitest';
import { cloneDocument } from './create';
import { DOCUMENT_SCHEMA_VERSION, collectAssetIds, walkObjects, type GroupObject, type NoxaraDocument } from './model';
import { parseDocument, upgradeStoredDocument } from './validate';
import { makeDocument } from '../../test/helpers';

const rect = (id: string) => ({
  id,
  type: 'rect',
  name: id,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  shadow: null,
  fill: '#000000',
  stroke: null,
  strokeWidth: 0,
  cornerRadius: 0,
  gradient: null,
});

const group = (id: string, children: unknown[]) => ({ ...rect(id), type: 'group', children });

function withObjects(objects: unknown[], extra: Record<string, unknown> = {}): unknown {
  const doc = makeDocument();
  return { ...doc, pages: [{ ...doc.pages[0], objects, ...extra }] };
}

/** Documento tal como lo escribía la Etapa 1. */
function legacy(): Record<string, unknown> {
  const doc = makeDocument('Antiguo');
  const page = doc.pages[0] as NoxaraDocument['pages'][number];
  const { guides: _guides, ...oldPage } = page;
  return { ...doc, schemaVersion: 1, pages: [{ ...oldPage, objects: [rect('a')] }] };
}

describe('migración del esquema', () => {
  it('abre un documento de la versión 1 y le añade guías', () => {
    const doc = parseDocument(legacy());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(doc.pages[0]?.guides).toEqual([]);
    expect(doc.pages[0]?.objects[0]?.id).toBe('a');
  });

  it('sube también lo guardado en la base sin perder nada', () => {
    const old = legacy() as unknown as NoxaraDocument;
    const doc = upgradeStoredDocument(old);
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(doc.pages[0]?.guides).toEqual([]);
    expect(doc.name).toBe('Antiguo');
  });

  it('no toca un documento que ya está al día', () => {
    const doc = makeDocument();
    expect(upgradeStoredDocument(doc)).toBe(doc);
  });

  it('rechaza un documento de una versión futura', () => {
    expect(() => parseDocument({ ...makeDocument(), schemaVersion: DOCUMENT_SCHEMA_VERSION + 1 })).toThrow(
      'noxara-newer-version',
    );
  });
});

describe('grupos y guías en documentos externos', () => {
  it('acepta grupos anidados y guías', () => {
    const value = withObjects([group('g', [rect('a'), group('h', [rect('b')])])], {
      guides: [{ id: 'g1', axis: 'x', position: 120 }],
    });
    const doc = parseDocument(value);
    const parsed = doc.pages[0]?.objects[0] as GroupObject;
    expect(parsed.children).toHaveLength(2);
    expect(doc.pages[0]?.guides[0]).toEqual({ id: 'g1', axis: 'x', position: 120 });
  });

  it('rechaza ids repetidos entre un grupo y sus hijos', () => {
    expect(() => parseDocument(withObjects([group('g', [rect('g')])]))).toThrow('noxara-damaged');
    expect(() => parseDocument(withObjects([group('g', [rect('a')]), rect('a')]))).toThrow('noxara-damaged');
  });

  it('rechaza una anidación absurda', () => {
    let nested: unknown = rect('hoja');
    for (let depth = 0; depth < 40; depth += 1) nested = group(`g${depth}`, [nested]);
    expect(() => parseDocument(withObjects([nested]))).toThrow('noxara-damaged');
  });

  it('rechaza guías mal formadas', () => {
    expect(() => parseDocument(withObjects([], { guides: [{ id: 'g', axis: 'z', position: 1 }] }))).toThrow(
      'noxara-damaged',
    );
  });

  it('cuenta las imágenes dentro de grupos', () => {
    const image = { ...rect('i'), type: 'image', src: 'asset:abc', fit: 'cover' };
    const doc = parseDocument(withObjects([group('g', [image])]));
    expect(collectAssetIds(doc)).toEqual(['abc']);
  });
});

describe('copias', () => {
  it('renueva los ids de hijos y guías', () => {
    const doc = parseDocument(
      withObjects([group('g', [rect('a')])], { guides: [{ id: 'g1', axis: 'y', position: 5 }] }),
    );
    const copy = cloneDocument(doc);
    const seen: string[] = [];
    walkObjects(copy.pages[0]?.objects ?? [], (object) => seen.push(object.id));
    expect(seen).toHaveLength(2);
    expect(seen).not.toContain('g');
    expect(seen).not.toContain('a');
    expect(copy.pages[0]?.guides[0]?.id).not.toBe('g1');
    expect(copy.pages[0]?.guides[0]?.position).toBe(5);
  });
});

describe('migración a la versión 3 y objetos nuevos', () => {
  const v2Text = {
    ...rect('t'),
    type: 'text',
    text: 'Hola',
    fontFamily: 'Inter Variable',
    fontSize: 40,
    fontWeight: 400,
    italic: false,
    color: '#000000',
    align: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
  };
  const strip = <T extends Record<string, unknown>>(object: T, ...keys: string[]) =>
    Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
  const version2 = (objects: unknown[]) => ({ ...(withObjects(objects) as object), schemaVersion: 2 });

  it('un documento de la versión 2 se abre sin cambiar de aspecto', () => {
    const oldRect = strip(rect('r'), 'shadow', 'gradient');
    const oldGroup = { ...strip(group('g', [strip(v2Text, 'shadow', 'gradient')]), 'shadow', 'gradient', 'fill', 'stroke', 'strokeWidth', 'cornerRadius') };
    const doc = parseDocument(version2([oldRect, oldGroup]));
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const [first, second] = doc.pages[0]?.objects ?? [];
    expect(first).toMatchObject({ type: 'rect', shadow: null, gradient: null });
    const child = second?.type === 'group' ? second.children[0] : undefined;
    expect(child).toMatchObject({ underline: false, stroke: null, strokeWidth: 0, gradient: null, curve: 0, shadow: null });
  });

  it('la base también migra lo guardado, hijos incluidos', () => {
    const stored = version2([group('g', [strip(v2Text, 'shadow', 'gradient')])]) as unknown as NoxaraDocument;
    const upgraded = upgradeStoredDocument(stored);
    expect(upgraded.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    const top = upgraded.pages[0]?.objects[0];
    expect(top?.type === 'group' ? top.children[0] : null).toMatchObject({ curve: 0 });
  });

  it('un documento de la Etapa 1 sigue subiendo por todos los pasos', () => {
    const page = { id: 'p', name: 'P', background: { type: 'solid', color: '#FFFFFF' }, objects: [strip(rect('r'), 'shadow', 'gradient')] };
    const doc = parseDocument({ ...makeDocument(), schemaVersion: 1, pages: [page] });
    expect(doc.pages[0]?.guides).toEqual([]);
    expect(doc.pages[0]?.objects[0]).toMatchObject({ shadow: null, gradient: null });
  });

  const shape = { ...rect('s') };
  const accepted = [
    ['polígono', { ...shape, type: 'polygon', sides: 6 }],
    ['estrella', { ...shape, type: 'star', points: 5, innerRatio: 0.5 }],
    ['línea', { ...strip(rect('l'), 'fill', 'gradient', 'cornerRadius'), type: 'line', stroke: '#000000', strokeWidth: 3, dash: 'dashed', startCap: 'none', endCap: 'arrow' }],
    ['marco vacío', { ...strip(rect('f'), 'gradient', 'cornerRadius'), type: 'frame', shape: 'heart', src: null, fit: 'cover' }],
  ] as const;

  it.each(accepted)('acepta %s', (_name, object) => {
    expect(parseDocument(withObjects([object])).pages[0]?.objects).toHaveLength(1);
  });

  const part = { d: 'M0 0L1 1Z', fill: '#000000', stroke: null, strokeWidth: 0, opacity: 1, linecap: 'butt', linejoin: 'miter', fillRule: 'nonzero', transform: null };
  const vector = (overrides: object) => ({ ...strip(rect('v'), 'fill', 'stroke', 'strokeWidth', 'gradient', 'cornerRadius'), type: 'vector', viewWidth: 10, viewHeight: 10, parts: [part], ...overrides });

  it('acepta un vector y descarta lo que no conoce', () => {
    const doc = parseDocument(withObjects([vector({ parts: [{ ...part, onload: 'alert(1)' }], script: 'x' })]));
    expect(JSON.stringify(doc)).not.toContain('alert');
    expect(JSON.stringify(doc)).not.toContain('script');
  });

  it.each([
    ['un trazado con marcado', vector({ parts: [{ ...part, d: 'M0 0"/><script>' }] })],
    ['una matriz incompleta', vector({ parts: [{ ...part, transform: [1, 0] }] })],
    ['una vista de tamaño cero', vector({ viewWidth: 0 })],
    ['un color que no es hexadecimal', vector({ parts: [{ ...part, fill: 'url(https://x.example)' }] })],
    ['un marco con forma inventada', { ...accepted[3][1], shape: 'inventada' }],
    ['un marco con ruta externa', { ...accepted[3][1], src: 'https://x.example/a.png' }],
    ['una línea con punta inventada', { ...accepted[2][1], endCap: 'lanza' }],
    ['un polígono de 500 lados', { ...accepted[0][1], sides: 500 }],
    ['una sombra con color raro', { ...rect('r'), shadow: { color: 'red', blur: 1, offsetX: 0, offsetY: 0 } }],
  ])('rechaza %s', (_name, object) => {
    expect(() => parseDocument(withObjects([object]))).toThrow();
  });

  it.each([
    ['patrón', { type: 'pattern', pattern: 'zigzag', color: '#000000', base: '#FFFFFF', scale: 1 }],
    ['textura', { type: 'texture', texture: 'paper', color: '#000000', base: '#FFFFFF', scale: 2 }],
    ['fotografía', { type: 'image', src: 'asset:abc', fit: 'cover', scale: 1 }],
    ['mosaico', { type: 'image', src: 'asset:abc', fit: 'tile', scale: 0.25 }],
  ])('acepta un fondo de %s', (_name, background) => {
    // Desde el esquema 4 los fondos de imagen llevan su edición fotográfica, vacía si no hay.
    const expected = background.type === 'image' ? { ...background, edit: null } : background;
    expect(parseDocument(withObjects([], { background })).pages[0]?.background).toEqual(expected);
  });

  it.each([
    ['un patrón desconocido', { type: 'pattern', pattern: 'x', color: '#000000', base: '#FFFFFF', scale: 1 }],
    ['una textura desconocida', { type: 'texture', texture: 'x', color: '#000000', base: '#FFFFFF', scale: 1 }],
    ['una imagen externa', { type: 'image', src: 'https://x.example/a.png', fit: 'cover', scale: 1 }],
    ['un ajuste inventado', { type: 'image', src: 'asset:abc', fit: 'x', scale: 1 }],
  ])('rechaza %s', (_name, background) => {
    expect(() => parseDocument(withObjects([], { background }))).toThrow();
  });

  it('el recurso del fondo y el del marco cuentan como usados', () => {
    const framed = { ...accepted[3][1], src: 'asset:marco' };
    const doc = parseDocument(withObjects([framed], { background: { type: 'image', src: 'asset:fondo', fit: 'cover', scale: 1 } }));
    expect(collectAssetIds(doc).sort()).toEqual(['fondo', 'marco']);
  });

  it('una fuente importada también cuenta como recurso usado', () => {
    const font = { ...v2Text, shadow: null, underline: false, stroke: null, strokeWidth: 0, gradient: null, curve: 0, fontFamily: 'nxf-abc' };
    expect(collectAssetIds(parseDocument(withObjects([font])))).toEqual(['abc']);
  });
});
