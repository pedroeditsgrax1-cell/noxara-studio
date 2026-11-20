// Títulos animados listos (mejora, bloque 5): se insertan en la página actual en un solo paso.
// Con la línea de tiempo abierta empiezan en el cabezal.
import type { DocumentObject, TextObject } from '../../core/document/model';
import { animatedTitle, type AnimatedTitleId } from '../../core/video/text-presets';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../animation';
import { backgroundIsDark, insertReadyObjects, newObjectBase } from './actions';
import { getEngine } from './session';
import { currentPage, useEditor } from './store';

/** Mide cada texto con el motor y lo recoloca sobre su mismo centro. */
function measuredTexts(objects: DocumentObject[]): DocumentObject[] {
  const engine = getEngine();
  if (!engine) return objects;
  return objects.map((object) => {
    if (object.type !== 'text') return object;
    const height = engine.measureText(object).height;
    return { ...object, height, y: Math.round(object.y + (object.height - height) / 2) } satisfies TextObject;
  });
}

export async function insertAnimatedTitle(id: AnimatedTitleId): Promise<string[]> {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return [];
  const timeline = useAnimation.getState();
  const start = timeline.open ? Math.round(timeline.time) : 0;
  const names = t.redes.titles[id];
  const objects = animatedTitle(id, state.doc, backgroundIsDark(page.background), start, { main: names.main, second: names.second }, (count) =>
    Array.from({ length: count }, (_, index) => newObjectBase(index === 0 && count > 1 && id === 'etiqueta' ? t.redes.titlePlate : names.label)),
  );
  await getEngine()?.prepareFonts(objects);
  const ready = measuredTexts(objects);
  insertReadyObjects(ready);
  return ready.map((object) => object.id);
}
