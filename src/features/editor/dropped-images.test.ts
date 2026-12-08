// Arrastrar imágenes desde otra página (versión 1.2.2): qué direcciones se aceptan y qué nombre recibe el archivo.
import { describe, expect, it } from 'vitest';
import { dragHasImage, fileNameForUrl, urlsFromUriList } from './dropped-images';

describe('imágenes arrastradas desde la web', () => {
  it('lee la lista de direcciones sin comentarios ni direcciones raras', () => {
    const list = '# comentario\r\nhttps://ejemplo.com/gato.jpg\njavascript:alert(1)\nfile:///C:/x.png\ndata:image/png;base64,AAAA\n';
    expect(urlsFromUriList(list)).toEqual(['https://ejemplo.com/gato.jpg', 'data:image/png;base64,AAAA']);
  });

  it('da un nombre de archivo legible', () => {
    expect(fileNameForUrl('https://ejemplo.com/fotos/Gato%20negro.jpeg?w=800', 'image/jpeg')).toBe('Gato negro.jpg');
    expect(fileNameForUrl('https://ejemplo.com/', 'image/webp')).toBe('imagen.webp');
    expect(fileNameForUrl('data:image/png;base64,AAAA', 'image/png')).toBe('imagen.png');
  });

  it('reconoce cuándo lo arrastrado puede ser una imagen', () => {
    expect(dragHasImage(['Files'])).toBe(true);
    expect(dragHasImage(['text/uri-list', 'text/html'])).toBe(true);
    expect(dragHasImage(['text/plain'])).toBe(false);
  });
});
