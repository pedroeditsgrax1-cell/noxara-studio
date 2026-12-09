// Dibuja el catálogo: título arriba y una ficha por diseño (como chapa si es pin), con su nombre
// y su precio. Sale un PNG para WhatsApp o Instagram.
import { paintMockup } from '../../core/mockups/compose';
import { CATALOG_DEFAULTS, catalogLayout } from '../../core/orders/catalog';
import type { Product } from '../../core/orders/products';
import { NoxaraError } from '../../core/errors';
import { getAsset } from '../../storage/assets';
import { getDocument } from '../../storage/projects';
import type { ProjectMeta } from '../../storage/types';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export interface CatalogOptions {
  title: string;
  product: Product;
  price: string | null;
  mockup: boolean;
  colors: { background: string; accent: string };
  fonts: { title: string; body: string };
}

async function designBitmap(project: ProjectMeta, size: number): Promise<ImageBitmap> {
  const { renderPageBlob } = await import('../../editor-engine');
  const doc = await getDocument(project.id);
  const page = doc?.pages[0];
  if (!doc || !page) throw new NoxaraError('not-found');
  const scale = size / Math.max(doc.width, doc.height);
  return createImageBitmap(await renderPageBlob(doc, page, loadAsset, { scale, type: 'image/png' }));
}

/** El texto más largo que cabe en `width`, con «…» si hay que cortarlo. */
function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

export async function drawCatalog(projects: readonly ProjectMeta[], options: CatalogOptions): Promise<Blob> {
  const layout = catalogLayout(projects.length);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new NoxaraError('export-failed');
  await document.fonts?.ready;

  ctx.fillStyle = options.colors.background;
  ctx.fillRect(0, 0, layout.width, layout.height);
  // Título y una línea dorada debajo.
  ctx.fillStyle = CATALOG_DEFAULTS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(layout.header * 0.42)}px "${options.fonts.title}", serif`;
  ctx.fillText(fitText(ctx, options.title, layout.width - 2 * layout.padding), layout.width / 2, layout.padding + layout.header * 0.36);
  ctx.fillStyle = options.colors.accent;
  ctx.fillRect(layout.width / 2 - layout.width * 0.08, layout.padding + layout.header * 0.72, layout.width * 0.16, Math.max(3, layout.width * 0.003));

  for (const [index, project] of projects.entries()) {
    const cell = layout.cells[index];
    if (!cell) continue;
    const bitmap = await designBitmap(project, layout.tile * 2);
    const tile = document.createElement('canvas');
    tile.width = layout.tile;
    tile.height = layout.tile;
    const tctx = tile.getContext('2d');
    if (!tctx) throw new NoxaraError('export-failed');
    if (options.mockup && options.product.shape === 'circle') {
      paintMockup(tctx, { image: bitmap, width: bitmap.width, height: bitmap.height }, { kind: 'pin', surface: CATALOG_DEFAULTS.tile, size: layout.tile });
    } else {
      tctx.fillStyle = CATALOG_DEFAULTS.tile;
      tctx.fillRect(0, 0, layout.tile, layout.tile);
      const inner = layout.tile * 0.86;
      const fit = Math.min(inner / bitmap.width, inner / bitmap.height);
      const w = bitmap.width * fit;
      const h = bitmap.height * fit;
      if (options.product.shape === 'circle') {
        tctx.save();
        tctx.beginPath();
        tctx.arc(layout.tile / 2, layout.tile / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
        tctx.clip();
      }
      tctx.drawImage(bitmap, (layout.tile - w) / 2, (layout.tile - h) / 2, w, h);
      if (options.product.shape === 'circle') tctx.restore();
    }
    bitmap.close();
    ctx.drawImage(tile, cell.x, cell.y);
    // Nombre y precio.
    const center = cell.x + layout.tile / 2;
    ctx.fillStyle = CATALOG_DEFAULTS.text;
    ctx.font = `600 ${Math.round(layout.caption * 0.3)}px "${options.fonts.body}", sans-serif`;
    ctx.fillText(fitText(ctx, project.name, layout.tile), center, cell.y + layout.tile + layout.caption * (options.price ? 0.32 : 0.45));
    if (options.price) {
      ctx.fillStyle = options.colors.accent;
      ctx.font = `700 ${Math.round(layout.caption * 0.3)}px "${options.fonts.body}", sans-serif`;
      ctx.fillText(options.price, center, cell.y + layout.tile + layout.caption * 0.72);
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new NoxaraError('export-failed');
  return blob;
}
