// Texto del lienzo con caja de fondo y palabras resaltadas (mejora, bloque 5). Es el Textbox de
// siempre: la caja se dibuja detrás de cada línea antes que las letras, y las palabras resaltadas
// son estilos de carácter de Fabric (los entiende también su exportación a SVG).
import { Textbox } from 'fabric';
import type { TextObject } from '../core/document/model';
import { boxMetrics, highlightRanges } from '../core/document/text-style';

interface TextInternals {
  _textLines: string[][];
  _getLineLeftOffset(line: number): number;
  _getLeftOffset(): number;
  _getTopOffset(): number;
}

export interface BoxPaint {
  color: string;
  padX: number;
  padY: number;
  radius: number;
}

export interface LocalRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Estilos de carácter de Fabric para las palabras resaltadas: por línea escrita y carácter. */
export function highlightStyles(model: Pick<TextObject, 'text' | 'highlight'>): Record<number, Record<number, { fill: string }>> {
  const styles: Record<number, Record<number, { fill: string }>> = {};
  const color = model.highlight?.color;
  if (!color) return styles;
  for (const span of highlightRanges(model.text, model.highlight)) {
    const line = (styles[span.line] ??= {});
    for (let char = span.start; char < span.end; char += 1) line[char] = { fill: color };
  }
  return styles;
}

export function boxPaintOf(model: Pick<TextObject, 'fontSize' | 'box'>): BoxPaint | null {
  const metrics = boxMetrics(model);
  return metrics && model.box ? { color: model.box.color, ...metrics } : null;
}

/** Contorno de un rectángulo redondeado como trazado (lienzo y SVG usan la misma forma). */
export function roundedRectPath(rect: LocalRect, radius: number): string {
  const r = Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
  const { x, y, width: w, height: h } = rect;
  const n = (value: number) => String(Math.round(value * 100) / 100);
  if (r === 0) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
  return (
    `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}` +
    `V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}` +
    `H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}` +
    `V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`
  );
}

export class NoxaraTextbox extends Textbox {
  /** Caja de fondo detrás de cada línea, o `null`. */
  boxPaint: BoxPaint | null = null;

  /** La caja sale de la caja del objeto: con ella no se usa la copia en caché (la cortaría). */
  override shouldCache(): boolean {
    return this.boxPaint === null && super.shouldCache();
  }

  /** Rectángulos de la caja, uno por línea con letras, con el origen en el centro del texto. */
  boxRects(): LocalRect[] {
    const paint = this.boxPaint;
    if (!paint) return [];
    const self = this as unknown as Textbox & TextInternals;
    const rects: LocalRect[] = [];
    const left = self._getLeftOffset();
    let top = self._getTopOffset();
    for (let line = 0; line < self._textLines.length; line += 1) {
      const heightOfLine = this.getHeightOfLine(line);
      const glyphs = heightOfLine / this.lineHeight;
      const width = this.getLineWidth(line);
      if (width > 0.5) {
        rects.push({
          x: left + self._getLineLeftOffset(line) - paint.padX,
          y: top - paint.padY,
          width: width + paint.padX * 2,
          height: glyphs + paint.padY * 2,
        });
      }
      top += heightOfLine;
    }
    return rects;
  }

  override _renderTextLinesBackground(ctx: CanvasRenderingContext2D): void {
    const paint = this.boxPaint;
    if (paint) {
      const rects = this.boxRects();
      if (rects.length > 0) {
        // Un solo relleno con todas las cajas: donde se tocan no se suma la transparencia.
        const path = new Path2D(rects.map((rect) => roundedRectPath(rect, paint.radius)).join(''));
        ctx.save();
        ctx.fillStyle = paint.color;
        ctx.fill(path, 'nonzero');
        ctx.restore();
      }
    }
    super._renderTextLinesBackground(ctx);
  }
}
