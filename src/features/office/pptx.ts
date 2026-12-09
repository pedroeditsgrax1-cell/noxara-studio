// PowerPoint (.pptx) en Oficina (versión 1.2.3). Una presentación se abre como proyecto de
// NOXARA (cada diapositiva es una página, con sus textos, figuras e imágenes) y se edita en el
// editor. Al exportar como .pptx, cada diapositiva lleva su diseño como imagen de fondo y los
// textos encima, como cuadros de texto que se pueden editar en PowerPoint.
import { unzipSync } from 'fflate';
import type { NavigateFunction } from 'react-router-dom';
import { DPI_SCREEN } from '../../core/document/units';
import { PPTX_DEFAULTS } from '../../core/office/paper';
import { NoxaraError } from '../../core/errors';
import { newId } from '../../core/ids';
import type { DocumentObject, ImageObject, NoxaraDocument, Page, TextAlign, TextObject } from '../../core/document/model';
import type { AssetRecord } from '../../storage/types';
import { addAssets, getAsset } from '../../storage/assets';
import { mutate } from '../../state/data';
import { updateTask, showTask, endTask } from '../../state/task';
import { toastError, toastSuccess } from '../../state/toasts';
import { downloadBlob } from '../../ui/download';
import { design, ellipse, page as makePage, rect, solid, text as makeText } from '../templates/builders';
import { prepareAsset } from '../library/prepare';
import { catalogFont, FONT_CATALOG } from '../../fonts/catalog';
import { createAndOpen } from '../projects/actions';

const EMU_PER_PX = 9525;
const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
};

type Files = Record<string, Uint8Array>;

function xml(files: Files, path: string): Document | null {
  const bytes = files[path];
  if (!bytes) return null;
  return new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');
}

/** Relaciones de una parte (rId → ruta completa dentro del zip). */
function relations(files: Files, part: string): Map<string, string> {
  const folder = part.slice(0, part.lastIndexOf('/'));
  const name = part.slice(part.lastIndexOf('/') + 1);
  const doc = xml(files, `${folder}/_rels/${name}.rels`);
  const map = new Map<string, string>();
  if (!doc) return map;
  for (const rel of Array.from(doc.getElementsByTagName('Relationship'))) {
    const target = rel.getAttribute('Target') ?? '';
    const id = rel.getAttribute('Id') ?? '';
    map.set(id, target.startsWith('/') ? target.slice(1) : resolve(folder, target));
  }
  return map;
}

function resolve(folder: string, target: string): string {
  const parts = folder.split('/');
  for (const piece of target.split('/')) {
    if (piece === '..') parts.pop();
    else if (piece !== '.') parts.push(piece);
  }
  return parts.join('/');
}

const child = (element: Element | null | undefined, ns: keyof typeof NS, name: string): Element | null =>
  element ? (Array.from(element.children).find((item) => item.namespaceURI === NS[ns] && item.localName === name) ?? null) : null;

const deep = (element: Element | null | undefined, ns: keyof typeof NS, name: string): Element | null => (element ? (element.getElementsByTagNameNS(NS[ns], name)[0] ?? null) : null);

/** Colores del tema (dk1, lt1, accent1…), para los colores que la diapositiva toma de ahí. */
function themeColors(files: Files): Map<string, string> {
  const map = new Map<string, string>();
  const theme = Object.keys(files).find((path) => /^ppt\/theme\/theme\d+\.xml$/.test(path));
  const doc = theme ? xml(files, theme) : null;
  const scheme = doc ? deep(doc.documentElement, 'a', 'clrScheme') : null;
  for (const item of Array.from(scheme?.children ?? [])) {
    const value = deep(item, 'a', 'srgbClr')?.getAttribute('val') ?? deep(item, 'a', 'sysClr')?.getAttribute('lastClr');
    if (value) map.set(item.localName, `#${value.toUpperCase()}`);
  }
  map.set('tx1', map.get('dk1') ?? PPTX_DEFAULTS.ink);
  map.set('bg1', map.get('lt1') ?? PPTX_DEFAULTS.paper);
  map.set('tx2', map.get('dk2') ?? PPTX_DEFAULTS.ink);
  map.set('bg2', map.get('lt2') ?? PPTX_DEFAULTS.paper);
  return map;
}

function colorOf(fill: Element | null, theme: Map<string, string>): string | null {
  if (!fill) return null;
  const srgb = deep(fill, 'a', 'srgbClr')?.getAttribute('val');
  if (srgb) return `#${srgb.toUpperCase()}`;
  const scheme = deep(fill, 'a', 'schemeClr')?.getAttribute('val');
  if (scheme) return theme.get(scheme) ?? null;
  return null;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

function boxOf(element: Element | null): Box | null {
  const xfrm = deep(element, 'a', 'xfrm');
  const off = child(xfrm, 'a', 'off');
  const ext = child(xfrm, 'a', 'ext');
  if (!off || !ext) return null;
  return {
    x: Number(off.getAttribute('x')) / EMU_PER_PX,
    y: Number(off.getAttribute('y')) / EMU_PER_PX,
    width: Number(ext.getAttribute('cx')) / EMU_PER_PX,
    height: Number(ext.getAttribute('cy')) / EMU_PER_PX,
    rotation: Number(xfrm?.getAttribute('rot') ?? 0) / 60000,
  };
}

/** Marcador de posición (título, cuerpo…) de una figura, para buscar su caja en el diseño de la diapositiva. */
function placeholder(shape: Element): { type: string; idx: string } | null {
  const ph = deep(shape, 'p', 'ph');
  return ph ? { type: ph.getAttribute('type') ?? 'body', idx: ph.getAttribute('idx') ?? '' } : null;
}

function findPlaceholderBox(doc: Document | null, wanted: { type: string; idx: string }): Box | null {
  if (!doc) return null;
  for (const shape of Array.from(doc.getElementsByTagNameNS(NS.p, 'sp'))) {
    const ph = placeholder(shape);
    if (!ph) continue;
    const same = (wanted.idx !== '' && ph.idx === wanted.idx) || ph.type === wanted.type || (wanted.type === 'ctrTitle' && ph.type === 'title') || (wanted.type === 'subTitle' && ph.type === 'body');
    if (same) {
      const box = boxOf(shape);
      if (box) return box;
    }
  }
  return null;
}

const DEFAULT_SIZE: Record<string, number> = { title: 44, ctrTitle: 54, subTitle: 24, body: 24 };

function textOf(shape: Element, box: Box, theme: Map<string, string>, scale: number): TextObject | null {
  const body = deep(shape, 'p', 'txBody');
  if (!body) return null;
  const paragraphs = Array.from(body.getElementsByTagNameNS(NS.a, 'p'));
  const lines = paragraphs.map((paragraph) =>
    Array.from(paragraph.childNodes)
      .map((node) => {
        const element = node as Element;
        if (element.localName === 'r' || element.localName === 'fld') return deep(element, 'a', 't')?.textContent ?? '';
        if (element.localName === 'br') return '\n';
        return '';
      })
      .join(''),
  );
  const value = lines.join('\n').replace(/\s+$/, '');
  if (value.trim() === '') return null;
  const run = deep(body, 'a', 'rPr') ?? deep(body, 'a', 'defRPr');
  const ph = placeholder(shape);
  const points = run?.getAttribute('sz') ? Number(run.getAttribute('sz')) / 100 : (DEFAULT_SIZE[ph?.type ?? ''] ?? 18);
  const algn = deep(body, 'a', 'pPr')?.getAttribute('algn');
  const align: TextAlign = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : ph?.type === 'ctrTitle' || ph?.type === 'subTitle' ? 'center' : 'left';
  const color = colorOf(child(run, 'a', 'solidFill'), theme) ?? theme.get('tx1') ?? PPTX_DEFAULTS.ink;
  const latin = child(run, 'a', 'latin')?.getAttribute('typeface');
  const object = makeText(value, [box.x * scale, box.y * scale, box.width * scale, box.height * scale], {
    size: Math.max(6, ((points * 4) / 3) * scale),
    color,
    weight: run?.getAttribute('b') === '1' || ph?.type === 'title' || ph?.type === 'ctrTitle' ? 700 : 400,
    italic: run?.getAttribute('i') === '1',
    align,
    lineHeight: 1.15,
    rotation: box.rotation,
    name: ph?.type === 'title' || ph?.type === 'ctrTitle' ? 'Título' : 'Texto',
  });
  // La letra se usa si NOXARA la tiene (con o sin «Variable»); si no, se queda la de siempre.
  const font = latin && !latin.startsWith('+') ? (catalogFont(latin) ?? catalogFont(`${latin} Variable`) ?? FONT_CATALOG.find((item) => item.label.toLowerCase() === latin.toLowerCase())) : undefined;
  if (font) object.fontFamily = font.family;
  return object;
}

interface SlideParts {
  objects: DocumentObject[];
  background: string;
  images: { id: string; path: string }[];
}

/** Objetos de una diapositiva. Las imágenes quedan pendientes (se guardan como recursos después). */
function readSlide(files: Files, path: string, theme: Map<string, string>, scale: number, slideSize: { width: number; height: number }): SlideParts {
  const doc = xml(files, path);
  const rels = relations(files, path);
  const layoutPath = [...rels.values()].find((target) => target.includes('slideLayouts/'));
  const layout = layoutPath ? xml(files, layoutPath) : null;
  const masterPath = layoutPath ? [...relations(files, layoutPath).values()].find((target) => target.includes('slideMasters/')) : undefined;
  const master = masterPath ? xml(files, masterPath) : null;
  const objects: DocumentObject[] = [];
  const images: SlideParts['images'] = [];
  const backgroundOf = (source: Document | null) => colorOf(deep(deep(source?.documentElement, 'p', 'bg'), 'a', 'solidFill'), theme);
  const background = backgroundOf(doc) ?? backgroundOf(layout) ?? backgroundOf(master) ?? theme.get('bg1') ?? PPTX_DEFAULTS.paper;
  // Fondo con imagen (así guardan muchas presentaciones, y las que exporta NOXARA): va hasta atrás.
  for (const [source, sourceRels] of [
    [doc, rels],
    [layout, layoutPath ? relations(files, layoutPath) : new Map<string, string>()],
    [master, masterPath ? relations(files, masterPath) : new Map<string, string>()],
  ] as const) {
    const blip = deep(deep(deep(source?.documentElement, 'p', 'bg'), 'a', 'blipFill'), 'a', 'blip');
    const embed = blip?.getAttributeNS(NS.r, 'embed');
    const target = embed ? sourceRels.get(embed) : undefined;
    if (!target) continue;
    const id = newId();
    images.push({ id, path: target });
    objects.push({ id: newId(), name: 'Fondo', x: 0, y: 0, width: slideSize.width * scale, height: slideSize.height * scale, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null, type: 'image', src: `asset:${id}`, fit: 'cover' });
    break;
  }
  const tree = deep(doc?.documentElement, 'p', 'spTree');

  const walk = (container: Element | null, offset: { dx: number; dy: number; sx: number; sy: number }) => {
    for (const element of Array.from(container?.children ?? [])) {
      const raw = boxOf(element);
      const ph = element.localName === 'sp' ? placeholder(element) : null;
      let box = raw ?? (ph ? (findPlaceholderBox(layout, ph) ?? findPlaceholderBox(master, ph)) : null);
      if (box) box = { ...box, x: box.x * offset.sx + offset.dx, y: box.y * offset.sy + offset.dy, width: box.width * offset.sx, height: box.height * offset.sy };
      if (element.localName === 'grpSp') {
        // Grupo: sus hijos usan su propio sistema de medidas (chOff/chExt).
        const xfrm = deep(child(element, 'p', 'grpSpPr'), 'a', 'xfrm');
        const off = child(xfrm, 'a', 'off');
        const ext = child(xfrm, 'a', 'ext');
        const chOff = child(xfrm, 'a', 'chOff');
        const chExt = child(xfrm, 'a', 'chExt');
        if (off && ext && chOff && chExt) {
          const sx = (Number(ext.getAttribute('cx')) / Math.max(1, Number(chExt.getAttribute('cx')))) * offset.sx;
          const sy = (Number(ext.getAttribute('cy')) / Math.max(1, Number(chExt.getAttribute('cy')))) * offset.sy;
          walk(element, {
            sx,
            sy,
            dx: offset.dx + (Number(off.getAttribute('x')) / EMU_PER_PX) * offset.sx - (Number(chOff.getAttribute('x')) / EMU_PER_PX) * sx,
            dy: offset.dy + (Number(off.getAttribute('y')) / EMU_PER_PX) * offset.sy - (Number(chOff.getAttribute('y')) / EMU_PER_PX) * sy,
          });
        } else walk(element, offset);
        continue;
      }
      if (!box) continue;
      const scaled: [number, number, number, number] = [box.x * scale, box.y * scale, box.width * scale, box.height * scale];
      if (element.localName === 'pic') {
        const embed = deep(element, 'a', 'blip')?.getAttributeNS(NS.r, 'embed');
        const target = embed ? rels.get(embed) : undefined;
        if (!target) continue;
        const id = newId();
        images.push({ id, path: target });
        const image: ImageObject = { id: newId(), name: 'Imagen', x: scaled[0], y: scaled[1], width: scaled[2], height: scaled[3], rotation: box.rotation, opacity: 1, locked: false, visible: true, shadow: null, type: 'image', src: `asset:${id}`, fit: 'cover' };
        objects.push(image);
        continue;
      }
      if (element.localName !== 'sp') continue;
      const spPr = child(element, 'p', 'spPr');
      const fill = colorOf(child(spPr, 'a', 'solidFill'), theme);
      const line = child(spPr, 'a', 'ln');
      const stroke = line && !child(line, 'a', 'noFill') ? colorOf(child(line, 'a', 'solidFill'), theme) : null;
      const geometry = deep(spPr, 'a', 'prstGeom')?.getAttribute('prst') ?? 'rect';
      if (fill || stroke) {
        const options = { rotation: box.rotation, ...(stroke ? { stroke, strokeWidth: Math.max(1, (Number(line?.getAttribute('w') ?? 12700) / EMU_PER_PX) * scale) } : {}) };
        const shape = geometry === 'ellipse' ? ellipse(scaled, fill ?? PPTX_DEFAULTS.clear, options) : rect(scaled, fill ?? PPTX_DEFAULTS.clear, { ...options, ...(geometry === 'roundRect' ? { radius: Math.min(scaled[2], scaled[3]) * 0.16 } : {}) });
        objects.push(shape);
      }
      const words = textOf(element, box, theme, scale);
      if (words) objects.push(words);
    }
  };
  walk(tree, { dx: 0, dy: 0, sx: 1, sy: 1 });
  return { objects, background, images };
}

const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' };

/** Abre un .pptx como proyecto de NOXARA (modo Oficina). */
export async function importPptx(file: File, navigate: NavigateFunction): Promise<void> {
  showTask('Abriendo la presentación…', 'Ocultar', endTask);
  try {
    let files: Files;
    try {
      files = unzipSync(new Uint8Array(await file.arrayBuffer()));
    } catch {
      throw new NoxaraError('office-unreadable');
    }
    const presentation = xml(files, 'ppt/presentation.xml');
    if (!presentation) throw new NoxaraError('office-unreadable');
    const size = deep(presentation.documentElement, 'p', 'sldSz');
    const slideWidth = Number(size?.getAttribute('cx') ?? 12192000) / EMU_PER_PX;
    const slideHeight = Number(size?.getAttribute('cy') ?? 6858000) / EMU_PER_PX;
    // Las presentaciones de NOXARA miden 1920 px de ancho: todo se escala a eso.
    const scale = 1920 / slideWidth;
    const rels = relations(files, 'ppt/presentation.xml');
    const order = Array.from(presentation.getElementsByTagNameNS(NS.p, 'sldId')).map((item) => rels.get(item.getAttributeNS(NS.r, 'id') ?? '') ?? '').filter((path) => path !== '' && files[path]);
    if (order.length === 0) throw new NoxaraError('office-unreadable');
    const theme = themeColors(files);
    const pages: Page[] = [];
    const pending = new Map<string, string>();
    for (const [index, path] of order.entries()) {
      updateTask(`Leyendo la diapositiva ${index + 1} de ${order.length}…`);
      const slide = readSlide(files, path, theme, scale, { width: slideWidth, height: slideHeight });
      for (const image of slide.images) pending.set(image.id, image.path);
      pages.push(makePage(`Diapositiva ${index + 1}`, solid(slide.background), slide.objects));
    }
    // Imágenes: se guardan como recursos; las que no se pueden usar (EMF, WMF) se quitan.
    const assets: AssetRecord[] = [];
    const renamed = new Map<string, string>();
    for (const [id, path] of pending) {
      const extension = path.split('.').pop()?.toLowerCase() ?? '';
      const type = IMAGE_TYPES[extension];
      const bytes = files[path];
      if (!type || !bytes) continue;
      try {
        const record = await prepareAsset(new File([bytes as BlobPart], path.split('/').pop() ?? 'imagen', { type }));
        assets.push(record);
        renamed.set(id, record.id);
      } catch {
        // Imagen dañada o de un tipo que no se puede mostrar: se omite.
      }
    }
    for (const page of pages) {
      page.objects = page.objects
        .map((object) => {
          if (object.type !== 'image') return object;
          const id = object.src.replace(/^asset:/, '');
          const real = renamed.get(id);
          return real ? { ...object, src: `asset:${real}` } : null;
        })
        .filter((object): object is DocumentObject => object !== null);
    }
    const name = file.name.replace(/\.pptx$/i, '') || 'Presentación';
    const doc = design({ name, kind: 'presentation', width: 1920, height: Math.round(slideHeight * scale), unit: 'px', dpi: DPI_SCREEN, pages });
    if (assets.length > 0) await mutate(() => addAssets(assets));
    endTask();
    await createAndOpen(doc, navigate, `Presentación abierta: ${pages.length} ${pages.length === 1 ? 'diapositiva' : 'diapositivas'}.`);
  } catch (error) {
    endTask();
    toastError(error);
  }
}

// ---- Guardar como .pptx ----

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

/** Un texto se puede pasar a PowerPoint como cuadro de texto editable (sin curva, degradado ni contorno). */
function editableText(object: DocumentObject): object is TextObject {
  return object.type === 'text' && object.visible && !object.curve && !object.gradient && !object.stroke && !object.animation?.keyframes?.length;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
}

/**
 * Guarda las páginas como .pptx: el diseño de cada página va de fondo (sin sus textos) y los
 * textos van encima como cuadros de texto que se pueden editar en PowerPoint.
 */
export async function exportPptx(doc: NoxaraDocument, pageIndexes: readonly number[]): Promise<boolean> {
  const indexes = pageIndexes.filter((index) => doc.pages[index]);
  if (indexes.length === 0) return false;
  showTask('Preparando la presentación…', 'Ocultar', endTask);
  try {
    const [{ default: PptxGenJS }, { renderPageBlob }] = await Promise.all([import('pptxgenjs'), import('../../editor-engine')]);
    const pptx = new PptxGenJS();
    // Diseños de pantalla: 13.33 pulgadas de ancho (como PowerPoint). Impresos: su medida real.
    const widthIn = doc.unit === 'px' ? 13.333 : doc.width / doc.dpi;
    const heightIn = (widthIn * doc.height) / doc.width;
    pptx.defineLayout({ name: 'NOXARA', width: widthIn, height: heightIn });
    pptx.layout = 'NOXARA';
    pptx.author = 'NOXARA STUDIO';
    pptx.title = doc.name;
    const inch = widthIn / doc.width;
    const scale = Math.min(2, 1920 / doc.width);
    for (const [position, index] of indexes.entries()) {
      updateTask(`Diapositiva ${position + 1} de ${indexes.length}…`);
      const page = doc.pages[index]!;
      const texts = page.objects.filter(editableText);
      const plain: Page = { ...page, objects: page.objects.filter((object) => !texts.includes(object as TextObject)) };
      const blob = await renderPageBlob(doc, plain, loadAsset, { scale, type: 'image/png' });
      const slide = pptx.addSlide();
      slide.background = { data: await blobToDataUrl(blob) };
      for (const item of texts) {
        slide.addText(item.text, {
          x: item.x * inch,
          y: item.y * inch,
          w: item.width * inch,
          h: Math.max(item.height, item.fontSize * item.lineHeight) * inch,
          fontSize: Math.max(1, item.fontSize * inch * 72),
          fontFace: item.fontFamily.replace(/ Variable$/, ''),
          color: item.color.replace('#', '').slice(0, 6),
          bold: item.fontWeight >= 600,
          italic: item.italic,
          underline: item.underline ? { style: 'sng' } : undefined,
          align: item.align,
          valign: 'top',
          rotate: item.rotation,
          margin: 0,
          lineSpacingMultiple: item.lineHeight,
          transparency: Math.round((1 - item.opacity) * 100),
        } as never);
      }
      if (page.notes) slide.addNotes(page.notes);
    }
    updateTask('Guardando el archivo…');
    const data = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
    downloadBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), `${doc.name.trim() || 'Presentación'}.pptx`);
    toastSuccess('Presentación de PowerPoint lista en tus descargas.');
    return true;
  } catch (error) {
    toastError(error);
    return false;
  } finally {
    endTask();
  }
}
