// Escritor mínimo de PDF propio (sin dependencias): una imagen por página, a la medida real de
// la página en puntos. Las imágenes van en JPEG (DCTDecode) o sin pérdida (RGB comprimido con
// zlib, FlateDecode). No guarda nada en memoria dos veces: los bytes de cada imagen se reutilizan
// tal cual como trozos del archivo final.

export type PdfImage =
  | { kind: 'jpeg'; width: number; height: number; bytes: Uint8Array }
  /** `bytes`: píxeles RGB de 8 bits ya comprimidos con zlib. */
  | { kind: 'flate'; width: number; height: number; bytes: Uint8Array };

export interface PdfInfo {
  title: string;
  producer: string;
  /** Fecha de creación; por omisión, ahora. */
  date?: Date;
}

const encoder = new TextEncoder();

/** Número con hasta 3 decimales, sin notación científica. */
export function pdfNumber(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(3).replace(/0+$/, '');
}

/** Texto como cadena hexadecimal UTF-16BE con marca de orden: admite acentos y eñes. */
export function pdfText(text: string): string {
  let hex = 'FEFF';
  for (let index = 0; index < text.length; index += 1) hex += text.charCodeAt(index).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

function pdfDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `(D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z)`;
}

export class PdfWriter {
  private readonly chunks: Uint8Array[] = [];
  private readonly offsets: number[] = [];
  private length = 0;
  private readonly pageIds: number[] = [];
  /** 1 es el catálogo y 2 el árbol de páginas: se escriben al final, cuando se conocen. */
  private nextId = 3;

  constructor() {
    // El segundo renglón con bytes altos avisa a los programas de que el archivo es binario.
    this.push(encoder.encode('%PDF-1.4\n%'));
    this.push(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  }

  private push(bytes: Uint8Array): void {
    this.chunks.push(bytes);
    this.length += bytes.length;
  }

  private text(value: string): void {
    this.push(encoder.encode(value));
  }

  private object(id: number, body: string, stream?: Uint8Array): void {
    this.offsets[id] = this.length;
    if (!stream) {
      this.text(`${id} 0 obj\n${body}\nendobj\n`);
      return;
    }
    this.text(`${id} 0 obj\n${body}\nstream\n`);
    this.push(stream);
    this.text('\nendstream\nendobj\n');
  }

  get pageCount(): number {
    return this.pageIds.length;
  }

  /** Añade una página de `width` × `height` puntos con la imagen a página completa. */
  addPage(width: number, height: number, image: PdfImage): void {
    if (!(width > 0 && height > 0 && image.width > 0 && image.height > 0)) throw new Error('Medidas de página no válidas');
    const imageId = this.nextId;
    const contentId = imageId + 1;
    const pageId = imageId + 2;
    this.nextId += 3;
    const filter = image.kind === 'jpeg' ? '/DCTDecode' : '/FlateDecode';
    this.object(
      imageId,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ${filter} /Length ${image.bytes.length} >>`,
      image.bytes,
    );
    const content = encoder.encode(`q ${pdfNumber(width)} 0 0 ${pdfNumber(height)} 0 0 cm /Im0 Do Q`);
    this.object(contentId, `<< /Length ${content.length} >>`, content);
    this.object(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfNumber(width)} ${pdfNumber(height)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${contentId} 0 R >>`,
    );
    this.pageIds.push(pageId);
  }

  /**
   * Versión 1.2.2 (varias por hoja): guarda una imagen una sola vez y devuelve su número, para
   * usarla en varias hojas sin repetir sus bytes.
   */
  addImage(image: PdfImage): number {
    if (!(image.width > 0 && image.height > 0)) throw new Error('Medidas de imagen no válidas');
    const id = this.nextId++;
    const filter = image.kind === 'jpeg' ? '/DCTDecode' : '/FlateDecode';
    this.object(
      id,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ${filter} /Length ${image.bytes.length} >>`,
      image.bytes,
    );
    return id;
  }

  /**
   * Hoja de `width` × `height` puntos con imágenes ya guardadas (`addImage`) y líneas negras
   * finas (marcas de corte). Medidas con el origen ARRIBA a la izquierda, como en el diseño.
   */
  addSheet(
    width: number,
    height: number,
    placements: readonly { image: number; x: number; y: number; width: number; height: number }[],
    lines: readonly { x1: number; y1: number; x2: number; y2: number }[] = [],
    lineWidth = 0.3,
  ): void {
    if (!(width > 0 && height > 0)) throw new Error('Medidas de página no válidas');
    const n = pdfNumber;
    const names = new Map<number, string>();
    let content = '';
    for (const place of placements) {
      if (!names.has(place.image)) names.set(place.image, `/Im${names.size}`);
      content += `q ${n(place.width)} 0 0 ${n(place.height)} ${n(place.x)} ${n(height - place.y - place.height)} cm ${names.get(place.image)} Do Q\n`;
    }
    if (lines.length > 0) {
      content += `q 0 G ${n(lineWidth)} w\n`;
      for (const line of lines) content += `${n(line.x1)} ${n(height - line.y1)} m ${n(line.x2)} ${n(height - line.y2)} l S\n`;
      content += 'Q\n';
    }
    const contentId = this.nextId++;
    const pageId = this.nextId++;
    const bytes = encoder.encode(content);
    this.object(contentId, `<< /Length ${bytes.length} >>`, bytes);
    const xobjects = [...names].map(([id, name]) => `${name} ${id} 0 R`).join(' ');
    this.object(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(width)} ${n(height)}] /Resources << /XObject << ${xobjects} >> /ProcSet [/PDF /ImageC] >> /Contents ${contentId} 0 R >>`,
    );
    this.pageIds.push(pageId);
  }

  /** Cierra el archivo y devuelve sus trozos, listos para un `Blob`. */
  finish(info: PdfInfo): Uint8Array[] {
    if (this.pageIds.length === 0) throw new Error('Un PDF necesita al menos una página');
    const infoId = this.nextId;
    this.object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    this.object(2, `<< /Type /Pages /Kids [${this.pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${this.pageIds.length} >>`);
    const date = pdfDate(info.date ?? new Date());
    this.object(infoId, `<< /Title ${pdfText(info.title)} /Producer ${pdfText(info.producer)} /CreationDate ${date} >>`);
    const size = infoId + 1;
    const start = this.length;
    let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
    for (let id = 1; id < size; id += 1) xref += `${String(this.offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
    this.text(`${xref}trailer\n<< /Size ${size} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return this.chunks;
  }
}

/** Píxeles RGBA de un lienzo a RGB, para comprimirlos sin pérdida. El fondo ya es opaco. */
export function rgbaToRgb(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const rgb = new Uint8Array((rgba.length / 4) * 3);
  for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {
    rgb[target] = rgba[source] as number;
    rgb[target + 1] = rgba[source + 1] as number;
    rgb[target + 2] = rgba[source + 2] as number;
  }
  return rgb;
}
