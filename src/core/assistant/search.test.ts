// Mejora, bloque 8: buscador de la ayuda (faltas, acentos, plurales, sinónimos y «no lo sé»).
import { describe, expect, it } from 'vitest';
import { HELP_ARTICLES } from '../../assistant/articles';
import { buildIndex, confident, editDistance, normalize, searchHelp, similarity, stem, tokenize } from './search';

const INDEX = buildIndex(HELP_ARTICLES);
const top = (query: string) => searchHelp(INDEX, query)[0]?.article.id;
const topThree = (query: string) => searchHelp(INDEX, query).slice(0, 3).map((hit) => hit.article.id);

describe('texto', () => {
  it('sin acentos, sin mayúsculas y sin signos', () => {
    expect(normalize('¿Cómo QUITO el Fondo? Año, Ñandú')).toBe('como quito el fondo ano nandu');
  });

  it('plurales sencillos y palabras vacías fuera', () => {
    expect(stem('videos')).toBe(stem('video'));
    expect(stem('imagenes')).toBe(stem('imagen'));
    expect(stem('transiciones')).toBe(stem('transicion'));
    expect(stem('quito')).toBe(stem('quitar'));
    expect(stem('subtitulos')).toBe(stem('subtitulo'));
    expect(tokenize('¿Cómo puedo exportar mis videos?')).toEqual([stem('exportar'), stem('video')]);
  });

  it('distancia de edición con transposición y corte', () => {
    expect(editDistance('fondo', 'fondo')).toBe(0);
    expect(editDistance('fnodo', 'fondo')).toBe(1);
    expect(editDistance('subtitlo', 'subtitulo')).toBe(1);
    expect(editDistance('abcdefgh', 'zzzzzzzz', 2)).toBe(3);
    expect(similarity('exporatr', 'exportar')).toBeGreaterThan(0.5);
    expect(similarity('sol', 'sal')).toBe(0);
  });
});

describe('buscar en la ayuda', () => {
  it('encuentra cada función principal con preguntas normales', () => {
    const cases: [string, string][] = [
      ['cómo quito el fondo de una foto', 'quitar-fondo'],
      ['subtítulos automáticos', 'subtitulos-automaticos'],
      ['transcribir lo que se dice en mi video', 'subtitulos-automaticos'],
      ['momentos recomendados', 'momentos'],
      ['las mejores partes de mi video para un reel corto', 'momentos'],
      ['poner música de fondo', 'musica'],
      ['línea de tiempo', 'linea-tiempo'],
      ['cortar un clip', 'linea-tiempo'],
      ['exportar en mp4', 'exportar-video'],
      ['descargar mi diseño en pdf', 'exportar'],
      ['instalar la app sin internet', 'instalar'],
      ['quitar una marca de agua', 'eliminar-objetos'],
      ['cambiar velocidad camara lenta', 'clips-velocidad'],
      ['transiciones entre clips', 'transiciones'],
      ['enviar una queja', 'buzon'],
      ['kit de marca con mi logo', 'kit-marca'],
      ['zonas seguras', 'zonas-seguras'],
      ['recuperar un proyecto borrado papelera', 'proyectos'],
      ['programa para windows', 'app-windows'],
      ['ampliar una foto pixelada', 'ampliar'],
      ['tema oscuro', 'temas'],
      ['bajar la música cuando hablo', 'ducking'],
    ];
    const wrong = cases.filter(([query, id]) => top(query) !== id).map(([query, id]) => `${query} → ${top(query)} (esperado ${id})`);
    expect(wrong).toEqual([]);
  });

  it('tolera faltas de ortografía y da igual con o sin acentos', () => {
    expect(top('como kito el fondo')).toBe('quitar-fondo');
    expect(top('subtitlos automaticos')).toBe('subtitulos-automaticos');
    expect(top('exporatr video mp4')).toBe('exportar-video');
    expect(top('instlar app')).toBe('instalar');
    expect(top('musica')).toBe(top('música'));
    expect(topThree('línea de tiémpo')).toContain('linea-tiempo');
  });

  it('palabras a medio escribir', () => {
    expect(topThree('subti')).toContain('subtitulos');
    expect(topThree('momen')).toContain('momentos');
  });

  it('sinónimos: «borrar» encuentra «eliminar», «canción» encuentra la música', () => {
    expect(topThree('borrar una persona de la foto')).toContain('eliminar-objetos');
    expect(topThree('agregar una canción')).toContain('musica');
  });

  it('sin relación: no inventa nada', () => {
    expect(searchHelp(INDEX, 'xyzzy plorf qwerty')).toEqual([]);
    expect(searchHelp(INDEX, '')).toEqual([]);
    expect(searchHelp(INDEX, '¿qué?')).toEqual([]);
    expect(confident(searchHelp(INDEX, 'receta de tacos al pastor'), 'receta de tacos al pastor')).toBe(false);
  });

  it('una respuesta clara cuenta como segura', () => {
    const query = 'quitar el fondo de una foto';
    expect(confident(searchHelp(INDEX, query), query)).toBe(true);
  });

  it('va rápido con toda la ayuda: menos de 15 ms por pregunta nueva y casi nada al repetir palabras', () => {
    const queries = ['como kito el fondo', 'subtitulos automaticos en español', 'exportar video', 'instalar sin conexion', 'momentos recomendados de mi video'];
    const fresh = buildIndex(HELP_ARTICLES);
    let start = performance.now();
    for (const query of queries) searchHelp(fresh, query);
    expect((performance.now() - start) / queries.length).toBeLessThan(15);
    start = performance.now();
    for (const query of queries) searchHelp(fresh, query);
    expect((performance.now() - start) / queries.length).toBeLessThan(3);
});
});
