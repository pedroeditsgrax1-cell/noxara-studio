// Mejora, bloque 5: lógica pura de las herramientas para redes.
import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../features/templates/catalog';
import { handleRect, overlaps, placeBar } from '../features/editor/floating-place';
import { TEMPLATE_CATEGORIES } from '../i18n/redes.es-MX';
import { addBrandColor, applyBrandToPage, contrastRatio, DEFAULT_BRAND_KIT, documentColors, fontRoleOf, normalizeColor, parseBrandKit, removeBrandColor, type BrandKit } from './brand/kit';
import { adaptDocument, adaptPage } from './document/adapt';
import { objectBounds } from './document/bounds';
import { DOCUMENT_SCHEMA_VERSION, walkObjects, type DocumentObject, type NoxaraDocument, type Page, type RectObject, type TextObject, type VideoObject } from './document/model';
import { boxMetrics, highlightRanges, longestWordIndex, toggleHighlightWord, wordSpans } from './document/text-style';
import { parseDocument, upgradeStoredDocument } from './document/validate';
import { editForReplacement } from './photo/replace';
import { neutralEdit } from './photo/types';
import { renderThumbnail } from './preview/svg';
import { peaksFromSamples, peaksWindow } from './video/peaks';
import { insideSafeZone, safeZone } from './video/safe-zone';
import { ANIMATED_TITLE_IDS, SUBTITLE_STYLE_IDS, animatedTitle, subtitleStylePatch } from './video/text-presets';

const BASE = { rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

function rect(id: string, patch: Partial<RectObject> = {}): RectObject {
  return { ...BASE, id, name: id, type: 'rect', x: 0, y: 0, width: 100, height: 100, fill: '#FF0000', stroke: null, strokeWidth: 0, gradient: null, cornerRadius: 0, ...patch };
}

function text(id: string, value: string, patch: Partial<TextObject> = {}): TextObject {
  return {
    ...BASE,
    id,
    name: id,
    type: 'text',
    x: 100,
    y: 100,
    width: 600,
    height: 60,
    text: value,
    fontFamily: 'Inter Variable',
    fontSize: 48,
    fontWeight: 400,
    italic: false,
    underline: false,
    color: '#111111',
    align: 'left',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
    ...patch,
  };
}

function page(objects: DocumentObject[], patch: Partial<Page> = {}): Page {
  return { id: 'p', name: 'p', background: { type: 'solid', color: '#FFFFFF' }, objects, guides: [], transition: { type: 'none', duration: 600 }, notes: '', ...patch };
}

function doc(pages: Page[], patch: Partial<NoxaraDocument> = {}): NoxaraDocument {
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, id: 'd', name: 'd', kind: 'square', width: 1080, height: 1080, unit: 'px', dpi: 72, pages, createdAt: 1, updatedAt: 1, ...patch };
}

const round = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;

describe('esquema 12: caja de fondo y palabras resaltadas', () => {
  const styled = text('t', 'Hola mundo bonito', { box: { color: '#000000B3', padding: 0.35, radius: 0.25 }, highlight: { color: '#FACC15', words: [2, 0] } });

  it('ida y vuelta por el validador (las palabras quedan en orden y sin repetir)', () => {
    expect(DOCUMENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(12);
    const parsed = parseDocument(round(doc([page([styled])])));
    const parsedText = parsed.pages[0]?.objects[0] as TextObject;
    expect(parsedText.box).toEqual({ color: '#000000B3', padding: 0.35, radius: 0.25 });
    expect(parsedText.highlight).toEqual({ color: '#FACC15', words: [0, 2] });
    expect(parseDocument(round(parsed))).toEqual(parsed);
  });

  it('un texto sin caja ni resaltado vuelve igual (los campos son opcionales)', () => {
    const plain = text('t', 'Hola');
    expect(parseDocument(round(doc([page([plain])]))).pages[0]?.objects[0]).toEqual(plain);
  });

  it('rechaza valores fuera de rango y cajas en archivos de antes del esquema 12', () => {
    expect(() => parseDocument(round(doc([page([text('t', 'a', { box: { color: '#000000', padding: 3, radius: 0 } })])])))).toThrow();
    expect(() => parseDocument(round(doc([page([text('t', 'a', { highlight: { color: '#FFFFFF', words: [1.5] } })])])))).toThrow();
    expect(() => parseDocument(round(doc([page([text('t', 'a', { highlight: { color: 'rojo', words: [0] } })])])))).toThrow();
    expect(() => parseDocument({ ...(round(doc([page([styled])])) as object), schemaVersion: 11 })).toThrow();
  });

  it('11 → 12: se ve igual y sube de versión', () => {
    const old = { ...(round(doc([page([text('t', 'Hola')])])) as object), schemaVersion: 11 };
    const parsed = parseDocument(old);
    expect(parsed.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
    expect(parsed.pages[0]?.objects[0]).toEqual(text('t', 'Hola'));
    expect(upgradeStoredDocument(old as NoxaraDocument).schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);
  });

  it('la miniatura dibuja la caja y la palabra resaltada', () => {
    const svg = renderThumbnail(doc([page([styled])]));
    expect(svg).toContain('fill="#000000B3"');
    expect(svg).toContain('<tspan fill="#FACC15">Hola</tspan>');
    expect(svg).toContain('<tspan fill="#FACC15">bonito</tspan>');
  });
});

describe('palabras del texto', () => {
  it('separa por espacios y saltos de línea, con su posición en la línea', () => {
    const spans = wordSpans('Hola  mundo\nqué tal');
    expect(spans.map((span) => [span.index, span.line, span.start, span.end, span.text])).toEqual([
      [0, 0, 0, 4, 'Hola'],
      [1, 0, 6, 11, 'mundo'],
      [2, 1, 0, 3, 'qué'],
      [3, 1, 4, 7, 'tal'],
    ]);
  });

  it('tramos resaltados, palabra más larga y alternar', () => {
    expect(highlightRanges('uno dos tres', { color: '#FFFFFF', words: [1] }).map((span) => span.text)).toEqual(['dos']);
    expect(longestWordIndex('Así se verá, ¡increíble!')).toBe(3);
    expect(longestWordIndex('   ')).toBeNull();
    const on = toggleHighlightWord(null, 2, '#FACC15');
    expect(on).toEqual({ color: '#FACC15', words: [2] });
    expect(toggleHighlightWord(on, 2, '#FACC15')).toBeNull();
    expect(boxMetrics({ fontSize: 100, box: { color: '#000000', padding: 0.3, radius: 0.2 } })).toEqual({ padX: 30, padY: 15, radius: 20 });
  });
});

describe('estilos de subtítulo y títulos animados', () => {
  it('cada estilo da un texto válido; la caja y la palabra resaltada donde tocan', () => {
    for (const id of SUBTITLE_STYLE_IDS) {
      const patch = subtitleStylePatch(id, { text: 'Tu frase favorita aquí' }, { width: 1080, height: 1920 });
      const object = { ...text('s', 'Tu frase favorita aquí'), ...patch } as TextObject;
      expect(() => parseDocument(round(doc([page([object])], { width: 1080, height: 1920, kind: 'video' })))).not.toThrow();
    }
    expect(subtitleStylePatch('caja', { text: 'a' }, { width: 1080, height: 1920 }).box?.padding).toBeGreaterThan(0);
    expect(subtitleStylePatch('resaltada', { text: 'Tu frase favorita aquí' }, { width: 1080, height: 1920 }).highlight?.words).toEqual([2]);
    expect(subtitleStylePatch('grande', { text: 'a' }, { width: 1080, height: 1920 }).strokeWidth).toBeGreaterThan(0);
  });

  it('los títulos animados quedan dentro de la zona segura en vertical y dentro de la página en horizontal, con animación válida', () => {
    let n = 0;
    const bases = (count: number) => Array.from({ length: count }, () => ({ ...BASE, id: `o${(n += 1)}`, name: 'o' }));
    for (const id of ANIMATED_TITLE_IDS) {
      for (const size of [{ width: 1080, height: 1920 }, { width: 1920, height: 1080 }, { width: 1080, height: 1080 }]) {
        const objects = animatedTitle(id, size, true, 0, { main: 'Título de prueba', second: 'Segunda línea' }, bases);
        expect(objects.length).toBeGreaterThan(0);
        for (const object of objects) {
          expect(object.animation?.enter).not.toBeNull();
          if (object.type === 'text') expect(insideSafeZone(object, size)).toBe(true);
          const bounds = objectBounds(object);
          expect(bounds.left).toBeGreaterThanOrEqual(0);
          expect(bounds.right).toBeLessThanOrEqual(size.width);
        }
        expect(() => parseDocument(round(doc([page(objects, { duration: 5000 })], { ...size, kind: 'custom' })))).not.toThrow();
      }
    }
  });
});

describe('plantillas para redes', () => {
  const SOCIAL = TEMPLATE_CATEGORIES.slice(0, 8);
  const OLD = new Set(['lanzamiento', 'frase', 'oferta', 'pregunta', 'tutorial', 'canal', 'propuesta', 'festival', 'cotizacion', 'curriculum']);
  const fresh = TEMPLATES.filter((template) => !OLD.has(template.id));

  it('al menos 30 nuevas, todas las categorías de redes con 3 o más', () => {
    expect(fresh.length).toBeGreaterThanOrEqual(30);
    for (const category of SOCIAL) expect(fresh.filter((template) => template.category === category).length, category).toBeGreaterThanOrEqual(3);
  });

  it('variadas: muchas tipografías, fondos distintos y composiciones con distinto número de piezas', () => {
    const fonts = new Set<string>();
    const backgrounds = new Set<string>();
    const shapes = new Set<string>();
    for (const template of fresh) {
      const built = template.build();
      backgrounds.add(JSON.stringify(built.pages[0]?.background));
      shapes.add(String(built.pages[0]?.objects.length));
      for (const entry of built.pages) walkObjects(entry.objects, (object) => {
        if (object.type === 'text') fonts.add(object.fontFamily);
      });
    }
    expect(fonts.size).toBeGreaterThanOrEqual(12);
    expect(backgrounds.size).toBeGreaterThanOrEqual(28);
    expect(shapes.size).toBeGreaterThanOrEqual(6);
  });

  it('en historias y videos verticales los textos van dentro de la zona segura', () => {
    for (const template of fresh) {
      const built = template.build();
      if (!safeZone(built)) continue;
      for (const entry of built.pages) {
        for (const object of entry.objects) if (object.type === 'text') expect(insideSafeZone(object, built), `${template.id}: ${object.name}`).toBe(true);
      }
    }
  });

  it('carruseles de varias páginas, videos con texto animado y sin fotos de terceros', () => {
    for (const template of fresh.filter((entry) => entry.category === 'carrusel')) expect(template.pages).toBeGreaterThanOrEqual(4);
    for (const template of fresh.filter((entry) => entry.category === 'video-texto')) {
      expect(template.animated).toBe(true);
      expect(template.kind).toBe('video');
    }
    for (const template of fresh) {
      for (const entry of template.build().pages) {
        expect(entry.background.type).not.toBe('image');
        walkObjects(entry.objects, (object) => {
          expect(['image', 'video']).not.toContain(object.type);
          if (object.type === 'frame') expect(object.src).toBeNull();
        });
      }
    }
  });
});

describe('kit de marca', () => {
  it('lee lo guardado con seguridad', () => {
    expect(parseBrandKit(null)).toEqual(DEFAULT_BRAND_KIT);
    const kit = parseBrandKit({ colors: ['#abc', '#7c3aed', '#7C3AED', 'rojo', 5], fonts: { title: 'Anton', subtitle: '<script>', body: 3 }, logos: ['a1', '../x', 'a1'] });
    expect(kit.colors).toEqual(['#AABBCC', '#7C3AED']);
    expect(kit.fonts).toEqual({ title: 'Anton', subtitle: DEFAULT_BRAND_KIT.fonts.subtitle, body: DEFAULT_BRAND_KIT.fonts.body });
    expect(kit.logos).toEqual(['a1']);
    expect(normalizeColor('#7c3aed80')).toBe('#7C3AED80');
  });

  it('añadir y quitar colores sin repetir', () => {
    let kit: BrandKit = DEFAULT_BRAND_KIT;
    kit = addBrandColor(kit, '#ff0000');
    kit = addBrandColor(kit, '#FF0000');
    expect(kit.colors).toEqual(['#FF0000']);
    expect(removeBrandColor(kit, '#FF0000').colors).toEqual([]);
  });

  it('colores del documento, del más presente al menos', () => {
    const colors = documentColors(doc([page([rect('a', { fill: '#00FF00', width: 500, height: 500 }), rect('b', { fill: '#0000FF' })], { background: { type: 'solid', color: '#F0F0F0' } })]));
    expect(colors).toEqual(['#F0F0F0', '#00FF00', '#0000FF']);
  });

  it('aplicar el kit: tipografías por papel, colores de la marca y textos legibles', () => {
    const kit: BrandKit = { colors: ['#1D3557', '#E63946'], fonts: { title: 'Anton', subtitle: 'Lora Variable', body: 'Nunito Variable' }, logos: [] };
    const original = page(
      [
        rect('fondo', { fill: '#22AA55', width: 1080, height: 1080 }),
        rect('detalle', { fill: '#AA22CC' }),
        text('titulo', 'Grande', { fontSize: 100, color: '#22AA55' }),
        text('sub', 'Mediano', { fontSize: 50 }),
        text('cuerpo', 'Chico', { fontSize: 20, color: '#FFFFFF' }),
      ],
      { background: { type: 'solid', color: '#FFFFFF' } },
    );
    const next = applyBrandToPage(original, kit, { width: 1080, height: 1080 });
    const byId = new Map(next.objects.map((object) => [object.id, object]));
    expect((byId.get('fondo') as RectObject).fill).toBe('#1D3557');
    expect((byId.get('detalle') as RectObject).fill).toBe('#E63946');
    expect((byId.get('titulo') as TextObject).fontFamily).toBe('Anton');
    expect((byId.get('sub') as TextObject).fontFamily).toBe('Lora Variable');
    expect((byId.get('cuerpo') as TextObject).fontFamily).toBe('Nunito Variable');
    // El blanco sobre el fondo blanco de la página no se leía: pasa a un color legible del kit.
    expect(contrastRatio((byId.get('cuerpo') as TextObject).color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(next.background).toEqual({ type: 'solid', color: '#FFFFFF' });
    expect(fontRoleOf(70, 100)).toBe('title');
    expect(fontRoleOf(45, 100)).toBe('subtitle');
    expect(fontRoleOf(20, 100)).toBe('body');
  });
});

describe('cambiar de formato', () => {
  it('de cuadrado a historia: el fondo vuelve a cubrir, nada se sale y los textos entran en la zona segura', () => {
    const square = doc([
      page([
        rect('fondo', { width: 1080, height: 1080 }),
        rect('esquina', { x: 40, y: 40, width: 200, height: 200 }),
        text('titulo', 'Titular de prueba', { x: 0, y: 900, width: 1080, height: 120, fontSize: 96 }),
      ]),
    ]);
    const story = adaptDocument(square, { kind: 'story', width: 1080, height: 1920, unit: 'px', dpi: 72, name: 'copia' });
    expect([story.width, story.height, story.kind, story.name]).toEqual([1080, 1920, 'story', 'copia']);
    const [fondo, esquina, titulo] = story.pages[0]?.objects ?? [];
    const cover = objectBounds(fondo as DocumentObject);
    expect(cover.left).toBeLessThanOrEqual(0);
    expect(cover.top).toBeLessThanOrEqual(0);
    expect(cover.right).toBeGreaterThanOrEqual(1080);
    expect(cover.bottom).toBeGreaterThanOrEqual(1920);
    // Arriba a la izquierda sigue arriba a la izquierda.
    expect((esquina as RectObject).x).toBeLessThan(300);
    expect((esquina as RectObject).y).toBeLessThan(300);
    expect(insideSafeZone(titulo as TextObject, story)).toBe(true);
    expect((titulo as TextObject).fontSize).toBeLessThanOrEqual(96);
    expect(() => parseDocument(round(story))).not.toThrow();
  });

  it('de historia a cuadrado: todo cabe sin deformarse y los clips con encuadre llenan la página', () => {
    const clip: VideoObject = { ...BASE, id: 'v', name: 'v', type: 'video', x: 0, y: 0, width: 1080, height: 1920, src: 'asset:v', fit: 'cover', trimStart: 0, trimEnd: 1000, sourceDuration: 1000, muted: false, volume: 1, loop: false, framing: { mode: 'fill', crop: { x: 0, y: 0, width: 1, height: 1 } } };
    const tall = page([clip, rect('caja', { x: 100, y: 1500, width: 880, height: 300 })]);
    const next = adaptPage(tall, { width: 1080, height: 1920 }, { width: 1080, height: 1080 });
    expect(next.objects[0]).toMatchObject({ x: 0, y: 0, width: 1080, height: 1080 });
    const box = objectBounds(next.objects[1] as DocumentObject);
    expect(box.bottom).toBeLessThanOrEqual(1080);
    expect(box.left).toBeGreaterThanOrEqual(0);
    const caja = next.objects[1] as RectObject;
    expect(caja.width / caja.height).toBeCloseTo(880 / 300, 3);
  });
});

describe('reemplazar imagen', () => {
  it('conserva luz, color, filtro, giros y volteos; quita lo que era de la foto anterior', () => {
    const edit = { ...neutralEdit(), crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, quarterTurns: 1, flipX: true, adjust: { ...neutralEdit().adjust, brightness: 20 }, filter: { id: 'alba', amount: 80 }, mask: { src: 'asset:m', invert: false } as never, erase: { src: 'asset:e' } };
    const kept = editForReplacement(edit);
    expect(kept?.crop).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(kept?.mask).toBeNull();
    expect(kept?.erase).toBeNull();
    expect(kept?.quarterTurns).toBe(1);
    expect(kept?.flipX).toBe(true);
    expect(kept?.adjust.brightness).toBe(20);
    expect(kept?.filter).toEqual({ id: 'alba', amount: 80 });
    expect(editForReplacement({ ...neutralEdit(), crop: { x: 0.2, y: 0, width: 0.5, height: 1 } })).toBeNull();
    expect(editForReplacement(null)).toBeNull();
  });
});

describe('barra flotante', () => {
  const stage = { width: 1000, height: 700 };
  const bar = { width: 300, height: 44 };
  it('encima si cabe, debajo si no, y nunca tapa el objeto cuando hay sitio', () => {
    const middle = { left: 400, top: 300, right: 600, bottom: 400 };
    const above = placeBar(middle, bar, stage);
    expect(above.side).toBe('above');
    expect(overlaps({ left: above.left, top: above.top, right: above.left + bar.width, bottom: above.top + bar.height }, middle)).toBe(false);
    const top = { left: 400, top: 20, right: 600, bottom: 200 };
    const below = placeBar(top, bar, stage);
    expect(below.side).toBe('below');
    expect(overlaps({ left: below.left, top: below.top, right: below.left + bar.width, bottom: below.top + bar.height }, top)).toBe(false);
    expect(placeBar({ left: 0, top: 0, right: 1000, bottom: 700 }, bar, stage).side).toBe('inside');
  });
  it('deja libre el asa de giro (arriba, girado, a 390 px y cuando no cabe fuera)', () => {
    const middle = { left: 400, top: 300, right: 600, bottom: 400 };
    const barRect = (p: { left: number; top: number }, b = bar) => ({ left: p.left, top: p.top, right: p.left + b.width, bottom: p.top + b.height });
    const up = { x: 500, y: 270 };
    const above = placeBar(middle, bar, stage, up);
    expect(above.side).toBe('above');
    expect(overlaps(barRect(above), handleRect(up))).toBe(false);
    expect(overlaps(barRect(above), middle)).toBe(false);
    // Girado 90°: el asa queda a la derecha; la barra tampoco la toca.
    const side = { x: 630, y: 350 };
    expect(overlaps(barRect(placeBar(middle, bar, stage, side)), handleRect(side))).toBe(false);
    // Celular: objeto cerca de arriba, sin sitio para barra y asa encima → debajo.
    const narrow = { width: 390, height: 600 };
    const small = { width: 360, height: 44 };
    const near = { left: 100, top: 70, right: 290, bottom: 200 };
    const knob = { x: 195, y: 40 };
    const place = placeBar(near, small, narrow, knob);
    expect(place.side).toBe('below');
    expect(overlaps(barRect(place, small), handleRect(knob))).toBe(false);
    // Objeto que llena el lienzo, asa dentro y arriba: la barra se va abajo.
    const full = { left: 0, top: 10, right: 1000, bottom: 700 };
    const inner = { x: 500, y: 30 };
    const inside = placeBar(full, bar, stage, inner);
    expect(inside.side).toBe('inside');
    expect(overlaps(barRect(inside), handleRect(inner))).toBe(false);
  });
  it('no se sale por los lados (390 px)', () => {
    const narrow = { width: 390, height: 500 };
    const place = placeBar({ left: -50, top: 200, right: 60, bottom: 300 }, { width: 360, height: 44 }, narrow);
    expect(place.left).toBeGreaterThanOrEqual(0);
    expect(place.left + 360).toBeLessThanOrEqual(390);
  });
});

describe('onda del audio', () => {
  it('picos por columna y el tramo de un clip (también al revés)', async () => {
    const samples = new Float32Array(1000);
    samples[10] = 0.5;
    samples[910] = -1;
    const peaks = await peaksFromSamples([samples], 1000, 10);
    expect(peaks.data.length).toBe(10);
    expect(peaks.data[0]).toBeCloseTo(0.5);
    expect(peaks.data[9]).toBe(1);
    expect(peaks.duration).toBe(1000);
    expect(peaksWindow(peaks, 0, 1000, 2)).toEqual([0.5, 1]);
    expect(peaksWindow(peaks, 0, 1000, 2, true)).toEqual([1, 0.5]);
    expect(peaksWindow(peaks, 900, 1000, 1)).toEqual([1]);
  });
});
