// Texto sobre un arco. Fabric no sabe partir ni medir un Textbox curvo, así que estas letras
// se colocan una a una con la matemática de `core/document/curve.ts`. Se edita desde el
// inspector: el cursor de Fabric no sigue un arco.
import { FabricObject } from 'fabric';
import { layoutArc, toGlyphSpace, type ArcLayout, type ArcLine, type PlacedGlyph } from '../core/document/curve';
import type { TextObject } from '../core/document/model';
import { gradientLine } from '../core/document/vector';
import { cssFont } from './geometry';

let measurer: CanvasRenderingContext2D | null = null;

function measuringContext(): CanvasRenderingContext2D | null {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d');
  return measurer;
}

const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });
/** Medir por prefijos conserva el kerning, pero crece con el cuadrado de la longitud. */
const MAX_PREFIX_MEASURE = 240;

function measureLine(ctx: CanvasRenderingContext2D, text: string, spacing: number): ArcLine {
  const glyphs = [...graphemes.segment(text)].map((entry) => entry.segment);
  const useKerning = glyphs.length <= MAX_PREFIX_MEASURE;
  let prefix = '';
  let before = 0;
  const advances = glyphs.map((glyph) => {
    if (!useKerning) return ctx.measureText(glyph).width + spacing;
    prefix += glyph;
    const now = ctx.measureText(prefix).width;
    const advance = now - before + spacing;
    before = now;
    return advance;
  });
  return { glyphs, advances };
}

export function measureArc(model: TextObject): ArcLayout {
  const ctx = measuringContext();
  const lines = model.text.split('\n');
  const leading = model.fontSize * model.lineHeight;
  const empty = { glyphs: [], advances: [] };
  if (!ctx) return layoutArc({ lines: [empty], fontSize: model.fontSize, leading, curve: model.curve, align: model.align });
  ctx.font = cssFont(model);
  return layoutArc({
    lines: lines.map((line) => measureLine(ctx, line, model.letterSpacing)),
    fontSize: model.fontSize,
    leading,
    curve: model.curve,
    align: model.align,
  });
}

function drawGlyph(ctx: CanvasRenderingContext2D, model: TextObject, glyph: PlacedGlyph, box: { width: number; height: number }): void {
  ctx.save();
  ctx.translate(glyph.x, glyph.y);
  ctx.rotate(glyph.rotation);
  const offset = -model.letterSpacing / 2;
  if (model.stroke && model.strokeWidth > 0) {
    ctx.strokeStyle = model.stroke;
    ctx.lineWidth = model.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.strokeText(glyph.text, offset, 0);
  }
  if (model.gradient) {
    // El degradado es del texto entero, no de cada letra: se lleva al sistema de esta letra.
    const line = gradientLine(model.gradient.angle, box.width, box.height);
    const start = toGlyphSpace({ x: line.x1 - box.width / 2, y: line.y1 - box.height / 2 }, glyph);
    const end = toGlyphSpace({ x: line.x2 - box.width / 2, y: line.y2 - box.height / 2 }, glyph);
    const live = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    live.addColorStop(0, model.gradient.from);
    live.addColorStop(1, model.gradient.to);
    ctx.fillStyle = live;
  } else {
    ctx.fillStyle = model.color;
  }
  ctx.fillText(glyph.text, offset, 0);
  if (model.underline) ctx.fillRect(-glyph.advance / 2, model.fontSize * 0.12, glyph.advance, Math.max(1, model.fontSize * 0.06));
  ctx.restore();
}

export class ArcText extends FabricObject {
  static type = 'noxara-arc-text';

  model: TextObject | null = null;
  layout: ArcLayout | null = null;
  /** Solo al exportar a SVG (`svg-objects.ts`): la opacidad, aplicada a cada letra. */
  svgAlpha = 1;

  shouldCache(): boolean {
    return false;
  }

  _render(ctx: CanvasRenderingContext2D): void {
    const { model, layout } = this;
    if (!model || !layout) return;
    ctx.font = cssFont(model);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const box = { width: layout.width, height: layout.height };
    for (const glyph of layout.glyphs) drawGlyph(ctx, model, glyph, box);
    // La sombra de una letra no debe caer sobre la anterior.
    if (this.shadow) {
      ctx.shadowColor = 'transparent';
      for (const glyph of layout.glyphs) drawGlyph(ctx, model, glyph, box);
    }
  }
}
