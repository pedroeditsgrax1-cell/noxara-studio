import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../features/templates/catalog';
import { makeDocument, makeImageDocument } from '../../test/helpers';
import type { TextObject } from '../document/model';
import { parseDocument } from '../document/validate';
import { renderPageSvg, renderThumbnail, wrapText } from './svg';

function textObject(text: string): TextObject {
  return {
    id: 't1',
    name: 'Texto',
    type: 'text',
    text,
    x: 10,
    y: 10,
    width: 500,
    height: 100,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fontFamily: 'Inter Variable',
    fontSize: 40,
    fontWeight: 400,
    italic: false,
    color: '#000000',
    align: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    underline: false,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
  };
}

describe('grupos en la vista previa', () => {
  const box = {
    id: 'hijo',
    type: 'rect' as const,
    name: 'Caja',
    x: 10,
    y: 20,
    width: 30,
    height: 40,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fill: '#FF0000',
    stroke: null,
    strokeWidth: 0,
    cornerRadius: 0,
    gradient: null,
  };
  const group = {
    id: 'grupo',
    type: 'group' as const,
    name: 'Grupo',
    x: 100,
    y: 200,
    width: 300,
    height: 100,
    rotation: 45,
    opacity: 0.5,
    locked: false,
    visible: true,
    shadow: null,
    children: [box, { ...box, id: 'oculto', fill: '#00FF00', visible: false }],
  };

  it('coloca a los hijos con la transformación del grupo', () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(group);
    const svg = renderThumbnail(doc);
    expect(svg).toContain('<g transform="translate(100 200) rotate(45 150 50)" opacity="0.5">');
    expect(svg).toContain('x="10" y="20"');
    expect(svg).toContain('#FF0000');
  });

  it('omite a los hijos ocultos y a los grupos ocultos', () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(group);
    expect(renderThumbnail(doc)).not.toContain('#00FF00');
    doc.pages[0]?.objects.splice(0, 1, { ...group, visible: false });
    expect(renderThumbnail(doc)).not.toContain('#FF0000');
  });

  it('las guías nunca aparecen en la miniatura', () => {
    const doc = makeDocument();
    const page = doc.pages[0];
    if (page) page.guides = [{ id: 'g', axis: 'x', position: 321 }];
    expect(renderThumbnail(doc)).not.toContain('321');
  });
});

describe('miniaturas SVG', () => {
  it('escapa el texto para que no se pueda inyectar nada', () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textObject('<script>alert("x")</script>'));
    const svg = renderThumbnail(doc);
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;script&gt;');
  });

  it('no dibuja lo oculto y aplica opacidad y rotación', () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push({ ...textObject('Oculto'), visible: false });
    doc.pages[0]?.objects.push({ ...textObject('Visible'), id: 't2', opacity: 0.5, rotation: 30 });
    const svg = renderThumbnail(doc);
    expect(svg).not.toContain('Oculto');
    expect(svg).toContain('opacity="0.5"');
    expect(svg).toContain('rotate(30');
  });

  it('sin el recurso dibuja un hueco y con él incrusta la imagen', () => {
    const doc = makeImageDocument('foto1');
    const page = doc.pages[0]!;
    expect(renderPageSvg(doc, page)).not.toContain('<image');
    const hrefs = new Map([['foto1', 'data:image/png;base64,AAAA']]);
    expect(renderPageSvg(doc, page, { assetHrefs: hrefs })).toContain('<image');
  });

  it('parte el texto respetando saltos de línea', () => {
    expect(wrapText(textObject('uno\ndos'))).toEqual(['uno', 'dos']);
    expect(wrapText(textObject('palabra '.repeat(20).trim())).length).toBeGreaterThan(1);
  });

  it('una miniatura es XML bien formado aunque el texto tenga caracteres raros', () => {
    const doc = makeDocument();
    doc.pages[0]?.objects.push(textObject('A & B \u0001 "c" \'d\''));
    const svg = renderThumbnail(doc);
    expect(svg).toContain('A &amp; B');
    expect(svg).not.toContain('\u0001');
  });
});

describe('plantillas', () => {
  it('hay al menos 8, en varios tamaños', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(8);
    const sizes = new Set(TEMPLATES.map((template) => {
      const doc = template.build();
      return `${doc.width}x${doc.height}`;
    }));
    expect(sizes.size).toBeGreaterThanOrEqual(5);
  });

  it('cada plantilla es un documento válido según el mismo validador de .noxara', () => {
    for (const template of TEMPLATES) {
      const doc = template.build();
      expect(parseDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
      expect(renderThumbnail(doc)).toContain('<svg');
    }
  });

  it('ids únicos y documentos independientes en cada uso', () => {
    expect(new Set(TEMPLATES.map((template) => template.id)).size).toBe(TEMPLATES.length);
    const template = TEMPLATES[0]!;
    expect(template.build().id).not.toBe(template.build().id);
  });
});

describe('objetos nuevos en la miniatura', () => {
  const base = { id: 'o1', name: 'o', x: 10, y: 20, width: 200, height: 100, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };
  const pageOf = (objects: unknown[], background: unknown = { type: 'solid', color: '#FFFFFF' }) =>
    ({ id: 'p', name: 'P', guides: [], background, objects }) as never;
  const doc = { width: 1000, height: 1000 } as never;
  const svg = (objects: unknown[], background?: unknown, options = {}) => renderPageSvg(doc, pageOf(objects, background), options);
  const style = { fill: '#112233', stroke: null, strokeWidth: 0, gradient: null };

  it('polígono, estrella y línea son trazados', () => {
    expect(svg([{ ...base, ...style, type: 'polygon', sides: 6 }])).toContain('<path d="M');
    expect(svg([{ ...base, ...style, type: 'star', points: 5, innerRatio: 0.5 }])).toContain('fill="#112233"');
    const line = svg([{ ...base, type: 'line', stroke: '#000000', strokeWidth: 4, dash: 'dashed', startCap: 'none', endCap: 'arrow' }]);
    expect(line).toContain('stroke-dasharray');
  });

  it('un degradado se define y se usa', () => {
    const out = svg([{ ...base, ...style, type: 'rect', cornerRadius: 0, gradient: { angle: 0, from: '#000000', to: '#FFFFFF' } }]);
    expect(out).toContain('<linearGradient id="go1"');
    expect(out).toContain('fill="url(#go1)"');
  });

  it('una sombra es un filtro con su color y su opacidad', () => {
    const out = svg([{ ...base, ...style, type: 'rect', cornerRadius: 0, shadow: { color: '#11223380', blur: 8, offsetX: 2, offsetY: 3 } }]);
    expect(out).toContain('feDropShadow');
    expect(out).toContain('flood-color="#112233"');
    expect(out).toContain('stdDeviation="4"');
    expect(out).toContain('filter="url(#so1)"');
  });

  it('un texto curvo sigue un arco', () => {
    const out = svg([{ ...textObject('Hola'), curve: 40 }]);
    expect(out).toContain('<textPath');
    expect(out).toContain('Hola');
  });

  it('un marco recorta su imagen', () => {
    const frame = { ...base, type: 'frame', shape: 'heart', src: 'asset:a', fit: 'cover', fill: '#EEEEEE', stroke: null, strokeWidth: 0 };
    const out = svg([frame], undefined, { assetHrefs: new Map([['a', 'data:image/png;base64,AAAA']]) });
    expect(out).toContain('clip-path="url(#co1)"');
    expect(out).toContain('<image');
  });

  it('un marco vacío se ve con su relleno', () => {
    const frame = { ...base, type: 'frame', shape: 'circle', src: null, fit: 'cover', fill: '#EEEEEE', stroke: null, strokeWidth: 0 };
    expect(svg([frame])).toContain('fill="#EEEEEE"');
  });

  it('patrón, textura y mosaico usan un <pattern>', () => {
    expect(svg([], { type: 'pattern', pattern: 'dots', color: '#000000', base: '#FFFFFF', scale: 2 })).toContain('<pattern id="bg"');
    expect(svg([], { type: 'texture', texture: 'paper', color: '#000000', base: '#FFFFFF', scale: 1 })).toContain('<pattern id="bg"');
    const tile = svg([], { type: 'image', src: 'asset:a', fit: 'tile', scale: 0.5 }, {
      assetHrefs: new Map([['a', 'data:image/png;base64,AAAA']]),
      assetRatios: new Map([['a', 2]]),
    });
    expect(tile).toContain('width="500" height="250"');
  });

  it('un fondo de foto sin imagen deja un hueco, no un error', () => {
    expect(svg([], { type: 'image', src: 'asset:a', fit: 'cover', scale: 1 })).toContain('<rect');
  });

  it('un SVG importado enorme no infla la miniatura', () => {
    const part = { d: `M0 0${'L1 1'.repeat(60000)}`, fill: '#000000', stroke: null, strokeWidth: 0, opacity: 1, linecap: 'butt', linejoin: 'miter', fillRule: 'nonzero', transform: null };
    const out = svg([{ ...base, type: 'vector', viewWidth: 10, viewHeight: 10, parts: [part] }]);
    expect(out.length).toBeLessThan(2000);
  });
});
