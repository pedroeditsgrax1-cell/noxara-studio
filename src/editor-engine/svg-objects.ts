// SVG de los objetos propios del lienzo (Etapa 10). Reproduce lo que pintan sus `_render`: mismas
// cuentas, mismos colores y el origen en el centro de la caja; Fabric pone alrededor la colocación,
// la opacidad y la sombra (`toSVG`). Se instala en los prototipos al cargar este módulo, que solo
// llega (en un trozo aparte, con `svg-export.ts`) cuando alguien exporta a SVG: el editor no lo paga.
import { toGlyphSpace, type PlacedGlyph } from '../core/document/curve';
import type { TextObject } from '../core/document/model';
import { FRAME_VIEW, framePath, gradientLine } from '../core/document/vector';
import { escapeXml } from '../core/preview/svg';
import { ArcText } from './arc-text';
import { cssFont, imageRects } from './geometry';
import { ImageBox } from './image-object';
import { fontFamilyAttr, gradientDef, imageMarkup, num, outlinePath, paintAttrs, svgId, vectorMarkup } from './svg-markup';
import { FrameBox, VectorBox } from './vector-object';

const EMPTY = ['<g ', 'COMMON_PARTS', '></g>\n'];

/** La familia tal como la pide `cssFont` (con la de respaldo si es una fuente importada). */
function cssFamily(model: TextObject): string {
  return cssFont({ ...model, fontSize: 1, italic: false, fontWeight: 400 }).replace(/^400 1px /, '');
}

/** Una letra del arco: mismo sitio, giro, contorno detrás y degradado del texto entero. */
function glyphMarkup(model: TextObject, glyph: PlacedGlyph, box: { width: number; height: number }, alpha: number): string {
  const place = `translate(${num(glyph.x)} ${num(glyph.y)}) rotate(${num((glyph.rotation * 180) / Math.PI)})`;
  let defs = '';
  let fill: string;
  if (model.gradient) {
    const line = gradientLine(model.gradient.angle, box.width, box.height);
    const start = toGlyphSpace({ x: line.x1 - box.width / 2, y: line.y1 - box.height / 2 }, glyph);
    const end = toGlyphSpace({ x: line.x2 - box.width / 2, y: line.y2 - box.height / 2 }, glyph);
    const id = svgId('ag');
    defs = `<defs>${gradientDef(id, model.gradient, { x1: start.x, y1: start.y, x2: end.x, y2: end.y }, Math.hypot(box.width, box.height) / 2)}</defs>`;
    fill = `fill="url(#${id})"${alpha < 1 ? ` fill-opacity="${num(alpha)}"` : ''}`;
  } else {
    fill = paintAttrs('fill', model.color, alpha);
  }
  const stroke =
    model.stroke && model.strokeWidth > 0
      ? ` ${paintAttrs('stroke', model.stroke, alpha)} stroke-width="${num(model.strokeWidth)}" stroke-linejoin="round" paint-order="stroke"`
      : ' stroke="none"';
  const font =
    `font-family="${fontFamilyAttr(cssFamily(model))}" font-size="${num(model.fontSize)}" font-weight="${model.fontWeight}"` +
    `${model.italic ? ' font-style="italic"' : ''}`;
  const text = glyph.text.trim()
    ? `<text x="${num(-model.letterSpacing / 2)}" y="0" text-anchor="middle" xml:space="preserve" ${font} ${fill}${stroke}>${escapeXml(glyph.text)}</text>`
    : '';
  const underline = model.underline
    ? `<rect x="${num(-glyph.advance / 2)}" y="${num(model.fontSize * 0.12)}" width="${num(glyph.advance)}" height="${num(Math.max(1, model.fontSize * 0.06))}" ${fill} stroke="none"/>`
    : '';
  return `${defs}<g transform="${place}">${text}${underline}</g>`;
}

/** La imagen recortada a su caja, como `_render`. Sin imagen lista no se exporta nada. */
ImageBox.prototype._toSVG = function (this: ImageBox): string[] {
  if (!this.preview || !this.svgHref) return [...EMPTY];
  if (this.svgBaked) {
    const { width, height } = this.svgBaked;
    const box = { sx: 0, sy: 0, sw: width, sh: height, dx: -this.width / 2, dy: -this.height / 2, dw: this.width, dh: this.height };
    return ['<g ', 'COMMON_PARTS', '>', imageMarkup(this.svgHref, this.svgBaked, box), '</g>\n'];
  }
  const rects = imageRects(this.fit, this.preview, { width: this.width, height: this.height });
  return ['<g ', 'COMMON_PARTS', '>', imageMarkup(this.svgHref, this.preview, rects), '</g>\n'];
};

/** Trazados ya escalados a la caja: el contorno conserva su grosor como en el lienzo. */
VectorBox.prototype._toSVG = function (this: VectorBox): string[] {
  return ['<g ', 'COMMON_PARTS', '>', this.view ? vectorMarkup(this.view, this.width, this.height, this.svgAlpha) : '', '</g>\n'];
};

/** En el lienzo la sombra de un marco solo la proyecta el relleno: en el SVG, igual. */
FrameBox.prototype.getSvgFilter = function (): string {
  return '';
};

FrameBox.prototype._toSVG = function (this: FrameBox): string[] {
  const d = outlinePath(framePath(this.shape), FRAME_VIEW, this.width, this.height);
  const shadow = this.shadow ? ` filter="url(#SVGID_${this.shadow.id})"` : '';
  const clip = svgId('c');
  const alpha = this.svgAlpha;
  const parts = [`<path d="${d}" ${paintAttrs('fill', this.plate, alpha)} stroke="none"${shadow}/>`];
  if (this.preview && this.svgHref) {
    const rects = imageRects(this.fit, this.preview, { width: this.width, height: this.height });
    const faded = alpha < 1 ? ` opacity="${num(alpha)}"` : '';
    parts.push(`<clipPath id="${clip}"><path d="${d}"/></clipPath><g clip-path="url(#${clip})"${faded}>${imageMarkup(this.svgHref, this.preview, rects)}</g>`);
  }
  if (this.edge && this.edgeWidth > 0) {
    parts.push(`<path d="${d}" fill="none" ${paintAttrs('stroke', this.edge, alpha)} stroke-width="${num(this.edgeWidth)}" stroke-linejoin="round"/>`);
  }
  return ['<g ', 'COMMON_PARTS', '>', parts.join(''), '</g>\n'];
};

/** Letra a letra, igual que `_render`. */
ArcText.prototype._toSVG = function (this: ArcText): string[] {
  const { model, layout } = this;
  if (!model || !layout) return [...EMPTY];
  const box = { width: layout.width, height: layout.height };
  return ['<g ', 'COMMON_PARTS', '>', layout.glyphs.map((glyph) => glyphMarkup(model, glyph, box, this.svgAlpha)).join(''), '</g>\n'];
};

/** Marca de que los prototipos ya saben escribir su SVG. */
export const SVG_OBJECTS_READY = true;
