// Imprime un pedido (u hoja mezclada): por cada producto, sus diseños de varios proyectos en
// hojas carta, con los huecos rellenos si se pidió. Un solo PDF.
import type { NoxaraDocument } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { itemsByProduct, type Order } from '../../core/orders/model';
import { CUT_LINE_COLOR, productById, type Product } from '../../core/orders/products';
import { planMixedSheets, type DesignRef } from '../../core/orders/sheets';
import { PdfWriter, type PdfImage } from '../../core/pdf/write';
import { t } from '../../i18n/es-MX';
import { toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { getDocument } from '../../storage/projects';
import type { BusinessSettings } from '../../storage/orders';
import { downloadBlob } from '../../ui/download';
import { stopIfCancelled, tracked } from '../export/actions';

const DPI = 300;
const loadAsset = async (id: string) => (await getAsset(id))?.blob;
const keyOf = (design: DesignRef) => `${design.projectId}#${design.page}`;

/** La página dibujada para llenar la pieza (recorte al centro), con su línea de corte si es círculo. */
async function renderDesign(doc: NoxaraDocument, pageIndex: number, product: Product, signal: AbortSignal): Promise<PdfImage> {
  const { renderPageBlob } = await import('../../editor-engine');
  const page = doc.pages[pageIndex] ?? doc.pages[0];
  if (!page) throw new NoxaraError('not-found');
  const width = Math.round((product.item.width / 25.4) * DPI);
  const height = Math.round((product.item.height / 25.4) * DPI);
  const scale = Math.max(width / doc.width, height / doc.height);
  const blob = await renderPageBlob(doc, page, loadAsset, { scale, type: 'image/png', signal });
  stopIfCancelled(signal);
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new NoxaraError('export-failed');
  context.fillStyle = 'white';
  context.fillRect(0, 0, width, height);
  const cover = Math.max(width / bitmap.width, height / bitmap.height);
  const drawWidth = bitmap.width * cover;
  const drawHeight = bitmap.height * cover;
  context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  bitmap.close();
  if (product.shape === 'circle') {
    // Línea de corte fina y gris en la orilla del círculo de papel.
    const line = Math.max(2, Math.round(DPI / 150));
    context.strokeStyle = CUT_LINE_COLOR;
    context.lineWidth = line;
    context.beginPath();
    context.arc(width / 2, height / 2, Math.min(width, height) / 2 - line / 2, 0, Math.PI * 2);
    context.stroke();
  }
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!jpeg) throw new NoxaraError('export-failed');
  return { kind: 'jpeg', width, height, bytes: new Uint8Array(await jpeg.arrayBuffer()) };
}

export interface PrintOrderOptions {
  /** Rellenar los huecos de la última hoja con los diseños de stock. */
  fill: boolean;
  /** Marcas de corte (solo piezas cuadradas). */
  marks: boolean;
}

/** Hojas que saldrán por producto (para mostrarlo antes de imprimir). */
export function orderSheetSummary(order: Pick<Order, 'items'>, business: BusinessSettings, options: PrintOrderOptions) {
  return [...itemsByProduct(order.items)].map(([productId, items]) => {
    const product = productById(productId);
    const plan = planMixedSheets(product, items, options.fill ? (business.stock[productId] ?? []) : [], options.marks);
    return { product, sheets: plan.sheets.length, pieces: plan.pieces, empty: plan.empty, perSheet: plan.layout.perSheet, filled: options.fill && (business.stock[productId]?.length ?? 0) > 0 };
  });
}

export async function printOrder(order: Order, business: BusinessSettings, options: PrintOrderOptions, fileName: string): Promise<boolean> {
  const groups = [...itemsByProduct(order.items)].map(([productId, items]) => {
    const product = productById(productId);
    return { product, plan: planMixedSheets(product, items, options.fill ? (business.stock[productId] ?? []) : [], options.marks) };
  });
  const distinct = new Map<string, { product: Product; design: DesignRef }>();
  for (const { product, plan } of groups) {
    for (const piece of plan.sheets.flat()) distinct.set(`${product.id}|${keyOf(piece.design)}`, { product, design: piece.design });
  }
  if (distinct.size === 0) return false;
  const writer = new PdfWriter();
  const done = await tracked(distinct.size, async ({ signal, report }) => {
    const docs = new Map<string, NoxaraDocument>();
    const images = new Map<string, number>();
    let position = 0;
    for (const [key, { product, design }] of distinct) {
      stopIfCancelled(signal);
      report(++position, 0);
      let doc = docs.get(design.projectId);
      if (!doc) {
        doc = await getDocument(design.projectId);
        if (!doc) throw new NoxaraError('not-found');
        docs.set(design.projectId, doc);
      }
      images.set(key, writer.addImage(await renderDesign(doc, design.page, product, signal)));
    }
    for (const { product, plan } of groups) {
      const { layout } = plan;
      for (const sheet of plan.sheets) {
        const placements = sheet.map((piece, cell) => {
          const spot = layout.cells[cell] as { x: number; y: number };
          return { image: images.get(`${product.id}|${keyOf(piece.design)}`) as number, x: spot.x, y: spot.y, width: layout.item.width, height: layout.item.height };
        });
        writer.addSheet(layout.sheet.width, layout.sheet.height, placements, layout.marks);
      }
    }
    const chunks = writer.finish({ title: fileName, producer: t.brand.name });
    downloadBlob(new Blob(chunks as BlobPart[], { type: 'application/pdf' }), `${fileName}.pdf`);
  });
  if (done) toastSuccess(`PDF listo: ${writer.pageCount} ${writer.pageCount === 1 ? 'hoja' : 'hojas'} para imprimir.`);
  return done;
}
