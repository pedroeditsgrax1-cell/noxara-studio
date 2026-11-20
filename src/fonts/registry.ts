// Registra en el navegador las tipografías que hagan falta, una sola vez cada una. Las fuentes
// importadas se leen de IndexedDB y entran con FontFace: nunca hay red ni CSS de por medio.
import { fontAssetIdFrom, fontFamilyFor } from '../core/document/model';
import { catalogFont } from './catalog';

export type AssetLoader = (assetId: string) => Promise<Blob | undefined>;

const pending = new Map<string, Promise<boolean>>();

async function registerAsset(family: string, assetId: string, loadAsset: AssetLoader): Promise<boolean> {
  const blob = await loadAsset(assetId);
  if (!blob) return false;
  return registerFace(family, await blob.arrayBuffer());
}

/** Decodifica la fuente de verdad: un archivo dañado falla aquí, antes de guardarse o usarse. */
async function registerFace(family: string, bytes: ArrayBuffer): Promise<boolean> {
  const face = new FontFace(family, bytes);
  await face.load();
  document.fonts.add(face);
  return true;
}

/** Comprueba que el navegador puede usar estos bytes, sin dejarlos registrados. */
export async function fontDecodes(bytes: Uint8Array): Promise<boolean> {
  try {
    await new FontFace('nx-comprobacion', new Uint8Array(bytes)).load();
    return true;
  } catch {
    return false;
  }
}

/** Devuelve `false` si la familia no se pudo cargar: se dibuja con la de respaldo. */
export function ensureFamily(family: string, loadAsset: AssetLoader): Promise<boolean> {
  const known = pending.get(family);
  if (known) return known;
  const assetId = fontAssetIdFrom(family);
  const work = assetId
    ? registerAsset(family, assetId, loadAsset).catch(() => false)
    : Promise.resolve(catalogFont(family)?.load?.()).then(
        () => true,
        () => false,
      );
  const settled = work.then((ready) => {
    // Un fallo no se recuerda: la fuente puede llegar luego desde otra pestaña.
    if (!ready) pending.delete(family);
    return ready;
  });
  pending.set(family, settled);
  return settled;
}

/** Atajo para una fuente importada: su familia sale del id del recurso. */
export function ensureAssetFont(assetId: string, loadAsset: AssetLoader): Promise<boolean> {
  return ensureFamily(fontFamilyFor(assetId), loadAsset);
}
