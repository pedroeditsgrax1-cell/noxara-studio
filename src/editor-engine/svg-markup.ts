// Marcado SVG de los objetos propios del lienzo (Etapa 10). Reproduce lo que pintan sus `_render`
// sobre el lienzo: mismas cuentas, mismos colores y el mismo origen en el centro de la caja. Fabric
// pone alrededor la colocación, la opacidad y la sombra (`toSVG`), igual que al pintar.
import type { GradientPaint } from '../core/document/model';
import { gradientLine, gradientRadius, type VectorView } from '../core/document/vector';
import { transformPath, multiply, type Matrix } from '../core/export/path-transform';
import { escapeXml } from '../core/preview/svg';
import type { DrawRects } from './geometry';

let counter = 0;

/** Id único dentro de la exportación en curso. */
export function svgId(prefix: string): string {
  counter += 1;
  return `nx${prefix}${counter}`;
}

export function num(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/** Color con alfa (#RRGGBBAA) en dos atributos, que entienden todos los programas. */
export function paintAttrs(kind: 'fill' | 'stroke', color: string | null | undefined, opacity = 1): string {
  if (!color || color === 'transparent') return `${kind}="none"`;
  let value = color;
  let alpha = opacity;
  if (/^#[0-9a-f]{8}$/i.test(color)) {
    value = color.slice(0, 7);
    alpha *= Number.parseInt(color.slice(7), 16) / 255;
  }
  return `${kind}="${escapeXml(value)}"${alpha < 1 ? ` ${kind}-opacity="${num(alpha)}"` : ''}`;
}

/** Degradado en coordenadas del usuario: las mismas que usa quien lo pinta en el lienzo. */
export function gradientDef(id: string, gradient: GradientPaint, line: { x1: number; y1: number; x2: number; y2: number }, radius?: number): string {
  const stop = (offset: number, color: string) => {
    const alpha = /^#[0-9a-f]{8}$/i.test(color) ? Number.parseInt(color.slice(7), 16) / 255 : 1;
    return `<stop offset="${offset}" stop-color="${escapeXml(color.slice(0, 7))}"${alpha < 1 ? ` stop-opacity="${num(alpha)}"` : ''}/>`;
  };
  if (gradient.radial) {
    // El centro del degradado es el punto medio de la línea, que siempre pasa por el centro de la caja.
    const r = radius ?? Math.hypot(line.x2 - line.x1, line.y2 - line.y1) / 2;
    return (
      `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${num((line.x1 + line.x2) / 2)}" cy="${num((line.y1 + line.y2) / 2)}" r="${num(r)}">` +
      `${stop(0, gradient.from)}${stop(1, gradient.to)}</radialGradient>`
    );
  }
  return (
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num(line.x1)}" y1="${num(line.y1)}" x2="${num(line.x2)}" y2="${num(line.y2)}">` +
    `${stop(0, gradient.from)}${stop(1, gradient.to)}</linearGradient>`
  );
}

/**
 * Trazados de un vector ya escalados a la caja (como `PathCache`), con el origen en el centro.
 * `alpha` es la opacidad del objeto: el lienzo la aplica a cada pieza por separado (una pieza deja
 * ver la de debajo), así que va en cada pieza y no en el grupo.
 */
export function vectorMarkup(view: VectorView, width: number, height: number, alpha = 1): string {
  const scaleX = width / view.viewWidth;
  const scaleY = height / view.viewHeight;
  const fit: Matrix = [scaleX, 0, 0, scaleY, -width / 2, -height / 2];
  const strokeScale = Math.min(scaleX, scaleY);
  const out: string[] = [];
  for (const part of view.parts) {
    let d: string;
    try {
      d = transformPath(part.d, part.transform ? multiply(fit, part.transform as unknown as Matrix) : fit);
    } catch {
      continue;
    }
    const pieces = [`d="${d}"`];
    const opacity = part.opacity * alpha;
    if (part.gradient) {
      const id = svgId('g');
      const line = gradientLine(part.gradient.angle, width, height);
      out.push(`<defs>${gradientDef(id, part.gradient, { x1: line.x1 - width / 2, y1: line.y1 - height / 2, x2: line.x2 - width / 2, y2: line.y2 - height / 2 }, gradientRadius(width, height))}</defs>`);
      pieces.push(`fill="url(#${id})"`);
      if (opacity < 1) pieces.push(`fill-opacity="${num(opacity)}"`);
    } else {
      pieces.push(paintAttrs('fill', part.fill, opacity));
    }
    if (part.fillRule === 'evenodd') pieces.push('fill-rule="evenodd"');
    if (part.stroke && part.strokeWidth > 0) {
      pieces.push(paintAttrs('stroke', part.stroke, opacity));
      pieces.push(`stroke-width="${num(part.strokeWidth * strokeScale)}"`, `stroke-linecap="${part.linecap}"`, `stroke-linejoin="${part.linejoin}"`, 'stroke-miterlimit="10"');
      pieces.push(part.dash ? `stroke-dasharray="${part.dash.map((value) => num(value * strokeScale)).join(' ')}"` : 'stroke-dasharray="none"');
    } else {
      pieces.push('stroke="none"');
    }
    out.push(`<path ${pieces.join(' ')}/>`);
  }
  return out.join('');
}

/** Contorno de un marco, ya escalado a la caja. */
export function outlinePath(d: string, viewSide: number, width: number, height: number): string {
  return transformPath(d, [width / viewSide, 0, 0, height / viewSide, -width / 2, -height / 2]);
}

/**
 * La parte `rects` de una imagen de `image.width × image.height` en su sitio. `svg` anidado con
 * `viewBox`: muestra exactamente el recorte, igual que `drawImage` con nueve argumentos.
 */
export function imageMarkup(href: string, image: { width: number; height: number }, rects: DrawRects): string {
  // «#id»: la imagen ya está una vez en <defs> (la misma foto en varios sitios no se repite).
  const content = href.startsWith('#')
    ? `<use href="${escapeXml(href)}"/>`
    : `<image width="${num(image.width)}" height="${num(image.height)}" preserveAspectRatio="none" href="${escapeXml(href)}"/>`;
  return (
    `<svg x="${num(rects.dx)}" y="${num(rects.dy)}" width="${num(rects.dw)}" height="${num(rects.dh)}" ` +
    `viewBox="${num(rects.sx)} ${num(rects.sy)} ${num(rects.sw)} ${num(rects.sh)}" preserveAspectRatio="none" overflow="hidden">` +
    `${content}</svg>`
  );
}

/** Imagen guardada una vez en <defs>, con el tamaño de su mapa de bits. */
export function imageDef(id: string, href: string, image: { width: number; height: number }): string {
  return `<image id="${id}" width="${num(image.width)}" height="${num(image.height)}" preserveAspectRatio="none" href="${escapeXml(href)}"/>`;
}

/** Familia CSS de un texto para un atributo SVG (comillas simples dentro de comillas dobles). */
export function fontFamilyAttr(family: string): string {
  return escapeXml(family.replace(/"/g, "'"));
}
