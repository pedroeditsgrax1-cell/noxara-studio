// Exportar una página como SVG vectorial (Etapa 10). Los objetos se crean igual que para el PNG
// (`createNode`) y cada uno escribe su SVG: los de Fabric (rectángulos, elipses, textos, grupos)
// con su `toSVG`, que reproduce sus propias cuentas de líneas y posiciones; los propios con su
// `_toSVG`. Las fotos editadas y los fotogramas de vídeo van incrustados como PNG; las fotos sin
// editar, con su archivo original. Las tipografías se incrustan (si su licencia lo permite).
import { Group, Textbox, type FabricObject } from 'fabric';
import {
  assetIdFromRef,
  fontAssetIdFrom,
  pageImageUses,
  walkObjects,
  type DocumentObject,
  type NoxaraDocument,
  type Page,
  type PageBackground,
} from '../core/document/model';
import { patternTile, textureTile } from '../core/document/patterns';
import { gradientLine } from '../core/document/vector';
import { NoxaraError } from '../core/errors';
import { parseUnicodeRange, rangesCover } from '../core/export/unicode-range';
import { effectiveEdit } from '../core/photo/types';
import { escapeXml, tileDefs } from '../core/preview/svg';
import { createNode, nodeId, type ConvertContext } from './convert';
import { loadFonts } from './fonts';
import { imageRects } from './geometry';
import { ImageBox } from './image-object';
import { ImageStore, type PreviewImage } from './image-store';
import { drawDirectly, videoNodes } from './render-page';
import { ArcText } from './arc-text';
import { PAGE_UNDERLAY } from './stage-canvas';
import { NoxaraTextbox, roundedRectPath } from './text-box';
// Enseña a los objetos propios a escribir su SVG (solo cuando se carga este trozo).
import './svg-objects';
import { gradientDef, imageDef, imageMarkup, num, paintAttrs, svgId } from './svg-markup';
import { FrameBox, VectorBox } from './vector-object';
import { PosterProvider, VideoBox, VideoStore } from './video-store';

const MAX_BITMAP_SIDE = 16384;
const EDIT_EXPORT_CAP = 6000;
/** Formatos que se incrustan tal cual (el resto, como un GIF animado, pasa a PNG). */
const EMBED_AS_IS = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

export interface SvgFontSource {
  blob: Blob;
  /** La licencia de la fuente permite incrustarla (`OS/2.fsType`). */
  embeddable: boolean;
}

export interface SvgExportOptions {
  signal?: AbortSignal;
  onProgress?: (value: number) => void;
  /** Sin papel ni fondo de página: transparente. */
  bare?: boolean;
  /** Bytes y permiso de incrustar de una fuente importada. */
  loadFont?: (assetId: string) => Promise<SvgFontSource | undefined>;
}

/** Lo que el SVG no puede llevar igual que el lienzo. */
export type SvgIssue = 'font-not-embeddable' | 'font-missing';

export interface SvgPage {
  svg: string;
  issues: SvgIssue[];
  /** Familias incrustadas. */
  fonts: string[];
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** La caja de una imagen o video dibujada tal como en el lienzo (hasta 4096 px de lado). */
function bakeBox(node: ImageBox): PreviewImage {
  const scale = Math.min(1, 4096 / Math.max(node.width, node.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(node.width * scale));
  canvas.height = Math.max(1, Math.round(node.height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    node._render(ctx);
  }
  return { source: canvas, width: canvas.width, height: canvas.height, close: () => undefined };
}

async function bakePng(image: PreviewImage): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width));
  canvas.height = Math.max(1, Math.round(image.height));
  canvas.getContext('2d')?.drawImage(image.source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = 0;
  if (!blob) throw new NoxaraError('export-failed');
  return blobToDataUrl(blob);
}

function flatten(nodes: readonly FabricObject[]): FabricObject[] {
  return nodes.flatMap((node) => (node instanceof Group ? [node, ...flatten(node.getObjects())] : [node]));
}

/** El SVG no debe cambiar el grosor del contorno al escalarse: se quita `non-scaling-stroke`. */
function plainStrokes(node: FabricObject): void {
  node.strokeUniform = false;
  if (node instanceof Group) node.getObjects().forEach(plainStrokes);
}

/**
 * El lienzo aplica la opacidad de un grupo a cada hijo por separado (uno deja ver al de debajo),
 * y la de un vector, marco o texto curvo a cada pieza. En SVG la opacidad de un grupo mezcla el
 * grupo entero: por eso se baja a los hijos y a las piezas.
 */
function pushOpacity(node: FabricObject, factor: number): void {
  if (node instanceof Group) {
    const next = factor * node.opacity;
    node.opacity = 1;
    node.getObjects().forEach((child) => pushOpacity(child, next));
    return;
  }
  const alpha = factor * node.opacity;
  if (node instanceof VectorBox || node instanceof FrameBox || node instanceof ArcText) {
    node.svgAlpha = alpha;
    node.opacity = 1;
  } else {
    node.opacity = alpha;
  }
}

interface TextInternals {
  _fontSizeFraction: number;
  offsets: { underline: number };
  textDecorationThickness: number;
  _textLines: string[][];
  __charBounds: { kernedWidth: number }[][];
  _getLineLeftOffset(line: number): number;
  _getWidthOfCharSpacing(): number;
}

/**
 * El subrayado de Fabric en el lienzo es un rectángulo con el relleno del texto (sin contorno) bajo
 * cada línea. En SVG, `text-decoration` hereda el contorno y queda en otro sitio: se dibujan los
 * mismos rectángulos con las mismas cuentas (`_renderTextDecoration`).
 */
function exactUnderline(node: FabricObject): void {
  if (node instanceof Group) {
    node.getObjects().forEach(exactUnderline);
    return;
  }
  if (!(node instanceof Textbox) || !node.underline) return;
  const text = node as Textbox & TextInternals;
  const fill = typeof text.fill === 'string' ? paintAttrs('fill', text.fill) : text.fill && 'id' in text.fill ? `fill="url(#SVGID_${String(text.fill.id)})"` : 'fill="none"';
  const thickness = (text.fontSize * text.textDecorationThickness) / 1000;
  const spacing = text._getWidthOfCharSpacing();
  const rects: string[] = [];
  let top = -text.height / 2;
  for (let line = 0; line < text._textLines.length; line += 1) {
    const heightOfLine = text.getHeightOfLine(line);
    // Medir la línea crea las medidas de cada letra (Fabric las calcula al pintar).
    text.getLineWidth(line);
    const bounds = text.__charBounds[line] ?? [];
    const width = bounds.reduce((sum, box) => sum + box.kernedWidth, 0) - spacing;
    if (width > 0) {
      const y = top + (heightOfLine / text.lineHeight) * (1 - text._fontSizeFraction) + text.offsets.underline * text.fontSize;
      const x = -text.width / 2 + text._getLineLeftOffset(line);
      rects.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(thickness)}" ${fill}${text.opacity < 1 ? ` opacity="${num(text.opacity)}"` : ''} stroke="none"/>`);
    }
    top += heightOfLine;
  }
  text.underline = false;
  const original = text._toSVG.bind(text);
  // El subrayado va debajo del texto, como en el lienzo.
  text._toSVG = () => [rects.join(''), ...original()];
}

/**
 * Caja de fondo de un texto (mejora, bloque 5): el mismo trazado que el lienzo, detrás de las
 * letras y del subrayado.
 */
function exactTextBox(node: FabricObject): void {
  if (node instanceof Group) {
    node.getObjects().forEach(exactTextBox);
    return;
  }
  if (!(node instanceof NoxaraTextbox) || !node.boxPaint) return;
  const paint = node.boxPaint;
  const d = node.boxRects().map((rect) => roundedRectPath(rect, paint.radius)).join('');
  if (d === '') return;
  const markup = `<path d="${d}" ${paintAttrs('fill', paint.color)}${node.opacity < 1 ? ` opacity="${num(node.opacity)}"` : ''} stroke="none"/>`;
  const original = node._toSVG.bind(node);
  node._toSVG = () => [markup, ...original()];
}

// ---- Tipografías ----

interface FontUse {
  family: string;
  italic: boolean;
  normal: boolean;
  chars: Set<number>;
}

function fontUses(objects: readonly DocumentObject[]): Map<string, FontUse> {
  const uses = new Map<string, FontUse>();
  walkObjects(objects, (object) => {
    if (object.type !== 'text' || !object.visible) return;
    let use = uses.get(object.fontFamily);
    if (!use) {
      use = { family: object.fontFamily, italic: false, normal: false, chars: new Set() };
      uses.set(object.fontFamily, use);
    }
    if (object.italic) use.italic = true;
    else use.normal = true;
    for (const char of object.text) use.chars.add(char.codePointAt(0) ?? 0);
  });
  return uses;
}

function unquote(value: string): string {
  return value.trim().replace(/^["']|["']$/g, '');
}

/** Reglas @font-face cargadas en la página para una familia (las de las tipografías incluidas). */
function fontFaceRules(family: string): { rule: CSSFontFaceRule; base: string }[] {
  const found: { rule: CSSFontFaceRule; base: string }[] = [];
  for (const sheet of [...document.styleSheets]) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of [...rules]) {
      if (rule instanceof CSSFontFaceRule && unquote(rule.style.getPropertyValue('font-family')) === family) {
        found.push({ rule, base: sheet.href ?? location.href });
      }
    }
  }
  return found;
}

function fontFormat(bytes: Uint8Array): string {
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'wOFF') return 'woff';
  if (tag === 'OTTO') return 'opentype';
  return 'truetype';
}

async function embedFonts(objects: readonly DocumentObject[], options: SvgExportOptions): Promise<{ css: string; issues: SvgIssue[]; families: string[] }> {
  const faces: string[] = [];
  const issues = new Set<SvgIssue>();
  const families: string[] = [];
  for (const use of fontUses(objects).values()) {
    const assetId = fontAssetIdFrom(use.family);
    if (assetId) {
      const source = await options.loadFont?.(assetId);
      if (!source) {
        issues.add('font-missing');
        continue;
      }
      if (!source.embeddable) {
        issues.add('font-not-embeddable');
        continue;
      }
      const bytes = new Uint8Array(await source.blob.arrayBuffer());
      const url = await blobToDataUrl(new Blob([bytes], { type: `font/${fontFormat(bytes) === 'opentype' ? 'otf' : fontFormat(bytes) === 'truetype' ? 'ttf' : fontFormat(bytes)}` }));
      faces.push(`@font-face{font-family:"${use.family}";src:url(${url}) format("${fontFormat(bytes)}");}`);
      families.push(use.family);
      continue;
    }
    let embedded = 0;
    for (const { rule, base } of fontFaceRules(use.family)) {
      const style = rule.style.getPropertyValue('font-style').trim() || 'normal';
      const wanted = style === 'normal' ? use.normal : use.italic;
      if (!wanted || !rangesCover(parseUnicodeRange(rule.style.getPropertyValue('unicode-range')), use.chars)) continue;
      const urls = [...rule.style.getPropertyValue('src').matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1] as string);
      const first = urls.find((url) => !url.startsWith('data:')) ?? urls[0];
      if (!first) continue;
      try {
        const response = await fetch(new URL(first, base));
        if (!response.ok) throw new Error('sin fuente');
        const url = await blobToDataUrl(await response.blob());
        const descriptors = ['font-style', 'font-weight', 'font-stretch', 'unicode-range']
          .map((name) => [name, rule.style.getPropertyValue(name).trim()] as const)
          .filter(([, value]) => value)
          .map(([name, value]) => `${name}:${value};`)
          .join('');
        const format = /format\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'))?.[1];
        faces.push(`@font-face{font-family:"${use.family}";${descriptors}src:url(${url})${format ? ` format("${format}")` : ''};}`);
        embedded += 1;
      } catch {
        // Se avisa abajo si no se pudo incrustar ninguna.
      }
    }
    if (embedded > 0) families.push(use.family);
    else issues.add('font-missing');
  }
  return { css: faces.join('\n'), issues: [...issues], families };
}

// ---- Fondo ----

function backgroundMarkup(background: PageBackground, size: { width: number; height: number }, image: { href: string; preview: PreviewImage } | null): string {
  const box = `width="${num(size.width)}" height="${num(size.height)}"`;
  switch (background.type) {
    case 'solid':
      return `<rect ${box} fill="${escapeXml(background.color)}"/>`;
    case 'linear': {
      const id = svgId('bg');
      return `<defs>${gradientDef(id, background, gradientLine(background.angle, size.width, size.height), Math.hypot(size.width, size.height) / 2)}</defs><rect ${box} fill="url(#${id})"/>`;
    }
    case 'pattern':
    case 'texture': {
      const id = svgId('bg');
      const tile = background.type === 'pattern' ? patternTile(background.pattern) : textureTile(background.texture);
      return `${tileDefs(tile, background, id)}<rect ${box} fill="url(#${id})"/>`;
    }
    case 'image': {
      if (!image) return '';
      const { href, preview } = image;
      if (background.fit === 'tile') {
        const factor = (size.width * background.scale) / preview.width;
        const id = svgId('bg');
        const tileWidth = preview.width * factor;
        const tileHeight = preview.height * factor;
        const content = imageMarkup(href, preview, { sx: 0, sy: 0, sw: preview.width, sh: preview.height, dx: 0, dy: 0, dw: tileWidth, dh: tileHeight });
        return `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="${num(tileWidth)}" height="${num(tileHeight)}">${content}</pattern></defs><rect ${box} fill="url(#${id})"/>`;
      }
      const rects = imageRects(background.fit, preview, size);
      return `<g transform="translate(${num(size.width / 2)} ${num(size.height / 2)})">${imageMarkup(href, preview, rects)}</g>`;
    }
  }
}

/** La página como documento SVG. Lanza los mismos errores que el PNG (recurso que falta, vídeo ilegible). */
export async function exportPageSvg(
  doc: NoxaraDocument,
  page: Page,
  loadAsset: (assetId: string) => Promise<Blob | undefined>,
  options: SvgExportOptions = {},
): Promise<SvgPage> {
  const uses = pageImageUses(page);
  const images = new ImageStore(loadAsset, {
    maxSide: MAX_BITMAP_SIDE,
    svgSide: Math.max(doc.width, doc.height),
    editCap: EDIT_EXPORT_CAP,
    onProgress: (_key, value) => options.onProgress?.(value),
  });
  const videos = new VideoStore(loadAsset);
  const posters = new PosterProvider(videos, () => undefined);
  const cancel = () => {
    images.dispose();
    videos.dispose();
  };
  options.signal?.addEventListener('abort', cancel);
  const stopIfCancelled = () => {
    if (options.signal?.aborted) throw new NoxaraError('export-cancelled');
  };
  try {
    await loadFonts(page.objects, loadAsset);
    stopIfCancelled();
    const decoded = await Promise.all(uses.map((use) => images.getFor(use.src, use.edit)));
    stopIfCancelled();
    if (decoded.includes(null)) throw new NoxaraError('noxara-missing-asset');
    const background = page.background;
    const backgroundImage = background.type === 'image' && !options.bare ? await images.getFor(background.src, background.edit) : null;

    const context: ConvertContext = { images, readOnly: true, onImageReady: () => undefined, videos: posters };
    const nodes = page.objects.map((model) => createNode(model, context));
    nodes.forEach(drawDirectly);
    nodes.forEach(plainStrokes);
    nodes.forEach((node) => pushOpacity(node, 1));
    nodes.forEach(exactUnderline);
    // Después del subrayado: así la caja queda debajo de todo.
    nodes.forEach(exactTextBox);
    await Promise.all(uses.map((use) => images.getFor(use.src, use.edit)));
    await posters.ready();
    stopIfCancelled();
    if (nodes.flatMap(videoNodes).some((node) => !node.preview)) throw new NoxaraError('video-unreadable');

    // Cada imagen distinta, una sola vez en <defs>.
    const models = new Map<string, DocumentObject>();
    walkObjects(page.objects, (object) => models.set(object.id, object));
    const defs: string[] = [];
    const known = new Map<string, string>();
    const hrefFor = async (key: string, preview: PreviewImage, original: () => Promise<Blob | undefined>): Promise<string> => {
      const ready = known.get(key);
      if (ready) return ready;
      const blob = await original();
      const href = blob && EMBED_AS_IS.has(blob.type) ? await blobToDataUrl(blob) : await bakePng(preview);
      const id = svgId('i');
      defs.push(imageDef(id, href, preview));
      known.set(key, `#${id}`);
      return `#${id}`;
    };
    for (const node of flatten(nodes)) {
      if (!(node instanceof ImageBox) || !node.preview) continue;
      const model = models.get(nodeId(node) ?? '');
      const preview = node.preview;
      if (node.framed) {
        // Encuadre con recorte, fondo desenfocado o ajustes de video (mejora, bloque 2): la caja
        // entera se dibuja con su `_render`, como en el lienzo, y va como PNG.
        const baked = bakeBox(node);
        node.svgHref = await hrefFor(`caja:${nodeId(node)}`, baked, async () => undefined);
        node.svgBaked = { width: baked.width, height: baked.height };
        continue;
      }
      if (node instanceof VideoBox || !model || (model.type !== 'image' && model.type !== 'frame') || !model.src) {
        const frameKey = node instanceof VideoBox ? node.wantedFrame : null;
        node.svgHref = await hrefFor(`poster:${frameKey ?? nodeId(node)}`, preview, async () => undefined);
        continue;
      }
      const edited = effectiveEdit(model.edit) !== null;
      const assetId = assetIdFromRef(model.src);
      node.svgHref = await hrefFor(node.wanted ?? model.src, preview, async () => (edited || !assetId ? undefined : loadAsset(assetId)));
    }
    let backgroundHref: { href: string; preview: PreviewImage } | null = null;
    if (backgroundImage && background.type === 'image') {
      const edited = effectiveEdit(background.edit) !== null;
      const assetId = assetIdFromRef(background.src);
      backgroundHref = {
        preview: backgroundImage,
        href: await hrefFor(`bg:${background.src}:${edited}`, backgroundImage, async () => (edited || !assetId ? undefined : loadAsset(assetId))),
      };
    }
    stopIfCancelled();

    const fonts = await embedFonts(page.objects, options);
    stopIfCancelled();
    const size = { width: doc.width, height: doc.height };
    const paper = options.bare ? '' : `<rect width="${num(doc.width)}" height="${num(doc.height)}" fill="${PAGE_UNDERLAY}"/>`;
    const ground = options.bare ? '' : backgroundMarkup(background, size, backgroundHref);
    const body = nodes.filter((node) => node.visible).map((node) => node.toSVG()).join('');
    const clip = svgId('page');
    const style = fonts.css ? `<style><![CDATA[\n${fonts.css}\n]]></style>` : '';
    const svg =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" ` +
      `width="${num(doc.width)}" height="${num(doc.height)}" viewBox="0 0 ${num(doc.width)} ${num(doc.height)}">\n` +
      `<title>${escapeXml(page.name || doc.name)}</title>\n` +
      `<defs>${style}${defs.join('')}<clipPath id="${clip}"><rect width="${num(doc.width)}" height="${num(doc.height)}"/></clipPath></defs>\n` +
      `<g clip-path="url(#${clip})">${paper}${ground}\n${body}</g>\n</svg>\n`;
    return { svg, issues: fonts.issues, fonts: fonts.families };
  } finally {
    options.signal?.removeEventListener('abort', cancel);
    images.dispose();
    videos.dispose();
  }
}
