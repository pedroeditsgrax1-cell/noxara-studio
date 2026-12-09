// Archivos de Word (.docx) para el documento de texto (versión 1.2.3). Para leer se usa mammoth
// (BSD-2) y para guardar, docx (MIT); los dos se descargan solo al abrir un documento. Se
// conservan títulos, párrafos, negritas, cursivas, subrayado, tachado, colores, resaltado,
// tamaños, alineación, listas, tablas, imágenes y saltos de página. Lo demás (comentarios,
// control de cambios, encabezados complejos) no se conserva.

import { hexColor } from '../../core/office/colors';

/** Papel del documento: carta con márgenes de 2.5 cm, como Word en México. */
export const PAGE = { widthMm: 215.9, heightMm: 279.4, marginMm: 25 } as const;

/** Lee un .docx y lo convierte en HTML para el editor. */
export async function docxToHtml(bytes: ArrayBuffer): Promise<{ html: string; warnings: string[] }> {
  const mammoth = (await import('mammoth')).default;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: bytes },
    {
      styleMap: ["u => u", "strike => s", "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Título'] => h1:fresh", "p[style-name='Subtítulo'] => h2:fresh"],
      includeDefaultStyleMap: true,
    },
  );
  return { html: result.value || '<p></p>', warnings: result.messages.map((message) => message.message) };
}

type DocxModule = typeof import('docx');
type Child = import('docx').ParagraphChild;
type Block = import('docx').Paragraph | import('docx').Table;

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  size?: number;
  font?: string;
}

const HEADINGS = { H1: 'HEADING_1', H2: 'HEADING_2', H3: 'HEADING_3', H4: 'HEADING_4' } as const;

/** Tamaño CSS → medios puntos de Word. */
function halfPoints(value: string): number | undefined {
  const px = /([\d.]+)px/.exec(value);
  if (px) return Math.round(Number(px[1]) * 0.75 * 2);
  const pt = /([\d.]+)pt/.exec(value);
  if (pt) return Math.round(Number(pt[1]) * 2);
  const named: Record<string, number> = { 'x-small': 16, small: 20, medium: 24, large: 28, 'x-large': 36, 'xx-large': 48 };
  return named[value];
}

/** Tamaños de <font size="1..7"> (los que pone el navegador) en medios puntos. */
const FONT_SIZES = [0, 16, 20, 24, 28, 36, 48, 72];

function styleOf(element: HTMLElement, inherited: RunStyle): RunStyle {
  const style: RunStyle = { ...inherited };
  const tag = element.tagName;
  if (tag === 'B' || tag === 'STRONG') style.bold = true;
  if (tag === 'I' || tag === 'EM') style.italics = true;
  if (tag === 'U') style.underline = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') style.strike = true;
  if (tag === 'FONT') {
    const color = hexColor(element.getAttribute('color'));
    if (color) style.color = color;
    const size = Number(element.getAttribute('size'));
    if (size >= 1 && size <= 7) style.size = FONT_SIZES[size];
    const face = element.getAttribute('face');
    if (face) style.font = face.split(',')[0]!.replace(/["']/g, '').trim();
  }
  const css = element.style;
  if (css) {
    if (css.fontWeight === 'bold' || Number(css.fontWeight) >= 600) style.bold = true;
    if (css.fontStyle === 'italic') style.italics = true;
    if (css.textDecorationLine?.includes('underline') || css.textDecoration?.includes('underline')) style.underline = true;
    if (css.textDecorationLine?.includes('line-through') || css.textDecoration?.includes('line-through')) style.strike = true;
    const color = hexColor(css.color);
    if (color) style.color = color;
    const background = hexColor(css.backgroundColor);
    if (background) style.highlight = background;
    if (css.fontSize) style.size = halfPoints(css.fontSize) ?? style.size;
    if (css.fontFamily) style.font = css.fontFamily.split(',')[0]!.replace(/["']/g, '').trim();
  }
  return style;
}

function alignmentOf(element: HTMLElement, docx: DocxModule) {
  const align = element.style?.textAlign || element.getAttribute('align') || '';
  if (align === 'center') return docx.AlignmentType.CENTER;
  if (align === 'right') return docx.AlignmentType.RIGHT;
  if (align === 'justify') return docx.AlignmentType.JUSTIFIED;
  return undefined;
}

function dataUrlBytes(src: string): { bytes: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp' } | null {
  const match = /^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/i.exec(src);
  if (!match) return null;
  const binary = atob(match[2]!);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const kind = match[1]!.toLowerCase();
  return { bytes, type: kind === 'jpeg' || kind === 'jpg' ? 'jpg' : (kind as 'png' | 'gif' | 'bmp') };
}

/** Ancho útil de la hoja en píxeles (para que las imágenes no se salgan). */
const MAX_IMAGE_WIDTH = Math.round(((PAGE.widthMm - PAGE.marginMm * 2) / 25.4) * 96);

function runs(node: Node, inherited: RunStyle, docx: DocxModule, out: Child[]): void {
  if (node.nodeType === 3) {
    const text = (node.textContent ?? '').replace(/\s+/g, ' ');
    if (text === '') return;
    out.push(
      new docx.TextRun({
        text,
        ...(inherited.bold ? { bold: true } : {}),
        ...(inherited.italics ? { italics: true } : {}),
        ...(inherited.underline ? { underline: {} } : {}),
        ...(inherited.strike ? { strike: true } : {}),
        ...(inherited.color ? { color: inherited.color } : {}),
        ...(inherited.highlight ? { shading: { type: docx.ShadingType.CLEAR, fill: inherited.highlight, color: 'auto' } } : {}),
        ...(inherited.size ? { size: inherited.size } : {}),
        ...(inherited.font ? { font: inherited.font } : {}),
      }),
    );
    return;
  }
  if (node.nodeType !== 1) return;
  const element = node as HTMLElement;
  if (element.tagName === 'BR') {
    out.push(new docx.TextRun({ text: '', break: 1 }));
    return;
  }
  if (element.tagName === 'IMG') {
    const data = dataUrlBytes((element as HTMLImageElement).src || element.getAttribute('src') || '');
    if (!data) return;
    const naturalWidth = Number(element.getAttribute('width')) || (element as HTMLImageElement).naturalWidth || 300;
    const naturalHeight = Number(element.getAttribute('height')) || (element as HTMLImageElement).naturalHeight || 200;
    const scale = Math.min(1, MAX_IMAGE_WIDTH / naturalWidth);
    out.push(
      new docx.ImageRun({
        type: data.type,
        data: data.bytes,
        transformation: { width: Math.round(naturalWidth * scale), height: Math.round(naturalHeight * scale) },
      } as import('docx').IImageOptions),
    );
    return;
  }
  const style = styleOf(element, inherited);
  for (const child of Array.from(element.childNodes)) runs(child, style, docx, out);
}

function paragraph(element: HTMLElement, docx: DocxModule, extra: Partial<import('docx').IParagraphOptions> = {}): import('docx').Paragraph {
  const children: Child[] = [];
  for (const child of Array.from(element.childNodes)) runs(child, {}, docx, children);
  const heading = HEADINGS[element.tagName as keyof typeof HEADINGS];
  const alignment = alignmentOf(element, docx);
  const pageBreak = element.getAttribute('data-salto') !== null;
  return new docx.Paragraph({
    children,
    ...(heading ? { heading: docx.HeadingLevel[heading] } : {}),
    ...(alignment ? { alignment } : {}),
    ...(pageBreak ? { pageBreakBefore: true } : {}),
    ...extra,
  });
}

function table(element: HTMLTableElement, docx: DocxModule): import('docx').Table {
  const rows = Array.from(element.rows).map(
    (row) =>
      new docx.TableRow({
        children: Array.from(row.cells).map((cell) => {
          const blocks = blocksOf(cell, docx, 0);
          const fill = hexColor((cell as HTMLElement).style?.backgroundColor);
          return new docx.TableCell({
            children: blocks.length > 0 ? blocks : [new docx.Paragraph('')],
            ...(cell.colSpan > 1 ? { columnSpan: cell.colSpan } : {}),
            ...(cell.rowSpan > 1 ? { rowSpan: cell.rowSpan } : {}),
            ...(fill ? { shading: { type: docx.ShadingType.CLEAR, fill, color: 'auto' } } : {}),
          });
        }),
      }),
  );
  return new docx.Table({ rows, width: { size: 100, type: docx.WidthType.PERCENTAGE } });
}

const INLINE = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SPAN', 'FONT', 'A', 'IMG', 'BR', 'SUB', 'SUP', 'MARK', 'CODE']);

/** Bloques de Word (párrafos y tablas) de un contenedor de HTML. */
function blocksOf(container: Node, docx: DocxModule, listLevel: number): Block[] {
  const blocks: Block[] = [];
  let loose: Node[] = [];
  const flushLoose = () => {
    if (loose.length === 0) return;
    const holder = (container.ownerDocument ?? document).createElement('p');
    for (const node of loose) holder.appendChild(node.cloneNode(true));
    if ((holder.textContent ?? '').trim() !== '' || holder.querySelector('img')) blocks.push(paragraph(holder, docx));
    loose = [];
  };
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === 3 || (node.nodeType === 1 && INLINE.has((node as HTMLElement).tagName))) {
      loose.push(node);
      continue;
    }
    flushLoose();
    if (node.nodeType !== 1) continue;
    const element = node as HTMLElement;
    switch (element.tagName) {
      case 'P':
      case 'H1':
      case 'H2':
      case 'H3':
      case 'H4':
      case 'BLOCKQUOTE':
      case 'PRE':
        blocks.push(paragraph(element, docx));
        break;
      case 'DIV':
        if (element.getAttribute('data-salto') !== null) blocks.push(new docx.Paragraph({ children: [new docx.PageBreak()] }));
        else if (Array.from(element.children).some((child) => !INLINE.has(child.tagName))) blocks.push(...blocksOf(element, docx, listLevel));
        else blocks.push(paragraph(element, docx));
        break;
      case 'UL':
      case 'OL':
        for (const item of Array.from(element.children)) {
          if (item.tagName !== 'LI') continue;
          const own = item.cloneNode(true) as HTMLElement;
          const nested = Array.from(own.children).filter((child) => child.tagName === 'UL' || child.tagName === 'OL');
          for (const list of nested) list.remove();
          blocks.push(paragraph(own, docx, element.tagName === 'UL' ? { bullet: { level: Math.min(listLevel, 8) } } : { numbering: { reference: 'numeros', level: Math.min(listLevel, 8) } }));
          for (const list of Array.from(item.children).filter((child) => child.tagName === 'UL' || child.tagName === 'OL')) {
            const wrapper = (container.ownerDocument ?? document).createElement('div');
            wrapper.appendChild(list.cloneNode(true));
            blocks.push(...blocksOf(wrapper, docx, listLevel + 1));
          }
        }
        break;
      case 'TABLE':
        blocks.push(table(element as HTMLTableElement, docx));
        // Word no deja una tabla pegada a otra: va un párrafo vacío entre ellas.
        blocks.push(new docx.Paragraph(''));
        break;
      case 'HR':
        blocks.push(new docx.Paragraph({ border: { bottom: { style: docx.BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } } }));
        break;
      default:
        blocks.push(...blocksOf(element, docx, listLevel));
    }
  }
  flushLoose();
  return blocks;
}

/** Convierte el HTML del editor en un .docx. */
export async function htmlToDocx(html: string): Promise<ArrayBuffer> {
  const docx = await import('docx');
  const holder = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
  const blocks = blocksOf(holder, docx, 0);
  const twips = (mm: number) => Math.round((mm / 25.4) * 1440);
  const document = new docx.Document({
    creator: 'NOXARA STUDIO',
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    numbering: {
      config: [
        {
          reference: 'numeros',
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: docx.LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: docx.AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [
      {
        properties: { page: { size: { width: twips(PAGE.widthMm), height: twips(PAGE.heightMm) }, margin: { top: twips(PAGE.marginMm), bottom: twips(PAGE.marginMm), left: twips(PAGE.marginMm), right: twips(PAGE.marginMm) } } },
        children: blocks.length > 0 ? blocks : [new docx.Paragraph('')],
      },
    ],
  });
  return docx.Packer.toArrayBuffer(document);
}

export function emptyDocx(): Promise<ArrayBuffer> {
  return htmlToDocx('<p></p>');
}

/** Quita lo peligroso del HTML que trae un .docx o el portapapeles (scripts, eventos, enlaces raros). */
export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  for (const element of Array.from(doc.body.querySelectorAll('script, style, iframe, object, embed, link, meta'))) element.remove();
  for (const element of Array.from(doc.body.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on')) element.removeAttribute(attribute.name);
      if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attribute.value)) element.removeAttribute(attribute.name);
      if (name === 'src' && !/^(data:image\/|blob:)/i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
  }
  return doc.body.innerHTML;
}
