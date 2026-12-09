// Hoja de impresión directa (versión 1.2.2): pura, se prueba por separado.
import type { NoxaraDocument } from '../document/model';

/** Medida física de la página en milímetros, como la entiende la impresora. */
export function pageMillimeters(doc: Pick<NoxaraDocument, 'width' | 'height' | 'dpi'>): { width: number; height: number } {
  const mm = (px: number) => Math.round((px / doc.dpi) * 25.4 * 100) / 100;
  return { width: mm(doc.width), height: mm(doc.height) };
}

/** HTML que solo contiene las páginas, cada una del tamaño exacto de la hoja. */
export function printMarkup(size: { width: number; height: number }, sources: readonly string[], title: string): string {
  const escape = (value: string) => value.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
  const box = `width:${size.width}mm;height:${size.height}mm`;
  return (
    `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>` +
    `@page{size:${size.width}mm ${size.height}mm;margin:0}html,body{margin:0;padding:0}` +
    `img{display:block;${box};break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}` +
    `</style></head><body>${sources.map((src) => `<img src="${escape(src)}" alt="">`).join('')}</body></html>`
  );
}
