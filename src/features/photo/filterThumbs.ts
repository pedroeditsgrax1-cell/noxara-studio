// Miniaturas de los filtros con la foto de verdad (mejora, bloque 5). Se lee la foto una vez a un
// tamaño pequeño y cada filtro se calcula con la misma cadena que el lienzo (`processImage`), uno por
// turno para no trabar la interfaz. Se guardan en memoria por foto, ajustes y filtro.
import { useEffect, useState } from 'react';
import { assetIdFromRef } from '../../core/document/model';
import { FILTER_IDS } from '../../core/photo/filters';
import { processImage, type RGBAImage } from '../../core/photo/pipeline';
import { neutralEdit, type Adjustments } from '../../core/photo/types';
import { getAsset } from '../../storage/assets';

/** Lado de la miniatura (se ve a unos 80 px; el doble para pantallas nítidas). */
export const FILTER_THUMB_SIDE = 112;
const MAX_CACHED = 400;

const sources = new Map<string, Promise<RGBAImage | null>>();
const thumbs = new Map<string, string>();

async function readSource(src: string): Promise<RGBAImage | null> {
  const assetId = assetIdFromRef(src);
  const asset = assetId ? await getAsset(assetId) : undefined;
  if (!asset) return null;
  const url = URL.createObjectURL(asset.blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = FILTER_THUMB_SIDE / Math.max(image.naturalWidth || 1, image.naturalHeight || 1);
    const width = Math.max(1, Math.round((image.naturalWidth || FILTER_THUMB_SIDE) * Math.min(1, scale)));
    const height = Math.max(1, Math.round((image.naturalHeight || FILTER_THUMB_SIDE) * Math.min(1, scale)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height);
    return { width, height, data: data.data };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sourceFor(src: string): Promise<RGBAImage | null> {
  let entry = sources.get(src);
  if (!entry) {
    entry = readSource(src);
    sources.set(src, entry);
  }
  return entry;
}

function toDataUrl(image: RGBAImage): string {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  return canvas.toDataURL('image/png');
}

const nextTurn = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

/**
 * Miniatura de cada filtro (y de «sin filtro») de una foto con sus ajustes actuales. Llegan poco a
 * poco; mientras tanto, el botón muestra solo el nombre.
 */
export function useFilterThumbs(src: string | null, adjust: Adjustments): Map<string, string> {
  const [ready, setReady] = useState<Map<string, string>>(new Map());
  const adjustKey = JSON.stringify(adjust);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    // Los ajustes cambian mucho mientras se arrastra: se espera a que se quede quieto.
    const timer = window.setTimeout(() => {
      void (async () => {
        const source = await sourceFor(src);
        if (!source || !alive) return;
        const found = new Map<string, string>();
        for (const id of [null, ...FILTER_IDS]) {
          const key = `${src}|${adjustKey}|${id ?? 'ninguno'}`;
          let url = thumbs.get(key);
          if (!url) {
            await nextTurn();
            if (!alive) return;
            const edit = { ...neutralEdit(), adjust: JSON.parse(adjustKey) as Adjustments, filter: id ? { id, amount: 100 } : null };
            url = toDataUrl(processImage(source, null, edit));
            if (thumbs.size >= MAX_CACHED) thumbs.delete(thumbs.keys().next().value as string);
            thumbs.set(key, url);
          }
          found.set(id ?? 'ninguno', url);
          // Se muestran por tandas para que se vea el avance sin repintar a cada filtro.
          if (found.size % 5 === 0) setReady(new Map(found));
        }
        if (alive) setReady(found);
      })();
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [src, adjustKey]);
  return ready;
}
