// Etapa 8: páginas, migración 6 → 7, numeración automática y adaptar páginas de otro tamaño.
import { describe, expect, it } from 'vitest';
import { makeDocument } from '../../test/helpers';
import { NoxaraError } from '../errors';
import { newPage } from './create';
import { DOCUMENT_SCHEMA_VERSION, type GroupObject, type NoxaraDocument, type RectObject, type TextObject } from './model';
import {
  applyBackgroundToAll,
  applyTransitionToAll,
  clonePage,
  duplicatePage,
  fitPageToSize,
  insertPages,
  insertPagesAfter,
  movePage,
  pageNumberText,
  patchPage,
  removePage,
  renumberPages,
} from './pages';
import { parseDocument, upgradeStoredDocument } from './validate';

const base = { x: 0, y: 0, width: 100, height: 40, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

function text(id: string, extra: Partial<TextObject> = {}): TextObject {
  return {
    ...base,
    id,
    name: id,
    type: 'text',
    text: '?',
    fontFamily: 'Inter Variable',
    fontSize: 20,
    fontWeight: 400,
    italic: false,
    underline: false,
    color: '#000000',
    align: 'center',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
    ...extra,
  };
}

function rect(id: string, extra: Partial<RectObject> = {}): RectObject {
  return { ...base, id, name: id, type: 'rect', fill: '#FF0000', stroke: '#000000', strokeWidth: 4, gradient: null, cornerRadius: 10, ...extra };
}

/** Documento de `count` páginas llamadas A, B, C… */
function docWith(count: number): NoxaraDocument {
  const doc = makeDocument('Presentación');
  doc.pages = Array.from({ length: count }, (_, index) => ({ ...newPage(String.fromCharCode(65 + index)), id: `p${index + 1}` }));
  return doc;
}

const names = (doc: NoxaraDocument) => doc.pages.map((page) => page.name).join('');

/** Un documento guardado con el esquema 6 (Etapa 7): páginas sin transición ni notas. */
function v6Document(): Record<string, unknown> {
  const doc = docWith(2);
  return {
    ...doc,
    schemaVersion: 6,
    pages: doc.pages.map(({ transition: _transition, notes: _notes, ...page }) => ({ ...page, objects: [text('t1')] })),
  };
}

describe('migración 6 → 7 (presentaciones)', () => {
  it('las páginas guardadas entran sin transición ni notas y se ven igual', () => {
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(7);
    const doc = parseDocument(v6Document());
    expect(doc.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    for (const page of doc.pages) {
      expect(page.transition).toEqual({ type: 'none', duration: 600 });
      expect(page.notes).toBe('');
    }
    const [object] = doc.pages[0]?.objects ?? [];
    expect(object).toMatchObject({ type: 'text', text: '?' });
    expect(object && 'pageNumber' in object).toBe(false);
  });

  it('lo guardado en esta base también sube, sin pisar lo que ya trae', () => {
    const upgraded = upgradeStoredDocument(v6Document() as never);
    expect(upgraded.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(upgraded.pages[1]?.transition.type).toBe('none');
    const raw = v6Document();
    (raw.pages as Record<string, unknown>[])[0] = { ...(raw.pages as Record<string, unknown>[])[0], notes: 'ya estaba' };
    expect(parseDocument(raw).pages[0]?.notes).toBe('ya estaba');
  });

  it('valida transición, notas y numeración; rechaza lo desconocido', () => {
    const doc = docWith(1);
    const page = doc.pages[0];
    if (!page) throw new Error('sin página');
    const good = parseDocument({ ...doc, pages: [{ ...page, transition: { type: 'zoom', duration: 1234.4 }, notes: 'Hola', objects: [text('n', { pageNumber: 'of-total' })] }] });
    expect(good.pages[0]?.transition).toEqual({ type: 'zoom', duration: 1234 });
    expect(good.pages[0]?.objects[0]).toMatchObject({ pageNumber: 'of-total' });
    const bad = (patch: Record<string, unknown>) => () => parseDocument({ ...doc, pages: [{ ...page, ...patch }] });
    expect(bad({ transition: { type: 'espiral', duration: 500 } })).toThrow(NoxaraError);
    expect(bad({ transition: { type: 'fade', duration: 50 } })).toThrow(NoxaraError);
    expect(bad({ transition: { type: 'fade', duration: 60000 } })).toThrow(NoxaraError);
    expect(bad({ transition: undefined })).toThrow(NoxaraError);
    expect(bad({ notes: 42 })).toThrow(NoxaraError);
    expect(bad({ notes: 'x'.repeat(20001) })).toThrow(NoxaraError);
    expect(bad({ objects: [text('n', { pageNumber: 'romano' as never })] })).toThrow(NoxaraError);
  });
});

describe('operaciones de páginas', () => {
  it('reordena: lleva una página a otra posición y conserva las demás', () => {
    const doc = docWith(4);
    expect(names(movePage(doc, 'p1', 2))).toBe('BCAD');
    expect(names(movePage(doc, 'p4', 0))).toBe('DABC');
    expect(names(movePage(doc, 'p2', 99))).toBe('ACDB');
    expect(movePage(doc, 'p2', 1)).toBe(doc);
    expect(movePage(doc, 'nada', 0)).toBe(doc);
    // Las páginas que no se tocan son las mismas (el lienzo y las miniaturas no se rehacen).
    const moved = movePage(doc, 'p1', 3);
    expect(moved.pages.find((page) => page.id === 'p2')).toBe(doc.pages[1]);
  });

  it('duplica con ids nuevos justo detrás, y borra sin dejar el documento vacío', () => {
    const doc = docWith(2);
    doc.pages[0]?.objects.push(rect('r1'));
    doc.pages[0]?.guides.push({ id: 'g1', axis: 'x', position: 10 });
    const result = duplicatePage(doc, 'p1', (name) => `${name} copia`);
    expect(result).not.toBeNull();
    const copy = result?.doc.pages[1];
    expect(result?.doc.pages.map((page) => page.name)).toEqual(['A', 'A copia', 'B']);
    expect(copy?.id).toBe(result?.pageId);
    expect(copy?.id).not.toBe('p1');
    expect(copy?.objects[0]?.id).not.toBe('r1');
    expect(copy?.guides[0]?.id).not.toBe('g1');
    expect(copy?.objects[0]).toMatchObject({ type: 'rect', fill: '#FF0000' });

    const removed = removePage(doc, 'p2');
    expect(removed?.pageId).toBe('p1');
    expect(removed?.doc.pages).toHaveLength(1);
    expect(removePage(removed?.doc as NoxaraDocument, 'p1')).toBeNull();
    // Al borrar la del medio se pasa a la siguiente.
    expect(removePage(docWith(3), 'p2')?.pageId).toBe('p3');
  });

  it('inserta páginas en una posición o detrás de otra', () => {
    const doc = docWith(3);
    const extra = [newPage('X'), newPage('Y')];
    expect(names(insertPagesAfter(doc, 'p1', extra))).toBe('AXYBC');
    expect(names(insertPagesAfter(doc, 'p3', extra))).toBe('ABCXY');
    expect(names(insertPages(doc, extra, 0))).toBe('XYABC');
    expect(insertPages(doc, [], 1)).toBe(doc);
  });

  it('cambia nombre, fondo, transición y notas de una página', () => {
    const doc = docWith(2);
    expect(patchPage(doc, 'p1', { name: 'Portada' }).pages[0]?.name).toBe('Portada');
    expect(patchPage(doc, 'p1', { name: '   ' })).toBe(doc);
    expect(patchPage(doc, 'p1', { notes: 'Recordar el precio' }).pages[0]?.notes).toBe('Recordar el precio');
    const transition = { type: 'slide' as const, duration: 800 };
    expect(patchPage(doc, 'p2', { transition }).pages[1]?.transition).toEqual(transition);
    expect(patchPage(doc, 'nada', { notes: 'x' })).toBe(doc);
  });

  it('aplica un fondo o una transición a todas las páginas, cada una con su copia', () => {
    const doc = docWith(3);
    const background = { type: 'linear' as const, angle: 30, from: '#111111', to: '#7C3AED' };
    const all = applyBackgroundToAll(doc, background);
    expect(all.pages.every((page) => JSON.stringify(page.background) === JSON.stringify(background))).toBe(true);
    expect(all.pages[0]?.background).not.toBe(all.pages[1]?.background);
    expect(applyBackgroundToAll(all, background)).toBe(all);
    const fade = applyTransitionToAll(doc, { type: 'fade', duration: 400 });
    expect(fade.pages.map((page) => page.transition.type)).toEqual(['fade', 'fade', 'fade']);
  });

  it('una página clonada no comparte nada con la original', () => {
    const page = newPage('A');
    page.objects.push({ ...base, id: 'g', name: 'g', type: 'group', children: [rect('hijo')] } as GroupObject);
    const copy = clonePage(page);
    const group = copy.objects[0] as GroupObject;
    expect(group.id).not.toBe('g');
    expect(group.children[0]?.id).not.toBe('hijo');
    group.children[0]!.x = 500;
    expect((page.objects[0] as GroupObject).children[0]?.x).toBe(0);
  });
});

describe('numeración automática', () => {
  it('escribe el número de cada página, también dentro de grupos, y sigue al reordenar', () => {
    expect(pageNumberText('number', 3, 12)).toBe('3');
    expect(pageNumberText('of-total', 3, 12)).toBe('3 / 12');
    const doc = docWith(3);
    doc.pages[0]?.objects.push(text('a', { pageNumber: 'number' }));
    doc.pages[1]?.objects.push({ ...base, id: 'g', name: 'g', type: 'group', children: [text('b', { pageNumber: 'of-total' })] } as GroupObject);
    doc.pages[2]?.objects.push(text('c'));
    const numbered = renumberPages(doc);
    expect(numbered.pages[0]?.objects[0]).toMatchObject({ text: '1' });
    expect((numbered.pages[1]?.objects[0] as GroupObject).children[0]).toMatchObject({ text: '2 / 3' });
    expect(numbered.pages[2]?.objects[0]).toMatchObject({ text: '?' });
    // Sin cambios devuelve el mismo documento.
    expect(renumberPages(numbered)).toBe(numbered);
    // Mover y borrar renumeran solos.
    const moved = movePage(numbered, 'p1', 2);
    expect(moved.pages[2]?.objects[0]).toMatchObject({ text: '3' });
    expect((moved.pages[0]?.objects[0] as GroupObject).children[0]).toMatchObject({ text: '1 / 3' });
    const removed = removePage(numbered, 'p3');
    expect((removed?.doc.pages[1]?.objects[0] as GroupObject).children[0]).toMatchObject({ text: '2 / 2' });
  });
});

describe('adaptar una página de otro tamaño', () => {
  it('escala por igual, centra y escala contornos, esquinas, letra y guías', () => {
    const page = newPage('A');
    page.objects.push(rect('r', { x: 100, y: 0, width: 200, height: 100 }), text('t', { x: 0, y: 0, fontSize: 40 }));
    page.guides.push({ id: 'g', axis: 'x', position: 500 });
    // De 1000 × 1000 a 2000 × 1000: escala 1, centrado con 500 a cada lado.
    const wide = fitPageToSize(page, { width: 1000, height: 1000 }, { width: 2000, height: 1000 });
    expect(wide.objects[0]).toMatchObject({ x: 600, y: 0, width: 200, height: 100, strokeWidth: 4, cornerRadius: 10 });
    expect(wide.guides[0]?.position).toBe(1000);
    // De 1000 × 1000 a 500 × 2000: escala 0,5, centrado en vertical.
    const tall = fitPageToSize(page, { width: 1000, height: 1000 }, { width: 500, height: 2000 });
    expect(tall.objects[0]).toMatchObject({ x: 50, y: 750, width: 100, height: 50, strokeWidth: 2, cornerRadius: 5 });
    expect(tall.objects[1]).toMatchObject({ fontSize: 20 });
    expect(fitPageToSize(page, { width: 10, height: 10 }, { width: 10, height: 10 })).toBe(page);
  });
});
