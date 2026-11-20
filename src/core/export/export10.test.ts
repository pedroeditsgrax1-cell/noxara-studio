// Etapa 10: formatos de imagen, medidas a mano, peso estimado, trazados transformados, rangos de
// tipografías y elección de códecs de vídeo.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_JPEG_PAPER,
  IMAGE_EXTENSION,
  IMAGE_MIME,
  encoderQuality,
  estimateImageBytes,
  hasQuality,
  keepsTransparency,
  sniffImage,
  webpChunks,
} from './image';
import { IMAGE_SCALES, PNG_SCALES, heightForWidth, rasterPlan, sizePlan, widthForHeight, EXPORT_MAX_SIDE, EXPORT_MAX_AREA } from './plan';
import { IDENTITY, multiply, tokenizePath, transformPath } from './path-transform';
import { parseUnicodeRange, rangesCover } from './unicode-range';
import { needsSoftwareEncoder, videoSize, webmCandidates } from './video';

const doc = { width: 1080, height: 1350 };

describe('formatos de imagen', () => {
  it('cada formato tiene su tipo y su extensión', () => {
    expect(IMAGE_MIME).toEqual({ png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' });
    expect(IMAGE_EXTENSION.jpeg).toBe('jpg');
    expect(DEFAULT_JPEG_PAPER).toBe('#FFFFFF');
  });

  it('solo JPG pierde la transparencia y solo JPG y WebP con pérdida tienen calidad', () => {
    expect(keepsTransparency('png')).toBe(true);
    expect(keepsTransparency('webp')).toBe(true);
    expect(keepsTransparency('jpeg')).toBe(false);
    expect(hasQuality('png', false)).toBe(false);
    expect(hasQuality('jpeg', false)).toBe(true);
    expect(hasQuality('webp', false)).toBe(true);
    expect(hasQuality('webp', true)).toBe(false);
  });

  it('la calidad que se pide al navegador: WebP sin pérdida es 1 y con pérdida nunca llega a 1', () => {
    expect(encoderQuality('png', 0.5, false)).toBeUndefined();
    expect(encoderQuality('jpeg', 1, false)).toBe(1);
    expect(encoderQuality('jpeg', 0.01, false)).toBe(0.1);
    expect(encoderQuality('webp', 1, false)).toBe(0.99);
    expect(encoderQuality('webp', 0.3, true)).toBe(1);
  });

  it('estima el peso por píxel de la muestra, las páginas y el índice del ZIP', () => {
    expect(estimateImageBytes({ bytes: 1000, pixels: 100 }, 400, 1)).toBe(4000);
    expect(estimateImageBytes({ bytes: 1000, pixels: 100 }, 400, 3)).toBe(12000 + 3 * 120 + 22);
    expect(estimateImageBytes({ bytes: 1000, pixels: 0 }, 400, 1)).toBe(0);
  });

  it('con dos muestras sigue cómo crece el peso al ampliar (menos que los píxeles)', () => {
    // Cuatro veces los píxeles y el doble de bytes: k = 0.5.
    const samples = [
      { bytes: 2000, pixels: 400 },
      { bytes: 1000, pixels: 100 },
    ];
    expect(estimateImageBytes(samples, 1600, 1)).toBe(4000);
    // Crecimiento lineal: igual que con una muestra.
    expect(estimateImageBytes([{ bytes: 400, pixels: 400 }, { bytes: 100, pixels: 100 }], 1600, 1)).toBe(1600);
    // Muestras raras: el exponente se acota.
    expect(estimateImageBytes([{ bytes: 100, pixels: 400 }, { bytes: 1000, pixels: 100 }], 1600, 1)).toBe(Math.round(100 * 4 ** 0.45));
  });

  it('reconoce PNG, JPG, WebP, GIF y SVG por su cabecera', () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(sniffImage(new TextEncoder().encode('GIF89a'))).toBe('gif');
    expect(sniffImage(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="x"/>'))).toBe('svg');
    expect(sniffImage(new TextEncoder().encode('hola'))).toBeNull();
  });

  it('lee los fragmentos de un WebP (VP8L es sin pérdida)', () => {
    const bytes = new Uint8Array(12 + 8 + 4 + 8 + 2);
    bytes.set(new TextEncoder().encode('RIFF'), 0);
    bytes.set(new TextEncoder().encode('WEBP'), 8);
    const view = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode('VP8X'), 12);
    view.setUint32(16, 4, true);
    bytes.set(new TextEncoder().encode('VP8L'), 24);
    view.setUint32(28, 1, true);
    expect(webpChunks(bytes)).toEqual(['VP8X', 'VP8L']);
  });
});

describe('medidas de las imágenes', () => {
  it('ofrece de 0.5x a 4x (y la escala de la Etapa 8 sigue existiendo)', () => {
    expect([...IMAGE_SCALES]).toEqual([0.5, 1, 2, 3, 4]);
    expect(PNG_SCALES).toBe(IMAGE_SCALES);
    expect(rasterPlan(doc, 0.5)).toMatchObject({ width: 540, height: 675, capped: false });
    expect(rasterPlan(doc, 4)).toMatchObject({ width: 4320, height: 5400, capped: false });
  });

  it('con la proporción, el alto sigue al ancho y al revés', () => {
    expect(heightForWidth(doc, 2160)).toBe(2700);
    expect(widthForHeight(doc, 675)).toBe(540);
  });

  it('medidas exactas: escalas por eje y aviso si se estira', () => {
    const kept = sizePlan(doc, 2160, 2700);
    expect(kept).toMatchObject({ width: 2160, height: 2700, scaleX: 2, scaleY: 2, stretched: false, capped: false });
    const stretched = sizePlan(doc, 1080, 1080);
    expect(stretched.stretched).toBe(true);
    expect(stretched.scaleY).toBeCloseTo(0.8);
  });

  it('medidas exactas fuera de los límites se reducen sin cambiar su proporción', () => {
    const huge = sizePlan(doc, 40000, 50000);
    expect(huge.capped).toBe(true);
    expect(Math.max(huge.width, huge.height)).toBeLessThanOrEqual(EXPORT_MAX_SIDE);
    expect(huge.width * huge.height).toBeLessThanOrEqual(EXPORT_MAX_AREA);
    expect(huge.width / huge.height).toBeCloseTo(0.8, 2);
    expect(sizePlan(doc, 1, 1)).toMatchObject({ width: 16, height: 16 });
  });
});

describe('trazados con una transformación', () => {
  it('lee comandos, números pegados y banderas de arcos sin separar', () => {
    expect(tokenizePath('M1-2l3.5.5a1 1 0 01 1 1z')).toEqual([
      { command: 'M', args: [1, -2] },
      { command: 'l', args: [3.5, 0.5] },
      { command: 'a', args: [1, 1, 0, 0, 1, 1, 1] },
      { command: 'z', args: [] },
    ]);
    expect(tokenizePath('M0 0 10 10 20 0')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'L', args: [10, 10] },
      { command: 'L', args: [20, 0] },
    ]);
    expect(() => tokenizePath('M0 0 Lx')).toThrow();
  });

  it('pasa todo a absoluto y aplica la matriz (escala desigual y traslación)', () => {
    const m = [2, 0, 0, 3, -10, -20] as const;
    expect(transformPath('M0 0h10v10H0Z', m)).toBe('M-10 -20L10 -20L10 10L-10 10Z');
    expect(transformPath('m1 1l1 0', IDENTITY)).toBe('M1 1L2 1');
    expect(transformPath('M0 0C1 1 2 2 3 3S5 5 6 6', IDENTITY)).toBe('M0 0C1 1 2 2 3 3C4 4 5 5 6 6');
    expect(transformPath('M0 0Q1 1 2 0T4 0', IDENTITY)).toBe('M0 0Q1 1 2 0Q3 -1 4 0');
  });

  it('un arco pasa a curvas que acaban donde el arco y siguen el círculo', () => {
    const d = transformPath('M0 50A50 50 0 0 1 100 50', IDENTITY);
    expect(d.startsWith('M0 50C')).toBe(true);
    expect(d.endsWith('100 50')).toBe(true);
    // Media vuelta: dos cuartos; el punto medio cae arriba (50, 0).
    expect(d.split('C')).toHaveLength(3);
    expect(d).toContain(' 50 0C');
  });

  it('multiplica matrices como DOMMatrix', () => {
    expect(multiply([2, 0, 0, 2, 5, 5], [1, 0, 0, 1, 3, 4])).toEqual([2, 0, 0, 2, 11, 13]);
  });
});

describe('rangos de tipografías', () => {
  it('lee rangos, sueltos y comodines', () => {
    expect(parseUnicodeRange('U+0000-00FF, U+0131, U+04??')).toEqual([
      [0, 0xff],
      [0x131, 0x131],
      [0x400, 0x4ff],
    ]);
    expect(parseUnicodeRange('')).toEqual([[0, 0x10ffff]]);
  });

  it('dice si las letras usadas caen en la tabla', () => {
    const latin = parseUnicodeRange('U+0000-00FF');
    expect(rangesCover(latin, new Set([...'ñandú'].map((c) => c.codePointAt(0) ?? 0)))).toBe(true);
    expect(rangesCover(latin, new Set([0x0416]))).toBe(false);
  });
});

describe('códecs de vídeo', () => {
  it('pide H.264 por software si un lado no es múltiplo de 16 (la línea gris del hardware)', () => {
    expect(needsSoftwareEncoder(640, 360)).toBe(true);
    expect(needsSoftwareEncoder(1920, 1080)).toBe(true);
    expect(needsSoftwareEncoder(1280, 720)).toBe(false);
    expect(needsSoftwareEncoder(720, 720)).toBe(false);
    expect(needsSoftwareEncoder(1080, 1080)).toBe(true);
    expect(needsSoftwareEncoder(1024, 768)).toBe(false);
  });

  it('WebM: VP9, luego AV1 y VP8, con el nivel según el tamaño', () => {
    expect(webmCandidates(1280, 720).map((c) => c.name)).toEqual(['vp9', 'av1', 'vp8']);
    expect(webmCandidates(1280, 720)[0]).toMatchObject({ codec: 'vp09.00.31.08', muxer: 'V_VP9' });
    expect(webmCandidates(1920, 1080)[0]?.codec).toBe('vp09.00.41.08');
    expect(webmCandidates(3840, 2160)[0]?.codec).toBe('vp09.00.51.08');
    expect(webmCandidates(3840, 2160)[1]?.codec).toBe('av01.0.12M.08');
  });

  it('las medidas del vídeo siguen siendo pares', () => {
    const size = videoSize({ width: 1081, height: 1351 }, 'real');
    expect(size.width % 2).toBe(0);
    expect(size.height % 2).toBe(0);
  });
});
