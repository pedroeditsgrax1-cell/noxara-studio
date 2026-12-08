// Imprimir varias por hoja (versión 1.2.2): arma un PDF con las piezas acomodadas, marcas de
// corte, sangrado automático y reversos alineados para imprimir por los dos lados.
import type { NoxaraDocument } from '../../core/document/model';
import { pagePoints } from '../../core/export/plan';
import { PdfWriter, type PdfImage } from '../../core/pdf/write';
import {
  backCells,
  buildSlots,
  chunkSlots,
  layoutSheet,
  mmToPt,
  type BackMode,
  type FlipEdge,
  type SheetLayout,
  type Size,
} from '../../core/print/imposition';
import { t } from '../../i18n/es-MX';
import { toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { downloadBlob } from '../../ui/download';
import { baseName, stopIfCancelled, tracked } from '../export/actions';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export interface PrintSheetOptions {
  sheet: Size;
  /** Páginas del diseño (desde 0) que se imprimen. */
  pages: number[];
  copies: number;
  /** Ancho final de cada pieza en mm; null = tamaño real del diseño. */
  itemWidthMm: number | null;
  marginMm: number;
  /** Versión 1.2.2: margen de abajo (las impresoras suelen cortar ahí). */
  marginBottomMm?: number;
  gapMm: number;
  bleedMm: number;
  marks: boolean;
  backMode: BackMode;
  backPage: number | null;
  flip: FlipEdge;
  /** Puntos por pulgada de las imágenes. */
  dpi: 150 | 300;
}

/** Tamaño final de cada pieza en puntos. */
export function itemSize(doc: NoxaraDocument, widthMm: number | null): Size {
  const real = pagePoints(doc);
  if (widthMm === null || !(widthMm > 0)) return real;
  const width = mmToPt(widthMm);
  return { width, height: (width * real.height) / real.width };
}

export function planSheets(doc: NoxaraDocument, options: PrintSheetOptions): { layout: SheetLayout; sheets: number; pieces: number } {
  const item = itemSize(doc, options.itemWidthMm);
  const layout = layoutSheet({
    sheet: options.sheet,
    item,
    margin: mmToPt(options.marginMm),
    marginBottom: mmToPt(options.marginBottomMm ?? options.marginMm),
    gap: mmToPt(options.gapMm),
    bleed: mmToPt(options.bleedMm),
    marks: options.marks,
  });
  const slots = buildSlots(options.pages, options.copies, options.backMode, options.backPage);
  const sheets = chunkSlots(slots, layout.perSheet).length;
  return { layout, sheets, pieces: slots.length };
}

/**
 * Dibuja una página del diseño con sangrado: estira la orilla de la imagen hacia afuera, para
 * que si el corte se mueve un poco no quede una raya blanca.
 */
async function renderPiece(doc: NoxaraDocument, index: number, item: Size, bleed: number, dpi: number, signal: AbortSignal): Promise<PdfImage> {
  const { renderPageBlob } = await import('../../editor-engine');
  const page = doc.pages[index];
  if (!page) throw new Error('page-missing');
  const width = Math.max(1, Math.round((item.width / 72) * dpi));
  const height = Math.max(1, Math.round((item.height / 72) * dpi));
  const blob = await renderPageBlob(doc, page, loadAsset, { width, height, type: 'image/png', signal });
  stopIfCancelled(signal);
  const bitmap = await createImageBitmap(blob);
  const extra = Math.round((bleed / 72) * dpi);
  const canvas = document.createElement('canvas');
  canvas.width = width + 2 * extra;
  canvas.height = height + 2 * extra;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas');
  context.imageSmoothingEnabled = false;
  context.drawImage(bitmap, 0, 0, width, height, extra, extra, width, height);
  if (extra > 0) {
    const w = bitmap.width;
    const h = bitmap.height;
    // Orillas.
    context.drawImage(bitmap, 0, 0, 1, h, 0, extra, extra, height);
    context.drawImage(bitmap, w - 1, 0, 1, h, extra + width, extra, extra, height);
    context.drawImage(bitmap, 0, 0, w, 1, extra, 0, width, extra);
    context.drawImage(bitmap, 0, h - 1, w, 1, extra, extra + height, width, extra);
    // Esquinas.
    context.drawImage(bitmap, 0, 0, 1, 1, 0, 0, extra, extra);
    context.drawImage(bitmap, w - 1, 0, 1, 1, extra + width, 0, extra, extra);
    context.drawImage(bitmap, 0, h - 1, 1, 1, 0, extra + height, extra, extra);
    context.drawImage(bitmap, w - 1, h - 1, 1, 1, extra + width, extra + height, extra, extra);
  }
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!jpeg) throw new Error('canvas');
  return { kind: 'jpeg', width: canvas.width, height: canvas.height, bytes: new Uint8Array(await jpeg.arrayBuffer()) };
}

/** Arma y descarga el PDF. Las hojas de reverso van intercaladas: frente, reverso, frente… */
export async function exportPrintSheets(doc: NoxaraDocument, options: PrintSheetOptions): Promise<boolean> {
  const { layout } = planSheets(doc, options);
  if (layout.perSheet === 0) return false;
  const slots = buildSlots(options.pages, options.copies, options.backMode, options.backPage);
  const sheets = chunkSlots(slots, layout.perSheet);
  const distinct = [...new Set(slots.flatMap((slot) => (slot.back === null ? [slot.front] : [slot.front, slot.back])))];
  const writer = new PdfWriter();
  const done = await tracked(distinct.length, async ({ signal, report }) => {
    const images = new Map<number, number>();
    for (const [position, index] of distinct.entries()) {
      stopIfCancelled(signal);
      report(position + 1, 0);
      images.set(index, writer.addImage(await renderPiece(doc, index, layout.item, layout.bleed, options.dpi, signal)));
    }
    const backs = backCells(layout, options.flip);
    const place = (image: number, cell: { x: number; y: number }) => ({
      image,
      x: cell.x - layout.bleed,
      y: cell.y - layout.bleed,
      width: layout.item.width + 2 * layout.bleed,
      height: layout.item.height + 2 * layout.bleed,
    });
    for (const sheet of sheets) {
      const fronts = sheet.map((slot, cell) => place(images.get(slot.front) as number, layout.cells[cell] as { x: number; y: number }));
      writer.addSheet(layout.sheet.width, layout.sheet.height, fronts, layout.marks);
      if (sheet.some((slot) => slot.back !== null)) {
        const backSide = sheet.flatMap((slot, cell) =>
          slot.back === null ? [] : [place(images.get(slot.back) as number, backs[cell] as { x: number; y: number })],
        );
        writer.addSheet(layout.sheet.width, layout.sheet.height, backSide);
      }
    }
    const chunks = writer.finish({ title: doc.name, producer: t.brand.name });
    downloadBlob(new Blob(chunks as BlobPart[], { type: 'application/pdf' }), `${baseName(doc)} - para imprimir.pdf`);
  });
  if (done) toastSuccess(`PDF listo: ${writer.pageCount} ${writer.pageCount === 1 ? 'hoja' : 'hojas'} para imprimir.`);
  return done;
}
