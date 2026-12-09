// Crear en lote (versión 1.2.2): leer la lista pegada y armar una página por renglón.
import { describe, expect, it } from 'vitest';
import { addObjects } from '../../bridge/doc-ops';
import { makeDocument } from '../../test/helpers';
import { parseDocument } from '../document/validate';
import type { ImageObject, TextObject } from '../document/model';
import { imageIndex, mergeRows, missingFields, pageFields, parseTable } from './merge';

function template() {
  const doc = makeDocument();
  const library = new Set(['foto-base', 'gato-id']);
  const { doc: next } = addObjects(
    doc,
    1,
    [
      { type: 'text', text: '{{Nombre}} — {{ tipo }}', x: 0, y: 0, width: 400, height: 60 },
      { type: 'text', text: 'Precio: ${{precio}}', x: 0, y: 80, width: 400, height: 60 },
      { type: 'image', name: '{{Imagen}}', src: 'foto-base', x: 0, y: 200, width: 300, height: 300 },
    ],
    library,
  );
  return next;
}

describe('crear en lote', () => {
  it('lee tablas pegadas de Excel (tabuladores) o CSV con comillas', () => {
    expect(parseTable('Nombre\tTipo\nDragón\tFuego\n\nRayo\tEléctrico\n')).toEqual({
      headers: ['Nombre', 'Tipo'],
      rows: [
        ['Dragón', 'Fuego'],
        ['Rayo', 'Eléctrico'],
      ],
    });
    const csv = parseTable('nombre,frase\r\n"Luna","Hola, ""amigo""\notra línea"\r\nSol\r\n');
    expect(csv.rows).toEqual([
      ['Luna', 'Hola, "amigo"\notra línea'],
      ['Sol', ''],
    ]);
    expect(parseTable('a;b\n1;2').rows).toEqual([['1', '2']]);
  });

  it('encuentra los campos de la plantilla, sin importar mayúsculas ni acentos', () => {
    const page = template().pages[0]!;
    expect(pageFields(page)).toEqual(['Nombre', 'tipo', 'precio', 'Imagen']);
    expect(missingFields(page, parseTable('nombre\tTIPO\timagen\nA\tB\tC'))).toEqual(['precio']);
  });

  it('arma una página por renglón con textos e imágenes', () => {
    const doc = template();
    const page = doc.pages[0]!;
    const table = parseTable('Nombre\tTipo\tPrecio\tImagen\nDragón\tFuego\t25\tGato.png\nRayo\tEléctrico\t30\tperro');
    const images = imageIndex([{ id: 'gato-id', name: 'gato.PNG' }]);
    const result = mergeRows(page, table, images, 'Nombre');
    expect(result.pages.map((item) => item.name)).toEqual(['Dragón', 'Rayo']);
    const first = result.pages[0]!.objects;
    expect((first[0] as TextObject).text).toBe('Dragón — Fuego');
    expect((first[1] as TextObject).text).toBe('Precio: $25');
    expect((first[2] as ImageObject).src).toBe('asset:gato-id');
    // «perro» no está en la Biblioteca: se queda la foto de la plantilla y se avisa.
    expect((result.pages[1]!.objects[2] as ImageObject).src).toBe('asset:foto-base');
    expect(result.missingImages).toEqual(['perro']);
    // Ids nuevos y documento válido.
    expect(result.pages[0]!.id).not.toBe(page.id);
    expect(() => parseDocument(JSON.parse(JSON.stringify({ ...doc, pages: [...doc.pages, ...result.pages] })))).not.toThrow();
  });
});
