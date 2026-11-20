// Catálogo de elementos propios de la app. Este módulo es el pesado: se carga aparte, al
// abrir el panel de elementos, nunca al arrancar.
import { FRAME_SHAPES } from '../document/model';
import { ellipsePath, roundedRectPath } from '../document/vector';
import { elementText } from '../../i18n/elements.es-MX';
import type { ElementSeed } from './build';
import { ICONS } from './icons';
import { ILLUSTRATIONS, type Artwork } from './illustrations';
import { fill } from './parts';
import { DECORATIONS, STICKERS } from './stickers';

export const ELEMENT_KINDS = ['shapes', 'lines', 'icons', 'illustrations', 'stickers', 'frames', 'decorations'] as const;
export type ElementKind = (typeof ELEMENT_KINDS)[number];

export interface CatalogElement {
  id: string;
  kind: ElementKind;
  name: string;
  /** Texto en minúsculas y sin acentos con el que se busca. */
  search: string;
  seed: ElementSeed;
}

const VIOLET = '#7C3AED';

function artworkSeed(art: Artwork): ElementSeed {
  return { type: 'vector', viewWidth: art.width, viewHeight: art.height, parts: art.parts };
}

function simple(d: string, width = 100, height = 100): ElementSeed {
  return { type: 'vector', viewWidth: width, viewHeight: height, parts: [fill(d, VIOLET)] };
}

const SHAPES: readonly (readonly [string, ElementSeed])[] = [
  ['square', { type: 'rect', cornerRadius: 0 }],
  ['rounded', { type: 'rect', cornerRadius: 48 }],
  ['circle', { type: 'ellipse' }],
  ['triangle', { type: 'polygon', sides: 3 }],
  ['diamond', { type: 'polygon', sides: 4 }],
  ['pentagon', { type: 'polygon', sides: 5 }],
  ['hexagon', { type: 'polygon', sides: 6 }],
  ['octagon', { type: 'polygon', sides: 8 }],
  ['star', { type: 'star', points: 5, innerRatio: 0.5 }],
  ['star-four', { type: 'star', points: 4, innerRatio: 0.4 }],
  ['star-eight', { type: 'star', points: 8, innerRatio: 0.6 }],
  ['burst', { type: 'star', points: 14, innerRatio: 0.78 }],
  ['heart', simple('M50 92C22 70 4 54 4 32 4 14 18 6 30 6 40 6 46 12 50 20 54 12 60 6 70 6 82 6 96 14 96 32 96 54 78 70 50 92Z')],
  ['bubble', simple(`${roundedRectPath(4, 8, 92, 66, 14)}M30 70V94L54 72Z`)],
  ['arrow', simple('M0 34H60V8L100 50 60 92V66H0Z')],
  ['chevron', simple('M10 6H52L90 50 52 94H10L48 50Z')],
  ['cross', simple('M34 4H66V34H96V66H66V96H34V66H4V34H34Z')],
  ['moon', simple('M62 4A46 46 0 1 0 96 66 38 38 0 0 1 62 4Z')],
  ['drop', simple('M50 4C72 34 86 50 86 66A36 36 0 0 1 14 66C14 50 28 34 50 4Z')],
  ['ring', { type: 'vector', viewWidth: 100, viewHeight: 100, parts: [fill(`${ellipsePath(50, 50, 46, 46)}${ellipsePath(50, 50, 26, 26)}`, VIOLET, { fillRule: 'evenodd' })] }],
  ['parallelogram', simple('M26 14H100L74 86H0Z')],
  ['trapezoid', simple('M24 14H76L100 86H0Z')],
];

const LINES: readonly (readonly [string, ElementSeed])[] = [
  ['line', { type: 'line', dash: 'solid', startCap: 'none', endCap: 'none' }],
  ['line-dashed', { type: 'line', dash: 'dashed', startCap: 'none', endCap: 'none' }],
  ['line-dotted', { type: 'line', dash: 'dotted', startCap: 'none', endCap: 'none' }],
  ['arrow-open', { type: 'line', dash: 'solid', startCap: 'none', endCap: 'arrow' }],
  ['arrow-solid', { type: 'line', dash: 'solid', startCap: 'none', endCap: 'triangle' }],
  ['arrow-double', { type: 'line', dash: 'solid', startCap: 'arrow', endCap: 'arrow' }],
  ['arrow-dashed', { type: 'line', dash: 'dashed', startCap: 'none', endCap: 'arrow' }],
  ['line-dots', { type: 'line', dash: 'solid', startCap: 'circle', endCap: 'circle' }],
];

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function entry(kind: ElementKind, id: string, seed: ElementSeed): CatalogElement {
  const fullId = `${kind}:${id}`;
  const { name, keywords } = elementText(kind, id);
  return { id: fullId, kind, name, search: normalize(`${name} ${keywords}`), seed };
}

export const CATALOG: readonly CatalogElement[] = [
  ...SHAPES.map(([id, seed]) => entry('shapes', id, seed)),
  ...LINES.map(([id, seed]) => entry('lines', id, seed)),
  ...ICONS.map((icon) =>
    entry('icons', icon.id, { type: 'vector', viewWidth: 24, viewHeight: 24, parts: icon.parts }),
  ),
  ...ILLUSTRATIONS.map((art) => entry('illustrations', art.id, artworkSeed(art))),
  ...STICKERS.map((art) => entry('stickers', art.id, artworkSeed(art))),
  ...FRAME_SHAPES.map((shape) => entry('frames', shape, { type: 'frame', shape })),
  ...DECORATIONS.map((art) => entry('decorations', art.id, artworkSeed(art))),
];

/** Busca sin distinguir mayúsculas ni acentos; todas las palabras deben aparecer. */
export function searchCatalog(query: string, items: readonly CatalogElement[] = CATALOG): readonly CatalogElement[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return words.length === 0 ? items : items.filter((item) => words.every((word) => item.search.includes(word)));
}
