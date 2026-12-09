// Prueba de humo: cada ruta se pinta sin fallar, con datos y sin ellos.
// No sustituye a probar en un navegador: aquí no corren efectos ni estilos.
import { renderToString } from 'react-dom/server';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { useData } from '../state/data';
import { useAppMode } from '../state/mode';
import { createProject } from '../storage/projects';
import { makeAsset, makeDocument } from '../test/helpers';
import { routes } from './router';

const ROUTES = [
  ['/', '¿Qué vas a hacer hoy?'],
  ['/inicio', '¿Qué vas a crear hoy?'],
  ['/nuevo', 'Tamaño personalizado'],
  ['/proyectos', 'Proyectos'],
  ['/plantillas', 'Frase del día'],
  ['/biblioteca', 'Importar archivos'],
  ['/herramientas', 'Más formatos de imagen'],
  ['/papelera', 'Papelera'],
  ['/configuracion', 'Español de México'],
  ['/proyecto/no-existe', 'Abriendo proyecto'],
  ['/ruta-rara', 'Esta página no existe'],
] as const;

/** Al pintar en servidor Zustand lee el estado inicial, así que se siembran ambos. */
function seed(state: Partial<ReturnType<typeof useData.getState>>): void {
  useData.setState(state);
  Object.assign(useData.getInitialState(), state);
}

function render(path: string): string {
  return renderToString(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe('rutas', () => {
  beforeEach(() => {
    seed({ status: 'ready', error: null, projects: [], folders: [], assets: [], templates: [] });
    // Versión 1.2.3: las pantallas del marco piden un modo elegido.
    useAppMode.setState({ mode: 'venta' });
    Object.assign(useAppMode.getInitialState(), { mode: 'venta' });
  });

  it.each(ROUTES)('pinta %s vacía', (path, expected) => {
    expect(render(path)).toContain(expected);
  });

  it.each(ROUTES)('pinta %s con datos', async (path, expected) => {
    const meta = await createProject(makeDocument('Mi diseño'));
    seed({
      projects: [meta, { ...meta, id: 'papelera', trashedAt: Date.now() }],
      folders: [{ id: 'c1', name: 'Clientes', kind: 'projects', createdAt: 1 }],
      assets: [],
    });
    const html = render(path);
    expect(html).toContain(expected);
    if (path === '/proyectos') expect(html).toContain('Mi diseño');
  });

  it('el catálogo de herramientas no enlaza nada que aún no existe', () => {
    const html = render('/herramientas');
    // Pantallas propias: «Recortar, mejorar y ampliar» (Etapa 6; también para restaurar con IA),
    // el apartado de IA y sus dos pantallas (Etapa 7).
    const toolLinks = [...html.matchAll(/href="(\/herramientas\/[^"]*)"/g)].map((match) => match[1]);
    expect(new Set(toolLinks)).toEqual(new Set(['/herramientas/ampliar', '/herramientas/ia', '/herramientas/ia/quitar-fondo', '/herramientas/ia/expandir', '/herramientas/ampliar?metodo=ia&amp;factor=1']));
    // Etapas 1 a 6: 5 + 4 + 5 + 4 + 3 + 3 herramientas, más «Recortar libremente» (25), 4 de la
    // Etapa 7, las 5 de la Etapa 8 (páginas, fondos, presentación, plantillas propias y PDF) y
    // las 3 de la Etapa 9 (animaciones, línea de tiempo, audio y video) y 3 de la Etapa 10
    // (formatos de imagen, WebM y GIF sin fondo, PDF con calidad).
    expect(html.match(/Disponible/g)).toHaveLength(40);
    // Lo que aún no existe (2 de la Etapa 7 y el PDF con texto seleccionable) lo dice, sin enlace.
    expect(html.match(/Aún no disponible/g)).toHaveLength(3);
    // Todas las etapas están construidas: ya no queda ningún «Llega en la Etapa N».
    expect(html).not.toContain('Llega en la Etapa');
  });

  it('el apartado de IA lista las 12 herramientas con su estado real', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/herramientas/ia'] });
    await router.navigate('/herramientas/ia');
    const html = renderToString(<RouterProvider router={router} />);
    expect(html.match(/data-ai-tool="/g)).toHaveLength(12);
    expect(html.match(/data-ai-unavailable/g)).toHaveLength(5);
    expect(html).toContain('Quitar fondos');
    expect(html).toContain('Imágenes desde texto');
  });

  it('avisa si los recursos existen sin romper el inicio', () => {
    seed({ assets: [makeAsset({ name: 'logo' })] });
    expect(render('/inicio')).toContain('1 recurso');
  });
});
