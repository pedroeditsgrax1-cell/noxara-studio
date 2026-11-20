import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_SCHEMA_VERSION,
  assetIdFromRef,
  assetRef,
  collectAssetIds,
  type GroupObject,
  type ImageObject,
  type NoxaraDocument,
} from '../core/document/model';
import { addAssets, getAsset, listLibraryAssets } from '../storage/assets';
import { createProject, createProjectWithAssets, getDocument, listProjects } from '../storage/projects';
import { getDb } from '../storage/db';
import { addVersion, listVersions } from '../storage/versions';
import { makeFont } from '../test/fonts';
import { PNG_BYTES, SVG_TEXT, makeAsset, makeDocument, makeImageDocument } from '../test/helpers';
import { noxaraFileName } from './format';
import { importProjectBytes, importProjectFile } from './import';
import { parseNoxara } from './read';
import { exportProject, packNoxara } from './write';

async function exportedBytes(id: string): Promise<Uint8Array> {
  const { blob } = await exportProject(id);
  return new Uint8Array(await blob.arrayBuffer());
}

const MANIFEST = { format: 'noxara', version: 1, appVersion: '0.1.0', createdAt: '2026-11-06', name: 'x' };

function zipOf(files: Record<string, Uint8Array>): Uint8Array {
  return zipSync(files as Zippable);
}

function json(value: unknown): Uint8Array {
  return strToU8(JSON.stringify(value));
}

function validEntries(doc: NoxaraDocument = makeDocument()): Record<string, Uint8Array> {
  return { 'manifest.json': json(MANIFEST), 'document.json': json(doc) };
}

/** Comprueba el rechazo y que no quedó nada escrito en ningún almacén. */
async function expectRejected(bytes: Uint8Array, code: string): Promise<void> {
  await expect(importProjectBytes(bytes)).rejects.toMatchObject({ code });
  const db = await getDb();
  expect(await db.count('projects')).toBe(0);
  expect(await db.count('documents')).toBe(0);
  expect(await db.count('assets')).toBe(0);
}

describe('grupos y versiones en .noxara', () => {
  function groupedDoc(assetId: string): NoxaraDocument {
    const doc = makeImageDocument(assetId);
    const [image] = doc.pages[0]?.objects ?? [];
    if (!image) throw new Error('falta la imagen');
    const group: GroupObject = { ...image, id: 'grupo', type: 'group', name: 'Grupo', children: [image] } as GroupObject;
    return {
      ...doc,
      pages: [{ ...doc.pages[0]!, objects: [group], guides: [{ id: 'guia', axis: 'x', position: 42 }] }],
    };
  }

  it('conserva grupos y guías, con ids nuevos, y una imagen dentro de un grupo', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const meta = await createProject(groupedDoc(asset.id));
    expect(meta.assetIds).toEqual([asset.id]);

    const bytes = await exportedBytes(meta.id);
    expect(Object.keys(unzipSync(bytes))).toContain(`assets/${asset.id}.png`);

    const imported = await importProjectBytes(bytes);
    const copy = await getDocument(imported.id);
    const group = copy?.pages[0]?.objects[0] as GroupObject;
    const child = group.children[0] as ImageObject;

    expect(group.type).toBe('group');
    expect(group.id).not.toBe('grupo');
    expect(child.src).not.toBe(assetRef(asset.id));
    expect(imported.assetIds).toEqual([assetIdFromRef(child.src)]);
    expect(await getAsset(imported.assetIds[0]!)).toBeDefined();
    expect(copy?.pages[0]?.guides[0]).toMatchObject({ axis: 'x', position: 42 });
    expect(copy?.pages[0]?.guides[0]?.id).not.toBe('guia');
  });

  it('las versiones no viajan en el archivo', async () => {
    const meta = await createProject(makeDocument('Con historial'));
    const doc = await getDocument(meta.id);
    await addVersion(doc!, 'manual', '<svg/>');
    const names = Object.keys(unzipSync(await exportedBytes(meta.id)));
    expect(names.sort()).toEqual(['document.json', 'manifest.json']);
    const imported = await importProjectBytes(await exportedBytes(meta.id));
    expect(await listVersions(imported.id)).toEqual([]);
  });

  it('abre un .noxara hecho con el esquema anterior', async () => {
    const doc = makeDocument('De la etapa 1');
    const page = { ...doc.pages[0]! } as Partial<NoxaraDocument['pages'][number]>;
    delete page.guides;
    const bytes = zipOf(validEntries({ ...doc, schemaVersion: 1, pages: [page] } as unknown as NoxaraDocument));
    const imported = await importProjectBytes(bytes);
    const copy = await getDocument(imported.id);
    expect(copy?.name).toBe('De la etapa 1');
    expect(copy?.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(copy?.pages[0]?.guides).toEqual([]);
  });

  it('un archivo exportado ahora lleva el esquema nuevo', async () => {
    const meta = await createProject(makeDocument());
    expect(parseNoxara(await exportedBytes(meta.id)).document.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
  });
});

describe('ida y vuelta de .noxara', () => {
  it('conserva páginas, objetos y datos del documento', async () => {
    const original = makeDocument('Ida y vuelta');
    original.pages.push({
      id: 'pagina2',
      name: 'Página 2',
      background: { type: 'linear', angle: 45, from: '#000', to: '#FFF' },
      objects: [],
      guides: [],
      transition: { type: 'push', duration: 900 },
      notes: 'Saludar y presentar el producto.\nSegunda línea con acentos: ñandú.',
    });
    const meta = await createProject(original);

    const imported = await importProjectBytes(await exportedBytes(meta.id));
    const copy = await getDocument(imported.id);

    expect(imported.id).not.toBe(meta.id);
    expect(imported.name).toBe('Ida y vuelta');
    expect(imported.pageCount).toBe(2);
    expect(copy?.pages[1]?.background).toEqual(original.pages[1]?.background);
    // Etapa 8: la transición y las notas del presentador viajan en el archivo.
    expect(copy?.pages[1]?.transition).toEqual({ type: 'push', duration: 900 });
    expect(copy?.pages[1]?.notes).toBe(original.pages[1]?.notes);
    expect(copy?.pages[0]?.transition).toEqual({ type: 'none', duration: 600 });
    expect(await listProjects()).toHaveLength(2);
  });

  it('incluye los recursos usados y crea copias con id propio', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const meta = await createProject(makeImageDocument(asset.id));

    const bytes = await exportedBytes(meta.id);
    expect(Object.keys(unzipSync(bytes)).sort()).toEqual([
      `assets/${asset.id}.png`,
      'document.json',
      'manifest.json',
    ]);

    const imported = await importProjectBytes(bytes);
    const copy = await getDocument(imported.id);
    const [newAssetId] = collectAssetIds(copy!);

    expect(newAssetId).toBeDefined();
    expect(newAssetId).not.toBe(asset.id);
    expect(imported.assetIds).toEqual([newAssetId]);
    const stored = await getAsset(newAssetId!);
    expect(stored?.origin).toBe('project');
    expect(stored?.type).toBe('image/png');
    expect(new Uint8Array(await stored!.blob.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('solo exporta los recursos que usa el documento', async () => {
    const used = makeAsset();
    const unused = makeAsset();
    await addAssets([used, unused]);
    const meta = await createProject(makeImageDocument(used.id));
    const names = Object.keys(unzipSync(await exportedBytes(meta.id)));
    expect(names).toContain(`assets/${used.id}.png`);
    expect(names).not.toContain(`assets/${unused.id}.png`);
  });

  it('admite SVG como recurso', async () => {
    const asset = makeAsset({
      type: 'image/svg+xml',
      blob: new Blob([SVG_TEXT], { type: 'image/svg+xml' }),
    });
    await addAssets([asset]);
    const meta = await createProject(makeImageDocument(asset.id));
    const imported = await importProjectBytes(await exportedBytes(meta.id));
    expect((await getAsset(imported.assetIds[0]!))?.type).toBe('image/svg+xml');
  });

  it('se puede importar dos veces sin chocar', async () => {
    const asset = makeAsset();
    await addAssets([asset]);
    const meta = await createProject(makeImageDocument(asset.id));
    const bytes = await exportedBytes(meta.id);
    const first = await importProjectBytes(bytes);
    const second = await importProjectBytes(bytes);
    expect(first.id).not.toBe(second.id);
    expect(first.assetIds[0]).not.toBe(second.assetIds[0]);
  });

  it('abre desde un archivo elegido por la persona', async () => {
    const bytes = await packNoxara(makeDocument('Desde archivo'), []);
    const file = new Blob([new Uint8Array(bytes)]);
    expect((await importProjectFile(file)).name).toBe('Desde archivo');
  });
});

describe('archivos .noxara inválidos', () => {
  it('rechaza lo que no es un ZIP', async () => {
    await expectRejected(strToU8('esto no es un zip'), 'noxara-not-zip');
    await expectRejected(new Uint8Array(0), 'noxara-not-zip');
  });

  it('rechaza un ZIP truncado', async () => {
    const bytes = zipOf(validEntries());
    await expectRejected(bytes.slice(0, bytes.length - 40), 'noxara-damaged');
  });

  it('rechaza un ZIP ajeno al formato', async () => {
    await expectRejected(zipOf({ 'manifest.json': json({ format: 'otro', version: 1 }), 'document.json': json({}) }), 'noxara-unknown-format');
    await expectRejected(zipOf({ 'document.json': json(makeDocument()) }), 'noxara-unknown-format');
  });

  it('avisa si viene de una versión más reciente', async () => {
    const entries = validEntries();
    entries['manifest.json'] = json({ ...MANIFEST, version: 99 });
    await expectRejected(zipOf(entries), 'noxara-newer-version');

    const doc = { ...makeDocument(), schemaVersion: 99 };
    await expectRejected(zipOf(validEntries(doc as NoxaraDocument)), 'noxara-newer-version');
  });

  it('rechaza rutas peligrosas', async () => {
    const paths = ['../fuera.json', 'assets/../../fuera.png', '/absoluta.json', 'C:/windows/x.png', 'assets\\x.png'];
    for (const path of paths) {
      await expectRejected(zipOf({ ...validEntries(), [path]: new Uint8Array([1]) }), 'noxara-unsafe-path');
    }
  });

  it('rechaza archivos desconocidos', async () => {
    await expectRejected(zipOf({ ...validEntries(), 'virus.exe': new Uint8Array([1]) }), 'noxara-unknown-file');
    await expectRejected(zipOf({ ...validEntries(), 'assets/x.html': new Uint8Array([1]) }), 'noxara-unknown-file');
    await expectRejected(zipOf({ ...validEntries(), 'assets/sobrante.png': PNG_BYTES }), 'noxara-unknown-file');
  });

  it('rechaza JSON roto y documentos mal formados', async () => {
    const broken = validEntries();
    broken['document.json'] = strToU8('{ no es json');
    await expectRejected(zipOf(broken), 'noxara-damaged');

    const cases: unknown[] = [
      { ...makeDocument(), pages: [] },
      { ...makeDocument(), width: -5 },
      { ...makeDocument(), width: 99999999 },
      { ...makeDocument(), name: 123 },
      { ...makeDocument(), kind: 'desconocido' },
      {
        ...makeDocument(),
        pages: [{ id: 'p', name: 'P', background: { type: 'solid', color: 'url(javascript:alert(1))' }, objects: [], guides: [] }],
      },
      {
        ...makeDocument(),
        pages: [{ id: 'p', name: 'P', background: { type: 'solid', color: '#000' }, objects: [{ type: 'script' }] }],
      },
    ];
    for (const doc of cases) {
      await expectRejected(zipOf(validEntries(doc as NoxaraDocument)), 'noxara-damaged');
    }
  });

  it('rechaza referencias a recursos que no vienen en el archivo', async () => {
    const doc = makeImageDocument('faltante');
    await expectRejected(zipOf(validEntries(doc)), 'noxara-missing-asset');
  });

  it('rechaza un recurso cuyo contenido no coincide con su extensión', async () => {
    const doc = makeImageDocument('imagen1');
    const entries = { ...validEntries(doc), 'assets/imagen1.png': strToU8('<html>no soy una imagen</html>') };
    await expectRejected(zipOf(entries), 'noxara-damaged');
  });

  it('rechaza una referencia con ruta dentro del documento', async () => {
    const doc = makeImageDocument('imagen1');
    const image = doc.pages[0]?.objects[0];
    if (image?.type === 'image') image.src = assetRef('../../x');
    await expectRejected(zipOf(validEntries(doc)), 'noxara-damaged');
  });

  it('un fallo al guardar no deja datos a medias', async () => {
    // Dos recursos con el mismo id fuerzan un error en mitad de la transacción.
    const doc = makeDocument();
    const { createProjectWithAssets } = await import('../storage/projects');
    const asset = makeAsset();
    await expect(createProjectWithAssets(doc, [asset, { ...asset }])).rejects.toBeDefined();
    const db = await getDb();
    expect(await db.count('projects')).toBe(0);
    expect(await db.count('documents')).toBe(0);
    expect(await db.count('assets')).toBe(0);
  });
});

describe('lectura y nombre de archivo', () => {
  it('descarta campos desconocidos del documento', () => {
    const doc = { ...makeDocument(), campoRaro: 'x' };
    const parsed = parseNoxara(zipOf(validEntries(doc as NoxaraDocument)));
    expect(parsed.document).not.toHaveProperty('campoRaro');
  });

  it('genera nombres válidos en Windows', () => {
    expect(noxaraFileName('Mi: cartel/final?')).toBe('Mi- cartel-final-.noxara');
    expect(noxaraFileName('CON')).toBe('proyecto.noxara');
    expect(noxaraFileName('...')).toBe('proyecto.noxara');
  });
});

describe('.noxara con objetos nuevos y fuentes', () => {
  const base = { name: 'x', x: 10, y: 10, width: 200, height: 100, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

  function fontAsset(overrides: Partial<Parameters<typeof makeAsset>[0]> = {}, bytes = makeFont({ name: 'Fuente Mía' })) {
    return makeAsset({
      name: 'Fuente Mía',
      type: 'font/ttf',
      category: 'font',
      size: bytes.length,
      width: null,
      height: null,
      hash: `h${bytes.length}`,
      embeddable: true,
      blob: new Blob([new Uint8Array(bytes)], { type: 'font/ttf' }),
      ...overrides,
    });
  }

  function textWith(fontFamily: string) {
    return {
      ...base,
      id: 'texto',
      type: 'text' as const,
      text: 'Hola',
      fontFamily,
      fontSize: 40,
      fontWeight: 400,
      italic: false,
      underline: true,
      color: '#000000',
      align: 'left' as const,
      lineHeight: 1.2,
      letterSpacing: 0,
      stroke: '#FFFFFF',
      strokeWidth: 2,
      gradient: { angle: 45, from: '#000000', to: '#FFFFFF' },
      curve: 30,
    };
  }

  it('todo lo nuevo sobrevive a la ida y vuelta', async () => {
    const image = makeAsset();
    const bg = makeAsset();
    const font = fontAsset();
    await addAssets([image, bg, font]);
    const doc = makeDocument();
    const page = doc.pages[0];
    if (!page) throw new Error('sin página');
    page.background = { type: 'image', src: assetRef(bg.id), fit: 'tile', scale: 0.25 };
    page.objects = [
      textWith(`nxf-${font.id}`),
      { ...base, id: 'marco', type: 'frame', shape: 'heart', src: assetRef(image.id), fit: 'cover', fill: '#FFFFFF', stroke: null, strokeWidth: 0 },
      { ...base, id: 'poli', type: 'polygon', sides: 6, fill: '#000000', stroke: null, strokeWidth: 0, gradient: null },
      { ...base, id: 'estrella', type: 'star', points: 5, innerRatio: 0.5, fill: '#000000', stroke: null, strokeWidth: 0, gradient: null },
      { ...base, id: 'linea', type: 'line', stroke: '#000000', strokeWidth: 4, dash: 'dotted', startCap: 'circle', endCap: 'arrow' },
      {
        ...base,
        id: 'vector',
        type: 'vector',
        viewWidth: 10,
        viewHeight: 10,
        shadow: { color: '#00000080', blur: 4, offsetX: 1, offsetY: 2 },
        parts: [{ d: 'M0 0H10', fill: null, stroke: '#000000', strokeWidth: 1, opacity: 1, linecap: 'round', linejoin: 'round', fillRule: 'nonzero', transform: [1, 0, 0, 1, 2, 3] }],
      },
    ];
    await createProject(doc);
    const bytes = await exportedBytes(doc.id);
    expect(Object.keys(unzipSync(bytes)).filter((path) => path.endsWith('.ttf'))).toHaveLength(1);

    const meta = await importProjectBytes(bytes);
    const copy = await getDocument(meta.id);
    const objects = copy?.pages[0]?.objects ?? [];
    expect(objects.map((object) => object.type)).toEqual(['text', 'frame', 'polygon', 'star', 'line', 'vector']);
    expect(objects[0]).toMatchObject({ curve: 30, underline: true, stroke: '#FFFFFF' });
    expect(objects[5]).toMatchObject({ shadow: { blur: 4 } });
    expect(copy?.pages[0]?.background).toMatchObject({ type: 'image', fit: 'tile' });
    // Las imágenes son copias propias; los recursos se conservan aunque se borre el original.
    for (const id of collectAssetIds(copy as NoxaraDocument)) expect(await getAsset(id)).toBeDefined();
  });

  it('una fuente ya guardada se reutiliza y no se duplica', async () => {
    const bytes = makeFont({ name: 'Fuente Mía' });
    const hash = await (await import('../core/fonts/inspect')).fontHash(bytes);
    const font = fontAsset({ hash }, bytes);
    await addAssets([font]);
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith(`nxf-${font.id}`));
    await createProject(doc);
    const meta = await importProjectBytes(await exportedBytes(doc.id));
    const copy = await getDocument(meta.id);
    expect(copy?.pages[0]?.objects[0]).toMatchObject({ fontFamily: `nxf-${font.id}` });
    expect((await listLibraryAssets()).filter((asset) => asset.type === 'font/ttf')).toHaveLength(1);
  });

  it('una fuente nueva llega a la biblioteca con su nombre', async () => {
    const font = fontAsset();
    await addAssets([font]);
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith(`nxf-${font.id}`));
    await createProject(doc);
    const bytes = await exportedBytes(doc.id);
    await (await getDb()).clear('assets');
    const meta = await importProjectBytes(bytes);
    const copy = await getDocument(meta.id);
    const family = copy?.pages[0]?.objects[0];
    const [stored] = await listLibraryAssets();
    expect(stored).toMatchObject({ name: 'Fuente Mía', type: 'font/ttf', origin: 'library', category: 'font' });
    expect(family).toMatchObject({ fontFamily: `nxf-${stored?.id}` });
  });

  it('una fuente que prohíbe incrustarse no viaja, y se avisa', async () => {
    const font = fontAsset({ embeddable: false });
    await addAssets([font]);
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith(`nxf-${font.id}`));
    await createProject(doc);
    const { blob, omittedFonts } = await exportProject(doc.id);
    expect(omittedFonts).toEqual(['Fuente Mía']);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Object.keys(unzipSync(bytes)).some((path) => path.endsWith('.ttf'))).toBe(false);
    const meta = await importProjectBytes(bytes);
    expect((await getDocument(meta.id))?.pages[0]?.objects[0]).toMatchObject({ type: 'text' });
  });

  it('una fuente sin el archivo no impide guardar el proyecto', async () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith('nxf-perdida'));
    await createProjectWithAssets(doc, []);
    await expect(exportProject(doc.id)).resolves.toMatchObject({ omittedFonts: [] });
  });

  it('rechaza una fuente dañada dentro del archivo', async () => {
    const font = makeFont().subarray(0, 40);
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith('nxf-mala'));
    const bytes = zipOf({ ...validEntries(doc), 'assets/mala.ttf': font });
    await expectRejected(bytes, 'noxara-damaged');
  });

  it('rechaza una imagen que dice ser fuente', async () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textWith('nxf-mala'));
    await expectRejected(zipOf({ ...validEntries(doc), 'assets/mala.ttf': PNG_BYTES }), 'noxara-damaged');
  });

  it('rechaza una fuente que nadie usa', async () => {
    await expectRejected(zipOf({ ...validEntries(), 'assets/sobra.ttf': makeFont() }), 'noxara-unknown-file');
  });

  it('el manifiesto con fuentes se valida', () => {
    const doc = makeDocument();
    const bad = { 'manifest.json': json({ ...MANIFEST, fonts: 'nada' }), 'document.json': json(doc) };
    expect(() => parseNoxara(zipOf(bad))).toThrowError();
  });

  it('un archivo de la versión anterior del paquete se sigue abriendo', async () => {
    const old = { ...makeDocument(), schemaVersion: 2 };
    const meta = await importProjectBytes(zipOf(validEntries(old as NoxaraDocument)));
    expect((await getDocument(meta.id))?.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
  });
});
