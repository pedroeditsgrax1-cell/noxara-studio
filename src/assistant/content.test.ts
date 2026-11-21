// Mejora, bloque 8: la ayuda propia, los recorridos y las sugerencias están completos y enlazados,
// y cada botón que señala un recorrido existe en el código de la app.
import { describe, expect, it } from 'vitest';
import { buildIndex, searchHelp } from '../core/assistant/search';
import { splitTargets } from '../features/assistant/tour-place';
import { paths } from '../app/paths';
import { HELP_ARTICLES, HELP_SECTIONS } from './articles';
import { contextFor, TIPS, tipsFor } from './tips';
import { findTour, TOURS } from './tours';

const SOURCES = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const ALL = Object.entries(SOURCES)
  .filter(([file]) => !file.includes('/assistant/'))
  .map(([, source]) => source)
  .join('\n');
const IDS = new Set(HELP_ARTICLES.map((article) => article.id));

/** ¿Existe en el código lo que busca este selector? */
function selectorExists(selector: string): boolean {
  const id = /^#([\w-]+)$/.exec(selector);
  if (id) return ALL.includes(`id="${id[1]}"`);
  const href = /a\[href="([^"]+)"\]/.exec(selector);
  if (href) return Object.values(paths).includes(href[1] as never);
  const attr = /\[([\w-]+)(?:="([^"]*)")?\]/.exec(selector);
  if (!attr) return false;
  const [, name, value] = attr;
  if (value === undefined) return ALL.includes(name as string);
  // `data-guia="x"`, el atributo `guide="x"` de Menu/Tool o `data="x"` (barra de la línea de tiempo).
  if (name === 'data-guia') return ALL.includes(`data-guia="${value}"`) || ALL.includes(`guide="${value}"`);
  if (name === 'data-herramienta') return ALL.includes(`data="${value}"`);
  return ALL.includes(`${name}="${value}"`);
}

describe('artículos de la ayuda', () => {
  it('ids únicos, de una sección conocida, con resumen y palabras clave', () => {
    expect(IDS.size).toBe(HELP_ARTICLES.length);
    expect(HELP_ARTICLES.length).toBeGreaterThanOrEqual(40);
    const sections = new Set<string>(Object.values(HELP_SECTIONS));
    for (const article of HELP_ARTICLES) {
      expect(sections.has(article.section), article.id).toBe(true);
      expect(article.summary.length, article.id).toBeGreaterThan(30);
      expect(article.keywords.length, article.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('los relacionados y los recorridos existen', () => {
    for (const article of HELP_ARTICLES) {
      for (const id of article.related ?? []) expect(IDS.has(id), `${article.id} → ${id}`).toBe(true);
      if (article.tour) expect(findTour(article.tour), `${article.id} → ${article.tour}`).toBeDefined();
    }
  });

  it('cubre las funciones principales, también el video del bloque 7 y la app instalable del bloque 6', () => {
    const required = [
      'crear-diseno', 'plantillas', 'texto', 'capas', 'menu-contextual', 'kit-marca', 'paginas-presentar', 'animar',
      'editar-foto', 'borrador', 'eliminar-objetos', 'quitar-fondo', 'ampliar', 'modelos-ia',
      'linea-tiempo', 'clips-velocidad', 'transiciones', 'efectos-video', 'musica', 'ritmo', 'ducking', 'subtitulos', 'subtitulos-automaticos', 'momentos', 'modo-video',
      'exportar', 'exportar-video', 'noxara', 'guardado', 'proyectos', 'almacenamiento',
      'instalar', 'app-windows', 'temas', 'accesibilidad', 'atajos', 'asistente', 'buzon',
    ];
    expect(required.filter((id) => !IDS.has(id))).toEqual([]);
  });

  it('cada artículo aparece entre los tres primeros buscando su título', () => {
    const index = buildIndex(HELP_ARTICLES);
    const lost = HELP_ARTICLES.filter((article) => !searchHelp(index, article.title).slice(0, 3).some((hit) => hit.article.id === article.id)).map((article) => article.id);
    expect(lost).toEqual([]);
  });

  it('textos propios: sin nombres de otras apps', () => {
    const text = JSON.stringify([HELP_ARTICLES, TOURS, TIPS]).toLowerCase();
    // Los nombres se arman por partes para que tampoco aparezcan escritos en el código.
    const names = [['ca', 'nva'], ['cap', 'cut']].map((parts) => parts.join(''));
    for (const name of names) expect(new RegExp(`\\b${name}\\b`).test(text), name).toBe(false);
  });
});

describe('recorridos guiados', () => {
  it('los pedidos existen: primer diseño, video, exportar e instalar (y más)', () => {
    const ids = TOURS.map((tour) => tour.id);
    for (const id of ['primer-diseno', 'video', 'exportar', 'instalar', 'publicacion', 'foto', 'quitar-fondo']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('el de video pasa por la línea de tiempo, la música, los subtítulos y los momentos', () => {
    const targets = (findTour('video')?.steps ?? []).map((step) => step.target ?? '').join(' ');
    for (const mark of ['linea-tiempo', 'musica', 'subtitulos', 'momentos']) expect(targets).toContain(mark);
  });

  it('cada botón señalado existe en el código de la app', () => {
    const missing: string[] = [];
    for (const tour of TOURS)
      for (const step of tour.steps) for (const selector of splitTargets(step.target ?? '')) if (!selectorExists(selector)) missing.push(`${tour.id}: ${selector}`);
    expect(missing).toEqual([]);
  });

  it('los pasos que dependen de la pantalla tienen a dónde ir (explicación o espera en el editor)', () => {
    for (const tour of TOURS) {
      for (const step of tour.steps) {
        expect(step.title.length, `${tour.id}`).toBeGreaterThan(2);
        expect(step.text.length, `${tour.id}`).toBeGreaterThan(20);
        if (step.where === 'shell') expect(step.fallback, `${tour.id}: ${step.title}`).toBeTruthy();
      }
    }
  });
});

describe('sugerencias según la pantalla', () => {
  it('cada pantalla tiene su contexto', () => {
    expect(contextFor('/', { video: false })).toBe('home');
    expect(contextFor('/proyectos', { video: false })).toBe('projects');
    expect(contextFor('/papelera', { video: false })).toBe('projects');
    expect(contextFor('/plantillas', { video: false })).toBe('templates');
    expect(contextFor('/biblioteca', { video: false })).toBe('library');
    expect(contextFor('/herramientas/ia', { video: false })).toBe('tools');
    expect(contextFor('/configuracion', { video: false })).toBe('settings');
    expect(contextFor('/proyecto/abc', { video: false })).toBe('editor');
    expect(contextFor('/proyecto/abc', { video: true })).toBe('video');
    expect(contextFor('/otra', { video: false })).toBe('other');
  });

  it('enlazan a artículos y recorridos que existen; ids únicos', () => {
    expect(new Set(TIPS.map((tip) => tip.id)).size).toBe(TIPS.length);
    for (const tip of TIPS) {
      expect(tip.article || tip.tour, tip.id).toBeTruthy();
      if (tip.article) expect(IDS.has(tip.article), tip.id).toBe(true);
      if (tip.tour) expect(findTour(tip.tour), tip.id).toBeDefined();
    }
  });

  it('se filtran por pantalla, sin las cerradas, y nada si están apagadas', () => {
    const video = tipsFor('video', { enabled: true, dismissed: [] });
    expect(video.length).toBeGreaterThanOrEqual(2);
    expect(video.every((tip) => tip.context === 'video')).toBe(true);
    const first = video[0]!.id;
    expect(tipsFor('video', { enabled: true, dismissed: [first] }).map((tip) => tip.id)).not.toContain(first);
    expect(tipsFor('video', { enabled: false, dismissed: [] })).toEqual([]);
    for (const context of ['home', 'projects', 'templates', 'library', 'tools', 'settings', 'editor', 'video'] as const) {
      expect(tipsFor(context, { enabled: true, dismissed: [] }).length, context).toBeGreaterThan(0);
    }
  });
});
