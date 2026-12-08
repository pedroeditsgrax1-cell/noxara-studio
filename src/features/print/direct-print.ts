// Botón «Imprimir» (versión 1.2.2): manda el diseño directo a la impresora, sin exportar un PDF
// antes. Cada página se dibuja a 300 ppp y se imprime a su tamaño real (sin márgenes ni escalas).
import type { NoxaraDocument } from '../../core/document/model';
import { rasterPlan, scaleForResolution } from '../../core/export/plan';
import { getAsset } from '../../storage/assets';
import { stopIfCancelled, tracked } from '../export/actions';
import { pageMillimeters, printMarkup } from '../../core/print/print-markup';

const PRINT_PPP = 300;
/** Tiempo máximo para que la ventana de impresión termine antes de limpiar. */
const CLEANUP_MS = 10 * 60 * 1000;

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export async function printDocument(doc: NoxaraDocument, indices: readonly number[] = doc.pages.map((_, index) => index)): Promise<boolean> {
  const pages = indices.filter((index) => doc.pages[index]);
  if (pages.length === 0) return false;
  const plan = rasterPlan(doc, scaleForResolution(doc, PRINT_PPP));
  const urls: string[] = [];
  const ok = await tracked(pages.length, async ({ signal, report }) => {
    const { renderPageBlob } = await import('../../editor-engine');
    for (const [position, index] of pages.entries()) {
      stopIfCancelled(signal);
      report(position + 1, 0);
      const blob = await renderPageBlob(doc, doc.pages[index]!, loadAsset, { scale: plan.scale, type: 'image/png', signal, onProgress: (value) => report(position + 1, value) });
      urls.push(URL.createObjectURL(blob));
    }
    stopIfCancelled(signal);
  });
  if (!ok) {
    urls.forEach((url) => URL.revokeObjectURL(url));
    return false;
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', visibility: 'hidden' });
  const cleanup = () => {
    frame.remove();
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
  frame.srcdoc = printMarkup(pageMillimeters(doc), urls, doc.name);
  document.body.append(frame);
  await new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }));
  const view = frame.contentWindow;
  if (!view) {
    cleanup();
    return false;
  }
  await Promise.all([...view.document.images].map((image) => (image.complete ? Promise.resolve() : new Promise((resolve) => image.addEventListener('load', resolve, { once: true })))));
  const timer = window.setTimeout(cleanup, CLEANUP_MS);
  view.addEventListener(
    'afterprint',
    () => {
      window.clearTimeout(timer);
      // Algunos navegadores avisan antes de mandar la hoja: se espera un poco antes de limpiar.
      window.setTimeout(cleanup, 1000);
    },
    { once: true },
  );
  view.focus();
  view.print();
  return true;
}
