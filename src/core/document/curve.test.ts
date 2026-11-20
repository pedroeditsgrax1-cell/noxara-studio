import { describe, expect, it } from 'vitest';
import { clampCurve, layoutArc, toGlyphSpace, type ArcInput } from './curve';

const line = (count: number, advance = 20) => ({
  glyphs: Array.from({ length: count }, (_, index) => String.fromCharCode(65 + (index % 26))),
  advances: Array.from({ length: count }, () => advance),
});

function input(curve: number, extra: Partial<ArcInput> = {}): ArcInput {
  return { lines: [line(11)], fontSize: 40, leading: 50, curve, align: 'center', ...extra };
}

describe('texto sobre un arco', () => {
  it('coloca una letra por cada letra del texto', () => {
    expect(layoutArc(input(30)).glyphs).toHaveLength(11);
  });

  it('el arco es simétrico: la letra central no gira', () => {
    const { glyphs } = layoutArc(input(40));
    const middle = glyphs[5];
    expect(middle?.rotation).toBeCloseTo(0);
    expect(glyphs[0]?.rotation).toBeCloseTo(-(glyphs[10]?.rotation ?? 0));
  });

  it('con curva positiva el centro queda arriba y los extremos caen', () => {
    const { glyphs } = layoutArc(input(50));
    expect(glyphs[5]?.y).toBeLessThan(glyphs[0]?.y ?? 0);
    expect(glyphs[0]?.rotation).toBeLessThan(0);
  });

  it('con curva negativa el arco se invierte', () => {
    const { glyphs } = layoutArc(input(-50));
    expect(glyphs[5]?.y).toBeGreaterThan(glyphs[0]?.y ?? 0);
    expect(glyphs[0]?.rotation).toBeGreaterThan(0);
  });

  it('más curva da una caja más estrecha y más alta', () => {
    const soft = layoutArc(input(10));
    const strong = layoutArc(input(70));
    expect(strong.width).toBeLessThan(soft.width);
    expect(strong.height).toBeGreaterThan(soft.height);
  });

  it('la caja queda centrada en el origen', () => {
    const { glyphs, width } = layoutArc(input(30));
    const xs = glyphs.map((glyph) => glyph.x);
    expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(0, 5);
    expect(width).toBeGreaterThan(0);
  });

  it('las líneas siguientes usan otro radio', () => {
    const { glyphs } = layoutArc(input(30, { lines: [line(11), line(11)] }));
    expect(glyphs).toHaveLength(22);
    expect(glyphs[16]?.y).not.toBeCloseTo(glyphs[5]?.y ?? 0, 1);
  });

  it('la alineación desplaza las líneas más cortas', () => {
    const lines = [line(11), line(3)];
    const center = layoutArc(input(30, { lines, align: 'center' })).glyphs[12]?.rotation ?? 0;
    const left = layoutArc(input(30, { lines, align: 'left' })).glyphs[12]?.rotation ?? 0;
    expect(left).toBeLessThan(center);
  });

  it('un texto vacío no rompe el cálculo', () => {
    const layout = layoutArc(input(30, { lines: [{ glyphs: [], advances: [] }] }));
    expect(layout.glyphs).toEqual([]);
    expect(Number.isFinite(layout.width)).toBe(true);
  });

  it('limita la curvatura y nunca cierra del todo el círculo', () => {
    expect(clampCurve(500)).toBe(100);
    expect(clampCurve(-500)).toBe(-100);
    const { glyphs } = layoutArc(input(100));
    const span = (glyphs[10]?.rotation ?? 0) - (glyphs[0]?.rotation ?? 0);
    expect(span).toBeLessThan(Math.PI * 2);
  });

  it('un degradado se lleva al sistema de cada letra', () => {
    const glyph = { text: 'A', x: 10, y: 0, rotation: Math.PI / 2, advance: 5 };
    const local = toGlyphSpace({ x: 10, y: 5 }, glyph);
    expect(local.x).toBeCloseTo(5);
    expect(local.y).toBeCloseTo(0);
  });
});
