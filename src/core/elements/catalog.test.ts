import { describe, expect, it } from 'vitest';
import { makeDocument } from '../../test/helpers';
import { parseDocument } from '../document/validate';
import { objectFromSeed, seedAspect } from './build';
import { CATALOG, ELEMENT_KINDS, searchCatalog } from './catalog';

const base = { name: 'n', x: 0, y: 0, width: 300, height: 300, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

describe('catálogo de elementos', () => {
  it('trae una cantidad útil de cada clase', () => {
    const count = (kind: string) => CATALOG.filter((element) => element.kind === kind).length;
    expect(count('shapes')).toBeGreaterThanOrEqual(20);
    expect(count('lines')).toBeGreaterThanOrEqual(6);
    expect(count('icons')).toBeGreaterThanOrEqual(150);
    expect(count('illustrations')).toBeGreaterThanOrEqual(12);
    expect(count('stickers')).toBeGreaterThanOrEqual(16);
    expect(count('frames')).toBeGreaterThanOrEqual(8);
    expect(count('decorations')).toBeGreaterThanOrEqual(12);
    expect(new Set(CATALOG.map((element) => element.kind))).toEqual(new Set(ELEMENT_KINDS));
  });

  it('ningún id se repite y todos tienen nombre propio en español', () => {
    expect(new Set(CATALOG.map((element) => element.id)).size).toBe(CATALOG.length);
    for (const element of CATALOG) expect(element.name, element.id).not.toBe(element.id.split(':')[1]);
  });

  it('todos pasan la validación del documento', () => {
    const doc = makeDocument();
    const objects = CATALOG.map((element, index) => objectFromSeed(element.seed, { ...base, id: `e${index}` }));
    const parsed = parseDocument({ ...doc, pages: [{ ...doc.pages[0], objects }] });
    expect(parsed.pages[0]?.objects).toHaveLength(CATALOG.length);
  });

  it('cada elemento tiene una proporción con sentido', () => {
    for (const element of CATALOG) expect(seedAspect(element.seed), element.id).toBeGreaterThan(0.2);
  });

  it('la línea se centra en la altura pedida', () => {
    const line = objectFromSeed({ type: 'line', dash: 'solid', startCap: 'none', endCap: 'none' }, { ...base, id: 'l', y: 100, height: 75 });
    expect(line.height).toBeLessThan(75);
    expect(line.y + line.height / 2).toBeCloseTo(137.5);
  });
});

describe('búsqueda de elementos', () => {
  const names = (query: string) => searchCatalog(query).map((element) => element.name);

  it('no distingue acentos ni mayúsculas', () => {
    expect(names('CORAZON')).toEqual(names('corazón'));
    expect(names('corazon')).toContain('Corazón');
  });

  it('busca también en las palabras clave', () => {
    expect(names('cumpleanos')).toContain('Pastel');
  });

  it('exige todas las palabras', () => {
    expect(names('marco corazon')).toEqual(['Marco de corazón']);
  });

  it('sin texto devuelve todo y con un texto raro, nada', () => {
    expect(searchCatalog('')).toHaveLength(CATALOG.length);
    expect(searchCatalog('zzzzzz')).toEqual([]);
  });
});
