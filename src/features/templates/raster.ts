// Miniaturas reales de las plantillas (mejora, bloque 5): la primera página dibujada por el mismo
// motor que el editor y la exportación, con sus tipografías de verdad. Se hacen en segundo plano,
// de una en una, y se guardan en memoria; mientras tanto se ve la miniatura SVG aproximada.
import type { TemplateEntry } from './catalog';

/** Lado mayor de la miniatura: nítida en las tarjetas a doble densidad de pantalla. */
const RASTER_SIDE = 420;

const rasters = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();

/** Cede el turno a la interfaz entre una miniatura y otra. */
const idle = () => new Promise<void>((resolve) => window.setTimeout(resolve, 30));

export function templateRaster(template: TemplateEntry): Promise<string | null> {
  let entry = rasters.get(template.id);
  if (!entry) {
    const work = async () => {
      await idle();
      const { renderPageBlob } = await import('../../editor-engine');
      const doc = template.build();
      const first = doc.pages[0];
      if (!first) return null;
      const blob = await renderPageBlob(doc, first, async () => undefined, { scale: RASTER_SIDE / Math.max(doc.width, doc.height), type: 'image/jpeg', quality: 0.86 });
      return URL.createObjectURL(blob);
    };
    entry = chain.then(work, work).catch(() => null);
    chain = entry;
    rasters.set(template.id, entry);
  }
  return entry;
}
