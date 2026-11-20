// Kit de marca guardado en el navegador (mejora, bloque 5): una entrada del almacén `settings`.
// No forma parte de ningún proyecto ni viaja en el .noxara.
import { parseBrandKit, type BrandKit } from '../core/brand/kit';
import { runTx } from './db';

export const BRAND_KEY = 'brandKit';

export async function loadBrandKit(): Promise<BrandKit> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(BRAND_KEY));
  return parseBrandKit(record?.value);
}

export async function saveBrandKit(kit: BrandKit): Promise<void> {
  await runTx(['settings'], 'readwrite', (tx) => tx.objectStore('settings').put({ key: BRAND_KEY, value: kit }));
}
