// Etapa 8: el PDF propio. Se lee el archivo como lo haría un lector: número de páginas, tamaño
// de cada una en puntos, tabla de referencias y metadatos.
import { describe, expect, it } from 'vitest';
import { EXPORT_MAX_AREA, EXPORT_MAX_SIDE, pageFileName, pagePoints, rasterPlan, scaleForResolution } from '../export/plan';
import { PdfWriter, pdfNumber, pdfText, rgbaToRgb, type PdfImage } from './write';

const latin1 = new TextDecoder('latin1');

function join(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Un «JPEG» de mentira: el escritor no lo decodifica, solo lo incrusta tal cual. */
function fakeJpeg(width: number, height: number): PdfImage {
  return { kind: 'jpeg', width, height, bytes: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]) };
}

function build(pages: [number, number][]): string {
  const writer = new PdfWriter();
  for (const [width, height] of pages) writer.addPage(width, height, fakeJpeg(Math.round(width), Math.round(height)));
  return latin1.decode(join(writer.finish({ title: 'Propuesta ñandú', producer: 'NOXARA STUDIO', date: new Date(Date.UTC(2026, 10, 13, 10, 5, 9)) })));
}

describe('escritor de PDF', () => {
  it('escribe una página por imagen, con su tamaño real en puntos', () => {
    const pdf = build([
      [595.2, 841.92],
      [612, 792],
      [1920, 1080],
    ]);
    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(3);
    expect(pdf).toContain('/Count 3');
    const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((match) => [Number(match[1]), Number(match[2])]);
    expect(boxes).toEqual([
      [595.2, 841.92],
      [612, 792],
      [1920, 1080],
    ]);
    expect(pdf).toContain('/Filter /DCTDecode');
    expect(pdf).toContain('/Width 1920 /Height 1080');
  });

  it('la tabla de referencias apunta a cada objeto y startxref a la tabla', () => {
    const pdf = build([[100, 200]]);
    const start = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
    const size = Number(/\/Size (\d+)/.exec(pdf)?.[1]);
    const rows = pdf.slice(start).split('\n').slice(3, 2 + size);
    expect(rows).toHaveLength(size - 1);
    rows.forEach((row, index) => {
      const offset = Number(row.slice(0, 10));
      expect(pdf.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
    });
    // Cada flujo dice su longitud exacta.
    for (const match of pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
      const begin = (match.index ?? 0) + match[0].length;
      expect(pdf.slice(begin + Number(match[1]), begin + Number(match[1]) + 10)).toBe('\nendstream');
    }
  });

  it('el título admite acentos (UTF-16) y hay fecha y productor', () => {
    const pdf = build([[10, 10]]);
    expect(pdf).toContain(`/Title ${pdfText('Propuesta ñandú')}`);
    expect(pdfText('ñ')).toBe('<FEFF00F1>');
    expect(pdf).toContain('/CreationDate (D:20261113100509Z)');
  });

  it('sin páginas no hay PDF, y las medidas inválidas se rechazan', () => {
    expect(() => new PdfWriter().finish({ title: 'x', producer: 'y' })).toThrow();
    expect(() => new PdfWriter().addPage(0, 10, fakeJpeg(1, 1))).toThrow();
  });

  it('el modo sin pérdida guarda RGB comprimido con FlateDecode', () => {
    const writer = new PdfWriter();
    writer.addPage(10, 10, { kind: 'flate', width: 2, height: 1, bytes: new Uint8Array([120, 156, 1, 2]) });
    const pdf = latin1.decode(join(writer.finish({ title: 't', producer: 'p' })));
    expect(pdf).toContain('/Filter /FlateDecode');
    expect(Array.from(rgbaToRgb(new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255])))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('los números se escriben sin notación científica', () => {
    expect(pdfNumber(841.92)).toBe('841.92');
    expect(pdfNumber(612)).toBe('612');
    expect(pdfNumber(0.0004)).toBe('0');
    expect(pdfNumber(1 / 3)).toBe('0.333');
  });
});

describe('medidas de exportación', () => {
  it('la página en puntos sale de los píxeles y los ppp', () => {
    expect(pagePoints({ width: 2480, height: 3508, dpi: 300 })).toEqual({ width: 595.2, height: 841.92 });
    expect(pagePoints({ width: 2550, height: 3300, dpi: 300 })).toEqual({ width: 612, height: 792 });
    expect(pagePoints({ width: 1920, height: 1080, dpi: 72 })).toEqual({ width: 1920, height: 1080 });
  });

  it('los ppp elegidos dan la escala y los límites la recortan', () => {
    const a4 = { width: 2480, height: 3508, dpi: 300 };
    expect(rasterPlan(a4, scaleForResolution(a4, 150))).toMatchObject({ width: 1240, height: 1754, capped: false });
    expect(rasterPlan(a4, scaleForResolution(a4, 300))).toMatchObject({ width: 2480, height: 3508, capped: false });
    const slides = { width: 1920, height: 1080, dpi: 72 };
    // 16:9 a 300 ppp: 8000 × 4500 (36 MP) todavía cabe.
    expect(rasterPlan(slides, scaleForResolution(slides, 300))).toMatchObject({ width: 8000, height: 4500, capped: false });
    const poster = { width: 4000, height: 2250, dpi: 72 };
    const big = rasterPlan(poster, scaleForResolution(poster, 300));
    expect(big.capped).toBe(true);
    expect(big.width * big.height).toBeLessThanOrEqual(EXPORT_MAX_AREA);
    expect(Math.max(big.width, big.height)).toBeLessThanOrEqual(EXPORT_MAX_SIDE);
    expect(big.width / big.height).toBeCloseTo(16 / 9, 2);
    expect(rasterPlan({ width: 16000, height: 100 }, 2)).toMatchObject({ width: EXPORT_MAX_SIDE, capped: true });
  });

  it('nombra las imágenes de cada página con ceros si hay muchas', () => {
    expect(pageFileName('Propuesta', 2, 12, 'png')).toBe('Propuesta-pagina-03.png');
    expect(pageFileName('Propuesta', 0, 3, 'png')).toBe('Propuesta-pagina-1.png');
  });
});

describe('escritor de PDF: varias por hoja (1.2.2)', () => {
  it('reutiliza la misma imagen en varias hojas y dibuja las marcas', () => {
    const writer = new PdfWriter();
    const image = writer.addImage(fakeJpeg(10, 10));
    writer.addSheet(612, 792, [
      { image, x: 10, y: 20, width: 100, height: 50 },
      { image, x: 120, y: 20, width: 100, height: 50 },
    ], [{ x1: 0, y1: 10, x2: 5, y2: 10 }]);
    writer.addSheet(612, 792, [{ image, x: 0, y: 0, width: 612, height: 792 }]);
    const text = latin1.decode(join(writer.finish({ title: 'Hoja', producer: 'NOXARA STUDIO' })));
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(1);
    expect(text).toContain('/Count 2');
    // Con el origen abajo: y = 792 - 20 - 50 = 722.
    expect(text).toContain('100 0 0 50 10 722 cm /Im0 Do Q');
    expect(text).toContain('0 782 m 5 782 l S');
  });
});
