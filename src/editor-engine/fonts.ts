// Carga las tipografías de unos objetos. Sin ellas el texto se mide y se dibuja mal.
import { cache } from 'fabric';
import type { DocumentObject, TextObject } from '../core/document/model';
import { ensureFamily, type AssetLoader } from '../fonts/registry';
import { cssFont, fontStack } from './geometry';

interface FontRequest {
  model: TextObject;
  sample: string;
}

function requestsFor(models: readonly DocumentObject[]): Map<string, FontRequest> {
  const requests = new Map<string, FontRequest>();
  const collect = (objects: readonly DocumentObject[]) => {
    for (const object of objects) {
      if (object.type === 'group') collect(object.children);
      if (object.type !== 'text') continue;
      const key = fontKey(object);
      const known = requests.get(key);
      // El navegador solo baja los tramos de la fuente que usan estas letras.
      if (known) known.sample += object.text;
      else requests.set(key, { model: object, sample: object.text });
    }
  };
  collect(models);
  return requests;
}

function fontKey(model: TextObject): string {
  return `${model.fontFamily}|${model.fontWeight}|${model.italic}`;
}

/** Claves de fuente de unos objetos: sirve para saber si hace falta cargar algo nuevo. */
export function fontKeys(models: readonly DocumentObject[]): string[] {
  return [...requestsFor(models).keys()];
}

/** Devuelve las familias usadas, ya cargadas y con sus medidas anteriores olvidadas. */
export async function loadFonts(models: readonly DocumentObject[], loadAsset: AssetLoader): Promise<ReadonlySet<string>> {
  const requests = requestsFor(models);
  if (requests.size === 0 || !document.fonts) return new Set();
  await Promise.all(
    [...requests.values()].map(async ({ model, sample }) => {
      await ensureFamily(model.fontFamily, loadAsset);
      await document.fonts.load(cssFont({ ...model, fontSize: 16 }), sample.slice(0, 2000) || 'A').catch(() => undefined);
    }),
  );
  const families = new Set([...requests.values()].map(({ model }) => model.fontFamily));
  for (const family of families) cache.clearFontCache(fontStack(family));
  return families;
}
