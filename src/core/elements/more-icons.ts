// «Más iconos» (versión 1.2.2): casi 2 000 iconos de Lucide (licencia ISC) además de la lista corta.
// Este módulo es grande: solo se descarga al buscar o abrir «Más iconos».
import type { VectorPart } from '../document/model';
import { ICON_STROKE, nodePath } from './icons';
import { MORE_ICON_NODES } from './icon-data-more';
import { ES_TO_EN } from './icon-words';

export interface MoreIcon {
  id: string;
  /** Nombre original en inglés, legible («alarm clock»). */
  name: string;
  search: string;
  viewWidth: 24;
  viewHeight: 24;
  parts: VectorPart[];
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function partsOf(nodes: [string, Record<string, string>][]): VectorPart[] {
  return nodes
    .map(([tag, attrs]) => nodePath(tag, attrs))
    .filter((d) => d !== '')
    .map((d) => ({ d, fill: null, stroke: ICON_STROKE, strokeWidth: 2, opacity: 1, linecap: 'round', linejoin: 'round', fillRule: 'nonzero', transform: null }));
}

export const MORE_ICONS: readonly MoreIcon[] = Object.entries(MORE_ICON_NODES).map(([id, [tags, nodes]]) => {
  const name = id.replace(/-/g, ' ');
  return { id, name, search: normalize(`${name} ${tags}`), viewWidth: 24, viewHeight: 24, parts: partsOf(nodes) };
});

/** Palabras que se buscan para una palabra escrita: ella misma y su traducción al inglés. */
export function searchWords(word: string): string[] {
  const clean = normalize(word);
  const singular = clean.length > 3 && clean.endsWith('s') ? clean.replace(/(es|s)$/, '') : clean;
  return [...new Set([clean, ...(ES_TO_EN[clean] ?? []), ...(ES_TO_EN[singular] ?? [])])];
}

/** Busca en español o en inglés; todas las palabras deben aparecer (o su traducción). */
export function searchMoreIcons(query: string, icons: readonly MoreIcon[] = MORE_ICONS, limit = 300): MoreIcon[] {
  const words = normalize(query).split(/\s+/).filter(Boolean).map(searchWords);
  if (words.length === 0) return icons.slice(0, limit);
  const found: MoreIcon[] = [];
  for (const icon of icons) {
    if (words.every((options) => options.some((option) => icon.search.includes(option)))) found.push(icon);
    if (found.length >= limit) break;
  }
  return found;
}
