import { describe, expect, it } from 'vitest';
import { makeFont, makeWoffHeader } from '../../test/fonts';
import { MAX_FONT_BYTES } from '../assets/types';
import { fontHash, inspectFont } from './inspect';

const code = (run: () => unknown) => {
  try {
    run();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'otro';
  }
};

describe('validación de fuentes', () => {
  it('acepta una TrueType y lee su nombre', () => {
    expect(inspectFont(makeFont({ name: 'Mi Fuente' }))).toEqual({ mime: 'font/ttf', name: 'Mi Fuente', embeddable: true });
  });

  it('acepta una OpenType con CFF', () => {
    expect(inspectFont(makeFont({ otf: true })).mime).toBe('font/otf');
  });

  it('detecta una fuente que prohíbe incrustarse', () => {
    expect(inspectFont(makeFont({ fsType: 2 })).embeddable).toBe(false);
    expect(inspectFont(makeFont({ fsType: 8 })).embeddable).toBe(true);
  });

  it('rechaza lo que no es una fuente con un motivo propio', () => {
    expect(code(() => inspectFont(new TextEncoder().encode('esto es texto, no una fuente')))).toBe('font-unsupported');
  });

  it('rechaza una fuente cortada', () => {
    const font = makeFont();
    expect(code(() => inspectFont(font.subarray(0, 40)))).toBe('font-damaged');
    expect(code(() => inspectFont(font.subarray(0, 8)))).toBe('font-damaged');
  });

  it('rechaza una tabla que apunta fuera del archivo', () => {
    const font = makeFont();
    new DataView(font.buffer).setUint32(12 + 8, 999_999_999);
    expect(code(() => inspectFont(font))).toBe('font-damaged');
  });

  it('rechaza una cabecera con la firma equivocada', () => {
    const font = makeFont();
    const view = new DataView(font.buffer);
    const records = view.getUint16(4);
    for (let index = 0; index < records; index += 1) {
      const record = 12 + index * 16;
      if (String.fromCharCode(font[record] as number) === 'h') font[view.getUint32(record + 8) + 12] = 0;
    }
    expect(code(() => inspectFont(font))).toBe('font-damaged');
  });

  it('exige las tablas necesarias para dibujar', () => {
    expect(code(() => inspectFont(makeFont({ skip: 'cmap' })))).toBe('font-damaged');
    expect(code(() => inspectFont(makeFont({ skip: 'glyf' })))).toBe('font-damaged');
  });

  it('comprueba el tamaño que declara un WOFF y un WOFF2', () => {
    const woff = makeWoffHeader('wOFF', 200);
    expect(inspectFont(woff).mime).toBe('font/woff');
    expect(code(() => inspectFont(makeWoffHeader('wOFF', 200, 999)))).toBe('font-damaged');
    expect(inspectFont(makeWoffHeader('wOF2', 200)).mime).toBe('font/woff2');
    expect(code(() => inspectFont(makeWoffHeader('wOF2', 200, 999)))).toBe('font-damaged');
  });

  it('no acepta archivos enormes', () => {
    expect(code(() => inspectFont(new Uint8Array(MAX_FONT_BYTES + 1)))).toBe('font-too-large');
  });

  it('la huella identifica el contenido', async () => {
    expect(await fontHash(makeFont())).toBe(await fontHash(makeFont()));
    expect(await fontHash(makeFont({ name: 'Otra' }))).not.toBe(await fontHash(makeFont()));
  });
});
