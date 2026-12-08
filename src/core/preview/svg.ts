// Genera la vista en SVG de una página a partir del documento. Sin lienzo ni DOM.
// El resultado se muestra siempre con <img>, nunca insertado en la página.
import {
  type DocumentObject,
  type FrameObject,
  type GradientPaint,
  type GroupObject,
  type ImageObject,
  type LineObject,
  type NoxaraDocument,
  type Page,
  type PageBackground,
  type PolygonObject,
  type Shadow,
  type StarObject,
  type TextObject,
  type VectorObject,
  type VideoObject,
} from '../document/model';
import { patternTile, textureTile, type Tile } from '../document/patterns';
import { boxMetrics, highlightRanges } from '../document/text-style';
import { imageKey } from '../photo/keys';
import { FRAME_VIEW, framePath, gradientLine, vectorView, type PaintedPart } from '../document/vector';

const PLACEHOLDER_FILL = '#181818';
const PLACEHOLDER_LINE = '#A1A1AA';
/** Vídeo sin fotograma a mano: fondo oscuro y triángulo de reproducir. */
const VIDEO_FILL = '#111111';
const VIDEO_MARK = '#FFFFFF';
/** Las muestras llevan papel propio: un dibujo oscuro no debe perderse en un tema oscuro. */
const SAMPLE_PAPER = '#F4F4F5';
const FALLBACK_FONTS = "'Segoe UI', Helvetica, Arial, sans-serif";
/** Un SVG importado enorme no se incrusta entero en una miniatura. */
const MAX_THUMB_PATH = 160_000;
const THUMB_ARC_SPAN = Math.PI * 2 * 0.94;

export interface PreviewOptions {
  /** Lado mayor de la vista, en unidades del SVG resultante. */
  maxSize?: number;
  /**
   * URL de datos por clave de imagen (`imageKey`: el id del recurso, o el id más su edición).
   * Sin ella la imagen se dibuja como un hueco.
   */
  assetHrefs?: ReadonlyMap<string, string>;
  /** Ancho entre alto de cada imagen, por la misma clave: hace falta para el fondo en mosaico. */
  assetRatios?: ReadonlyMap<string, number>;
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // Caracteres de control que XML 1.0 no admite.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function transform(object: DocumentObject): string {
  if (object.rotation === 0) return '';
  const cx = object.x + object.width / 2;
  const cy = object.y + object.height / 2;
  return ` transform="rotate(${n(object.rotation)} ${n(cx)} ${n(cy)})"`;
}

function common(object: DocumentObject): string {
  const opacity = object.opacity < 1 ? ` opacity="${n(object.opacity)}"` : '';
  const filter = object.shadow ? ` filter="url(#s${object.id})"` : '';
  return `${opacity}${filter}${transform(object)}`;
}

function shadowDefs(id: string, shadow: Shadow): string {
  const rgb = shadow.color.slice(0, 7);
  const alpha = shadow.color.length === 9 ? Number.parseInt(shadow.color.slice(7), 16) / 255 : 1;
  return (
    `<filter id="s${escapeXml(id)}" x="-50%" y="-50%" width="200%" height="200%">` +
    `<feDropShadow dx="${n(shadow.offsetX)}" dy="${n(shadow.offsetY)}" stdDeviation="${n(shadow.blur / 2)}" ` +
    `flood-color="${escapeXml(rgb)}" flood-opacity="${n(alpha)}"/></filter>`
  );
}

/** Degradado en coordenadas absolutas: las mismas que usa quien lo pinta. */
function gradientDefs(id: string, gradient: GradientPaint, box: { x: number; y: number; width: number; height: number }): string {
  const { x1, y1, x2, y2 } = gradientLine(gradient.angle, box.width, box.height);
  if (gradient.radial) {
    return (
      `<radialGradient id="${escapeXml(id)}" gradientUnits="userSpaceOnUse" cx="${n(box.x + box.width / 2)}" cy="${n(box.y + box.height / 2)}" r="${n(Math.hypot(box.width, box.height) / 2)}">` +
      `<stop offset="0" stop-color="${escapeXml(gradient.from.slice(0, 7))}"/>` +
      `<stop offset="1" stop-color="${escapeXml(gradient.to.slice(0, 7))}"/></radialGradient>`
    );
  }
  return (
    `<linearGradient id="${escapeXml(id)}" gradientUnits="userSpaceOnUse" ` +
    `x1="${n(x1 + box.x)}" y1="${n(y1 + box.y)}" x2="${n(x2 + box.x)}" y2="${n(y2 + box.y)}">` +
    `<stop offset="0" stop-color="${escapeXml(gradient.from.slice(0, 7))}"/>` +
    `<stop offset="1" stop-color="${escapeXml(gradient.to.slice(0, 7))}"/></linearGradient>`
  );
}

function shapeAttrs(object: { id: string; fill: string; stroke: string | null; strokeWidth: number; gradient: GradientPaint | null }): string {
  const stroke =
    object.stroke && object.strokeWidth > 0
      ? ` stroke="${escapeXml(object.stroke)}" stroke-width="${n(object.strokeWidth)}"`
      : '';
  const fill = object.gradient ? `url(#g${object.id})` : escapeXml(object.fill);
  return `fill="${fill}"${stroke}`;
}

/** Definiciones propias de un objeto. Su id es único en el documento. */
function objectDefs(object: DocumentObject): string {
  let defs = object.shadow && object.type !== 'group' ? shadowDefs(object.id, object.shadow) : '';
  if ((object.type === 'rect' || object.type === 'ellipse' || object.type === 'text') && object.gradient) {
    defs += gradientDefs(`g${object.id}`, object.gradient, object);
  }
  if ((object.type === 'polygon' || object.type === 'star') && object.gradient) {
    defs += gradientDefs(`g${object.id}`, object.gradient, { x: 0, y: 0, width: object.width, height: object.height });
  }
  return defs;
}

/** Parte el texto en líneas con una estimación del ancho de letra. */
export function wrapText(object: TextObject): string[] {
  const perChar = object.fontSize * (object.fontWeight >= 700 ? 0.62 : 0.55) + object.letterSpacing;
  const maxChars = Math.max(1, Math.floor(object.width / Math.max(perChar, 1)));
  const lines: string[] = [];
  for (const paragraph of object.text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line === '' ? word : `${line} ${word}`;
      if (next.length > maxChars && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

function textPaint(object: TextObject): string {
  const fill = object.gradient ? `url(#g${object.id})` : escapeXml(object.color);
  const stroke =
    object.stroke && object.strokeWidth > 0
      ? ` stroke="${escapeXml(object.stroke)}" stroke-width="${n(object.strokeWidth)}" paint-order="stroke" stroke-linejoin="round"`
      : '';
  const underline = object.underline ? ' text-decoration="underline"' : '';
  return `fill="${fill}"${stroke}${underline}`;
}

/** Arco aproximado: la miniatura no mide letras, pero se reconoce la forma. */
function curvedTextSvg(object: TextObject): string {
  const text = object.text.replace(/\n/g, ' ');
  const estimate = Math.max(1, text.length * (object.fontSize * 0.55 + object.letterSpacing));
  const span = Math.min((Math.abs(object.curve) / 100) * THUMB_ARC_SPAN, THUMB_ARC_SPAN);
  const radius = estimate / Math.max(span, 0.01);
  const half = span / 2;
  const up = object.curve > 0;
  const cx = object.x + object.width / 2;
  const edge = up ? object.y + object.fontSize * 0.85 : object.y + object.height - object.fontSize * 0.25;
  const cy = up ? edge + radius : edge - radius;
  const dy = radius * Math.cos(half);
  const dx = radius * Math.sin(half);
  const y = up ? cy - dy : cy + dy;
  const large = span > Math.PI ? 1 : 0;
  const d = `M${n(cx - dx)} ${n(y)}A${n(radius)} ${n(radius)} 0 ${large} ${up ? 1 : 0} ${n(cx + dx)} ${n(y)}`;
  const family = `'${escapeXml(object.fontFamily)}', ${FALLBACK_FONTS}`;
  const italic = object.italic ? ' font-style="italic"' : '';
  const spacing = object.letterSpacing !== 0 ? ` letter-spacing="${n(object.letterSpacing)}"` : '';
  return (
    `<defs><path id="a${object.id}" d="${d}"/></defs>` +
    `<text font-family="${family}" font-size="${n(object.fontSize)}" font-weight="${n(object.fontWeight)}"` +
    `${italic}${spacing} ${textPaint(object)} text-anchor="middle"${common(object)}>` +
    `<textPath href="#a${object.id}" startOffset="50%">${escapeXml(text)}</textPath></text>`
  );
}

function textSvg(object: TextObject): string {
  if (object.curve !== 0) return curvedTextSvg(object);
  const anchor = { left: 'start', center: 'middle', right: 'end' }[object.align];
  const x = {
    left: object.x,
    center: object.x + object.width / 2,
    right: object.x + object.width,
  }[object.align];
  const leading = object.fontSize * object.lineHeight;
  const firstBaseline = object.y + object.fontSize + (leading - object.fontSize) / 2;
  const wrapped = wrapText(object);
  // Mejora, bloque 5: palabras resaltadas (por su texto, en el orden en que aparecen).
  const marked = new Set(highlightRanges(object.text, object.highlight).map((span) => `${span.index}`));
  let wordIndex = 0;
  const lineMarkup = (line: string) =>
    line
      .split(' ')
      .map((word) => {
        if (word === '') return '';
        const hit = marked.has(`${wordIndex}`);
        wordIndex += 1;
        return hit && object.highlight ? `<tspan fill="${escapeXml(object.highlight.color)}">${escapeXml(word)}</tspan>` : escapeXml(word);
      })
      .join(' ');
  const lines = wrapped.map((line, index) => `<tspan x="${n(x)}" y="${n(firstBaseline + index * leading)}">${lineMarkup(line)}</tspan>`).join('');
  const family = `'${escapeXml(object.fontFamily)}', ${FALLBACK_FONTS}`;
  const italic = object.italic ? ' font-style="italic"' : '';
  const spacing = object.letterSpacing !== 0 ? ` letter-spacing="${n(object.letterSpacing)}"` : '';
  return (
    textBoxSvg(object, wrapped, x, leading) +
    `<text font-family="${family}" font-size="${n(object.fontSize)}" font-weight="${n(object.fontWeight)}"` +
    `${italic}${spacing} ${textPaint(object)} text-anchor="${anchor}"${common(object)}>${lines}</text>`
  );
}

/** Caja de fondo aproximada de cada línea (la miniatura no mide letras). */
function textBoxSvg(object: TextObject, lines: readonly string[], anchorX: number, leading: number): string {
  const metrics = boxMetrics(object);
  if (!metrics || !object.box) return '';
  const perChar = object.fontSize * (object.fontWeight >= 700 ? 0.62 : 0.55) + object.letterSpacing;
  const glyphs = object.fontSize * 1.13;
  const rects = lines
    .map((line, index) => {
      const width = Math.min(object.width, line.length * perChar);
      if (width <= 0) return '';
      const left = object.align === 'left' ? anchorX : object.align === 'right' ? anchorX - width : anchorX - width / 2;
      const top = object.y + index * leading + (leading - object.fontSize) / 2 - (glyphs - object.fontSize) / 2;
      const r = Math.min(metrics.radius, (glyphs + metrics.padY * 2) / 2);
      return `<rect x="${n(left - metrics.padX)}" y="${n(top - metrics.padY)}" width="${n(width + metrics.padX * 2)}" height="${n(glyphs + metrics.padY * 2)}" rx="${n(r)}"/>`;
    })
    .join('');
  const opacity = object.opacity < 1 ? ` opacity="${n(object.opacity)}"` : '';
  return `<g fill="${escapeXml(object.box.color)}"${opacity}${transform(object)}>${rects}</g>`;
}

function imageSvg(object: ImageObject, hrefs?: ReadonlyMap<string, string>): string {
  const box = `x="${n(object.x)}" y="${n(object.y)}" width="${n(object.width)}" height="${n(object.height)}"`;
  const href = hrefs?.get(imageKey(object.src, object.edit));
  if (href) {
    const ratio = object.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
    return `<image ${box} href="${escapeXml(href)}" preserveAspectRatio="${ratio}"${common(object)}/>`;
  }
  const right = object.x + object.width;
  const bottom = object.y + object.height;
  const stroke = `stroke="${PLACEHOLDER_LINE}" stroke-width="${n(Math.max(object.width, object.height) / 150)}"`;
  return (
    `<g${common(object)}><rect ${box} fill="${PLACEHOLDER_FILL}"/>` +
    `<path d="M${n(object.x)} ${n(object.y)}L${n(right)} ${n(bottom)}M${n(right)} ${n(object.y)}L${n(object.x)} ${n(bottom)}" ${stroke}/></g>`
  );
}

function partSvg(part: PaintedPart, gradientId: string | null, strokeScale: number): string {
  const paint = gradientId ? `url(#${gradientId})` : part.fill ? escapeXml(part.fill) : 'none';
  const pieces = [`d="${escapeXml(part.d)}"`, `fill="${paint}"`];
  if (part.fillRule === 'evenodd') pieces.push('fill-rule="evenodd"');
  if (part.opacity < 1) pieces.push(`opacity="${n(part.opacity)}"`);
  if (part.stroke && part.strokeWidth > 0) {
    pieces.push(`stroke="${escapeXml(part.stroke)}"`, `stroke-width="${n(part.strokeWidth * strokeScale)}"`);
    if (part.linecap !== 'butt') pieces.push(`stroke-linecap="${part.linecap}"`);
    if (part.linejoin !== 'miter') pieces.push(`stroke-linejoin="${part.linejoin}"`);
    if (part.dash) pieces.push(`stroke-dasharray="${part.dash.map(n).join(' ')}"`);
  }
  if (part.transform) pieces.push(`transform="matrix(${part.transform.map((value) => String(value)).join(' ')})"`);
  return `<path ${pieces.join(' ')}/>`;
}

function vectorSvg(object: PolygonObject | StarObject | LineObject | VectorObject): string {
  const view = vectorView(object);
  const scaleX = object.width / view.viewWidth;
  const scaleY = object.height / view.viewHeight;
  const place = `translate(${n(object.x)} ${n(object.y)})`;
  const size = view.parts.reduce((sum, part) => sum + part.d.length, 0);
  // Se dibuja en las unidades de la vista: el grosor se compensa para que no crezca dos veces.
  const body =
    size > MAX_THUMB_PATH
      ? `<rect width="${n(view.viewWidth)}" height="${n(view.viewHeight)}" fill="${PLACEHOLDER_FILL}"/>`
      : view.parts.map((part) => partSvg(part, part.gradient ? `g${object.id}` : null, 1)).join('');
  return `<g${common(object)}><g transform="${place} scale(${scaleX} ${scaleY})">${body}</g></g>`;
}

function frameSvg(object: FrameObject, hrefs?: ReadonlyMap<string, string>): string {
  const scale = `scale(${object.width / FRAME_VIEW} ${object.height / FRAME_VIEW})`;
  const box = `width="${n(object.width)}" height="${n(object.height)}"`;
  const outline = escapeXml(framePath(object.shape));
  const href = object.src ? hrefs?.get(imageKey(object.src, object.edit)) : undefined;
  const ratio = object.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
  const image = href ? `<image ${box} href="${escapeXml(href)}" preserveAspectRatio="${ratio}"/>` : '';
  const stroke =
    object.stroke && object.strokeWidth > 0
      ? `<path d="${outline}" transform="${scale}" fill="none" stroke="${escapeXml(object.stroke)}" stroke-width="${n((object.strokeWidth * FRAME_VIEW) / object.width)}"/>`
      : '';
  return (
    `<g${common(object)}><g transform="translate(${n(object.x)} ${n(object.y)})">` +
    `<clipPath id="c${object.id}"><path d="${outline}" transform="${scale}"/></clipPath>` +
    `<g clip-path="url(#c${object.id})"><rect ${box} fill="${escapeXml(object.fill)}"/>${image}</g>${stroke}</g></g>`
  );
}

/** Los hijos usan coordenadas locales del grupo: el `<g>` los lleva a la página. */
function groupSvg(group: GroupObject, hrefs?: ReadonlyMap<string, string>): string {
  const place = `translate(${n(group.x)} ${n(group.y)})`;
  const turn = group.rotation === 0 ? '' : ` rotate(${n(group.rotation)} ${n(group.width / 2)} ${n(group.height / 2)})`;
  const opacity = group.opacity < 1 ? ` opacity="${n(group.opacity)}"` : '';
  const children = group.children.map((child) => objectSvg(child, hrefs)).join('');
  return `<g transform="${place}${turn}"${opacity}>${children}</g>`;
}

function objectSvg(object: DocumentObject, hrefs?: ReadonlyMap<string, string>): string {
  if (!object.visible) return '';
  const defs = objectDefs(object);
  return `${defs ? `<defs>${defs}</defs>` : ''}${objectBody(object, hrefs)}`;
}

function objectBody(object: DocumentObject, hrefs?: ReadonlyMap<string, string>): string {
  switch (object.type) {
    case 'group':
      return groupSvg(object, hrefs);
    case 'rect': {
      const box = `x="${n(object.x)}" y="${n(object.y)}" width="${n(object.width)}" height="${n(object.height)}"`;
      const radius = object.cornerRadius > 0 ? ` rx="${n(object.cornerRadius)}"` : '';
      return `<rect ${box}${radius} ${shapeAttrs(object)}${common(object)}/>`;
    }
    case 'ellipse': {
      const rx = object.width / 2;
      const ry = object.height / 2;
      return `<ellipse cx="${n(object.x + rx)}" cy="${n(object.y + ry)}" rx="${n(rx)}" ry="${n(ry)}" ${shapeAttrs(object)}${common(object)}/>`;
    }
    case 'polygon':
    case 'star':
    case 'line':
    case 'vector':
      return vectorSvg(object);
    case 'frame':
      return frameSvg(object, hrefs);
    case 'text':
      return textSvg(object);
    case 'image':
      return imageSvg(object, hrefs);
    case 'video':
      return videoSvg(object, hrefs);
  }
}

/** Vídeo: su primer fotograma si se conoce (misma clave que una imagen sin editar) o una marca de reproducir. */
function videoSvg(object: VideoObject, hrefs?: ReadonlyMap<string, string>): string {
  const box = `x="${n(object.x)}" y="${n(object.y)}" width="${n(object.width)}" height="${n(object.height)}"`;
  const href = hrefs?.get(imageKey(object.src, null));
  if (href) {
    const ratio = object.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
    return `<image ${box} href="${escapeXml(href)}" preserveAspectRatio="${ratio}"${common(object)}/>`;
  }
  const side = Math.min(object.width, object.height) * 0.3;
  const cx = object.x + object.width / 2;
  const cy = object.y + object.height / 2;
  const play = `M${n(cx - side * 0.4)} ${n(cy - side / 2)}L${n(cx + side * 0.5)} ${n(cy)}L${n(cx - side * 0.4)} ${n(cy + side / 2)}Z`;
  return `<g${common(object)}><rect ${box} fill="${VIDEO_FILL}"/><path d="${play}" fill="${VIDEO_MARK}"/></g>`;
}

/** Muestra de una baldosa para el inspector. */
export function renderTileSvg(tile: Tile, paint: { color: string; base: string }): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 ${tile.size} ${tile.size}">` +
    `${tileDefs(tile, { ...paint, scale: 0.5 })}<rect width="${tile.size}" height="${tile.size}" fill="url(#bg)"/></svg>`
  );
}

/** Baldosa de un patrón o textura como `<pattern>` (también la usa la exportación a SVG). */
export function tileDefs(tile: Tile, paint: { color: string; base: string; scale: number }, id = 'bg'): string {
  const side = tile.size * paint.scale;
  const color = escapeXml(paint.color);
  const layers = tile.layers
    .map((layer) => {
      const look =
        layer.mode === 'fill'
          ? `fill="${color}"`
          : `fill="none" stroke="${color}" stroke-width="${n(layer.strokeWidth ?? 1)}"`;
      return `<path d="${escapeXml(layer.d)}" ${look} opacity="${n(layer.opacity)}"/>`;
    })
    .join('');
  return (
    `<defs><pattern id="${escapeXml(id)}" patternUnits="userSpaceOnUse" width="${n(side)}" height="${n(side)}">` +
    `<g transform="scale(${paint.scale})"><rect width="${tile.size}" height="${tile.size}" fill="${escapeXml(paint.base)}"/>${layers}</g>` +
    `</pattern></defs>`
  );
}

function imageBackgroundSvg(
  background: Extract<PageBackground, { type: 'image' }>,
  page: { width: number; height: number },
  options: PreviewOptions,
): { defs: string; rect: string } {
  const size = `width="${n(page.width)}" height="${n(page.height)}"`;
  const key = imageKey(background.src, background.edit);
  const href = options.assetHrefs?.get(key);
  if (!href) return { defs: '', rect: `<rect ${size} fill="${PLACEHOLDER_FILL}"/>` };
  const source = escapeXml(href);
  if (background.fit !== 'tile') {
    const ratio = background.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
    return { defs: '', rect: `<image ${size} href="${source}" preserveAspectRatio="${ratio}"/>` };
  }
  const tileWidth = page.width * background.scale;
  const tileHeight = tileWidth / (options.assetRatios?.get(key) ?? 1);
  const tile = `width="${n(tileWidth)}" height="${n(tileHeight)}"`;
  return {
    defs: `<defs><pattern id="bg" patternUnits="userSpaceOnUse" ${tile}><image ${tile} href="${source}" preserveAspectRatio="none"/></pattern></defs>`,
    rect: `<rect ${size} fill="url(#bg)"/>`,
  };
}

function backgroundSvg(
  background: PageBackground,
  width: number,
  height: number,
  options: PreviewOptions,
): { defs: string; rect: string } {
  const size = `width="${n(width)}" height="${n(height)}"`;
  if (background.type === 'solid') {
    return { defs: '', rect: `<rect ${size} fill="${escapeXml(background.color)}"/>` };
  }
  if (background.type === 'pattern') {
    return { defs: tileDefs(patternTile(background.pattern), background), rect: `<rect ${size} fill="url(#bg)"/>` };
  }
  if (background.type === 'texture') {
    return { defs: tileDefs(textureTile(background.texture), background), rect: `<rect ${size} fill="url(#bg)"/>` };
  }
  if (background.type === 'image') return imageBackgroundSvg(background, { width, height }, options);
  const radians = (background.angle * Math.PI) / 180;
  const dx = Math.cos(radians) / 2;
  const dy = Math.sin(radians) / 2;
  const coords = `x1="${n(0.5 - dx)}" y1="${n(0.5 - dy)}" x2="${n(0.5 + dx)}" y2="${n(0.5 + dy)}"`;
  const stops =
    `<stop offset="0" stop-color="${escapeXml(background.from)}"/>` +
    `<stop offset="1" stop-color="${escapeXml(background.to)}"/>`;
  if (background.radial) {
    const r = Math.hypot(width, height) / 2;
    return {
      defs: `<defs><radialGradient id="bg" gradientUnits="userSpaceOnUse" cx="${n(width / 2)}" cy="${n(height / 2)}" r="${n(r)}">${stops}</radialGradient></defs>`,
      rect: `<rect ${size} fill="url(#bg)"/>`,
    };
  }
  return {
    defs: `<defs><linearGradient id="bg" ${coords}>${stops}</linearGradient></defs>`,
    rect: `<rect ${size} fill="url(#bg)"/>`,
  };
}

export function renderPageSvg(doc: NoxaraDocument, page: Page, options: PreviewOptions = {}): string {
  const { maxSize, assetHrefs } = options;
  const scale = maxSize ? maxSize / Math.max(doc.width, doc.height) : 1;
  const outWidth = Math.max(1, Math.round(doc.width * scale));
  const outHeight = Math.max(1, Math.round(doc.height * scale));
  const { defs, rect } = backgroundSvg(page.background, doc.width, doc.height, options);
  const body = page.objects.map((object) => objectSvg(object, assetHrefs)).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" ` +
    `viewBox="0 0 ${doc.width} ${doc.height}">${defs}${rect}${body}</svg>`
  );
}

/** Un objeto suelto, sin página: lo usan las muestras del panel de elementos. */
export function renderObjectSvg(object: DocumentObject, size: number): string {
  const side = Math.max(object.width, object.height);
  const x = (object.width - side) / 2;
  const y = (object.height - side) / 2;
  // El margen deja sitio a los contornos que salen de la caja.
  const margin = side * 0.06;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="${n(x - margin)} ${n(y - margin)} ${n(side + margin * 2)} ${n(side + margin * 2)}">` +
    `<rect x="${n(x - margin)}" y="${n(y - margin)}" width="${n(side + margin * 2)}" height="${n(side + margin * 2)}" fill="${SAMPLE_PAPER}"/>${objectSvg(object)}</svg>`
  );
}

/** Miniatura de la primera página: un texto SVG corto que va en los metadatos. */
export function renderThumbnail(doc: NoxaraDocument): string {
  const page = doc.pages[0];
  return page ? renderPageSvg(doc, page, { maxSize: 480 }) : '';
}

/** URL lista para <img>. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
