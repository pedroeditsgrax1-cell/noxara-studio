// Puente MCP: las operaciones que usa una IA siempre dejan un documento válido o fallan con un mensaje claro.
import { describe, expect, it } from 'vitest';
import { makeDocument } from '../test/helpers';
import { parseDocument } from '../core/document/validate';
import type { RectObject, TextObject } from '../core/document/model';
import {
  BridgeError,
  addObjects,
  animateObject,
  setPageTiming,
  addPage,
  deleteObjects,
  deletePage,
  editObject,
  readPage,
  renamePage,
  reorderObject,
  setPageBackground,
  summarize,
  toBackground,
} from './doc-ops';

const valid = (doc: unknown) => expect(() => parseDocument(JSON.parse(JSON.stringify(doc)))).not.toThrow();

describe('puente MCP: operaciones del documento', () => {
  it('agrega objetos con solo lo esencial y completa lo demás', () => {
    const doc = makeDocument();
    const { doc: next, ids } = addObjects(doc, 1, [
      { type: 'rect', x: 10, y: 10, width: 200, height: 100, fill: '#FF0000', cornerRadius: 12 },
      { type: 'text', x: 20, y: 300, width: 600, height: 80, text: 'Hola' },
      { type: 'star', x: 0, y: 0, width: 50, height: 50 },
      { type: 'group', x: 100, y: 100, width: 300, height: 300, children: [{ type: 'ellipse', x: 0, y: 0, width: 50, height: 50 }] },
    ]);
    expect(ids).toHaveLength(4);
    expect(next.pages[0]?.objects).toHaveLength(4);
    expect((next.pages[0]?.objects[1] as TextObject).fontFamily).toBe('Inter Variable');
    expect(doc.pages[0]?.objects).toHaveLength(0);
    valid(next);
  });

  it('pone imágenes de la Biblioteca (con o sin «asset:») y rechaza las desconocidas', () => {
    const doc = makeDocument();
    const library = new Set(['foto1']);
    const { doc: next } = addObjects(doc, 1, [{ type: 'image', src: 'foto1', x: 0, y: 0, width: 300, height: 200 }], library);
    const image = next.pages[0]?.objects[0] as { src: string; fit: string };
    expect(image.src).toBe('asset:foto1');
    expect(image.fit).toBe('cover');
    valid(next);
    expect(() => addObjects(doc, 1, [{ type: 'image', src: 'otra', x: 0, y: 0, width: 10, height: 10 }], library)).toThrow(BridgeError);
    const framed = addObjects(next, 1, [{ type: 'frame', shape: 'circle', src: 'asset:foto1', x: 0, y: 0, width: 100, height: 100 }], library);
    valid(framed.doc);
  });

  it('rechaza lo que el validador no aceptaría', () => {
    const doc = makeDocument();
    expect(() => addObjects(doc, 1, [{ type: 'rect', x: 0, y: 0, width: 10, height: 10, fill: 'rojo' }])).toThrow(BridgeError);
    expect(() => addObjects(doc, 1, [{ type: 'nube' }])).toThrow(BridgeError);
    expect(() => addObjects(doc, 9, [{ type: 'rect' }])).toThrow(BridgeError);
    expect(() => addObjects(doc, 1, [])).toThrow(BridgeError);
  });

  it('no deja usar imágenes que el proyecto no tiene', () => {
    const doc = makeDocument();
    expect(() => addObjects(doc, 1, [{ type: 'image', src: 'asset:inventado', fit: 'cover', x: 0, y: 0, width: 5, height: 5 }])).toThrow(BridgeError);
  });

  it('edita, reordena y elimina por id, también dentro de grupos', () => {
    const base = addObjects(makeDocument(), 1, [
      { type: 'rect', x: 0, y: 0, width: 10, height: 10 },
      { type: 'group', x: 0, y: 0, width: 50, height: 50, children: [{ type: 'rect', x: 0, y: 0, width: 5, height: 5, name: 'hijo' }] },
    ]);
    const [first, group] = base.ids as [string, string];
    const edited = editObject(base.doc, first, { fill: '#00FF00', id: 'otro', type: 'text' });
    const rect = edited.pages[0]?.objects[0] as RectObject;
    expect(rect.fill).toBe('#00FF00');
    expect(rect.id).toBe(first);
    expect(rect.type).toBe('rect');

    const front = reorderObject(edited, first, 'frente');
    expect(front.pages[0]?.objects.at(-1)?.id).toBe(first);
    expect(() => reorderObject(edited, first, 'arriba')).toThrow(BridgeError);

    const child = base.doc.pages[0]?.objects[1];
    const childId = child?.type === 'group' ? child.children[0]?.id : undefined;
    const removed = deleteObjects(front, [childId, group]);
    expect(removed.removed).toBe(1);
    expect(() => deleteObjects(front, ['no-existe'])).toThrow(BridgeError);
    expect(() => editObject(front, 'no-existe', { x: 1 })).toThrow(BridgeError);
    valid(removed.doc);
  });

  it('agrega, duplica, cambia y elimina páginas', () => {
    const base = addObjects(makeDocument(), 1, [{ type: 'rect', x: 0, y: 0, width: 10, height: 10 }]);
    const copy = addPage(base.doc, { name: 'Copia', duplicateOf: 1 });
    expect(copy.number).toBe(2);
    expect(copy.doc.pages[1]?.objects).toHaveLength(1);
    expect(copy.doc.pages[1]?.objects[0]?.id).not.toBe(base.ids[0]);

    const painted = setPageBackground(copy.doc, 2, { type: 'linear', angle: 90, from: '#000000', to: '#FFFFFF' });
    expect(painted.pages[1]?.background.type).toBe('linear');
    expect(renamePage(painted, 'Copia', 'Reverso').pages[1]?.name).toBe('Reverso');
    expect(() => renamePage(painted, 2, '  ')).toThrow(BridgeError);

    const fewer = deletePage(painted, 2);
    expect(fewer.pages).toHaveLength(1);
    expect(() => deletePage(fewer, 1)).toThrow(BridgeError);
    valid(fewer);
  });

  it('resume y lee páginas para que la IA sepa qué hay', () => {
    const base = addObjects(makeDocument(), 1, [{ type: 'text', x: 0, y: 0, width: 100, height: 30, text: 'Título' }]);
    expect(summarize(base.doc).paginas[0]?.objetos).toBe(1);
    const page = readPage(base.doc, 1, false);
    expect((page.objetos[0] as { texto: string }).texto).toBe('Título');
  });

  it('entiende el fondo como color o como objeto', () => {
    expect(toBackground('#112233')).toEqual({ type: 'solid', color: '#112233' });
    expect(toBackground(undefined)).toBeUndefined();
    expect(() => toBackground(5)).toThrow(BridgeError);
  });
});

describe('puente MCP: video (1.2.2)', () => {
  it('anima un objeto y ajusta la escena', () => {
    const { doc, ids } = addObjects(makeDocument(), 1, [{ type: 'text', text: 'Hola', x: 0, y: 0, width: 300, height: 60 }]);
    const animated = animateObject(doc, ids[0]!, {
      entrada: { tipo: 'slide', direccion: 'left', duracion: 0.8 },
      salida: 'fade',
      enfasis: 'pulse',
      inicio: 0.5,
      fin: 4,
    });
    const object = animated.pages[0]!.objects[0] as { animation: { start: number; end: number; enter: { type: string; duration: number }; exit: { type: string }; emphasis: { type: string } } };
    expect(object.animation.start).toBe(500);
    expect(object.animation.end).toBe(4000);
    expect(object.animation.enter).toMatchObject({ type: 'slide', duration: 800 });
    expect(object.animation.exit.type).toBe('fade');
    expect(object.animation.emphasis.type).toBe('pulse');
    valid(animated);
    expect(() => animateObject(doc, ids[0]!, { entrada: 'volar' })).toThrow(BridgeError);
    expect(() => animateObject(doc, ids[0]!, { inicio: 3, fin: 2 })).toThrow(BridgeError);
    expect('animation' in animateObject(animated, ids[0]!, null).pages[0]!.objects[0]!).toBe(false);

    const timed = setPageTiming(doc, 1, { duracion: 7.5, transicion: { tipo: 'fade', duracion: 0.4 } });
    expect(timed.pages[0]!.duration).toBe(7500);
    expect(timed.pages[0]!.transition).toEqual({ type: 'fade', duration: 400 });
    valid(timed);
    expect(() => setPageTiming(doc, 1, { duracion: 0.1 })).toThrow(BridgeError);
  });
});
