// Verbos del Borrador (mejora, bloque 1). Lo borrado es una capa en grises del espacio del
// original (`edit.erase`), como la máscara: cada paso (un trazo, un clic, el fondo con IA) guarda
// una capa nueva como recurso y entra en el documento como un paso de historial. Así Ctrl + Z
// deshace por pasos, viaja en el .noxara y se pinta igual en el lienzo, la miniatura y lo exportado.
import { colorRegion, combineLayer, isEmptyLayer, smartStroke, type Dab } from '../../core/erase/region';
import { assetIdFromRef } from '../../core/document/model';
import { editorMaskSize } from '../../core/matte/size';
import type { RGBAImage } from '../../core/photo/pipeline';
import { eraseOf, retouchOf } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { useEditor } from '../../state/editor/store';
import { setErase, useErase } from '../../state/erase/store';
import { commitEdit, currentTarget, visibleEdit } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { toastErrorText } from '../../state/toasts';
import type { MaskPainter } from '../photo/mask-painter';
import type { PhotoRenderer } from '../photo/renderer';

let renderer: PhotoRenderer | null = null;
let painter: MaskPainter | null = null;
let cache: { key: string; image: RGBAImage } | null = null;
/** Los pasos van de uno en uno: cada uno parte de lo que dejó el anterior. */
let queue: Promise<unknown> = Promise.resolve();

/** El modo foto presta su vista y el lienzo de la capa mientras el Borrador está abierto. */
export function attachEraser(nextRenderer: PhotoRenderer | null, nextPainter: MaskPainter | null): void {
  renderer = nextRenderer;
  painter = nextPainter;
  cache = null;
}

function aspect(): number | null {
  const source = usePhoto.getState().source;
  return source ? source.width / source.height : null;
}

/** Deja el lienzo de la capa con lo borrado que hay ahora en el documento. */
async function readyPainter(): Promise<MaskPainter | null> {
  const ratio = aspect();
  if (!painter || ratio === null) return null;
  await painter.ensure(eraseOf(currentTarget()?.edit)?.src ?? null, ratio);
  return painter;
}

/** La foto como la ve el Borrador (original con lo eliminado), a la medida de la capa. */
async function photoPixels(): Promise<RGBAImage | null> {
  const ratio = aspect();
  const target = currentTarget();
  if (!renderer || ratio === null || !target) return null;
  const size = editorMaskSize(ratio);
  const key = `${target.src}|${retouchOf(target.edit)?.src ?? ''}|${size.width}x${size.height}`;
  if (cache?.key === key) return cache.image;
  const pixels = await renderer.sourcePixels(target.edit ?? visibleEdit(), size.width, size.height);
  const image = { width: pixels.width, height: pixels.height, data: pixels.data };
  cache = { key, image };
  return image;
}

/** Guarda la capa como un paso. Si ya no queda nada borrado, la edición vuelve a no tener capa. */
async function commitLayer(): Promise<void> {
  const projectId = useEditor.getState().projectId;
  if (!painter || !projectId) return;
  const layer = painter.readLayer();
  if (!layer) return;
  const current = visibleEdit();
  if (isEmptyLayer(layer)) {
    if (eraseOf(current)) commitEdit({ ...current, erase: null });
    return;
  }
  const src = await painter.save(projectId, t.erase.assetName);
  commitEdit({ ...visibleEdit(), erase: { src } });
}

function run(busy: 'saving' | 'working', step: () => Promise<void>): Promise<void> {
  const next = queue.then(async () => {
    setErase({ busy, notice: null });
    try {
      await step();
    } catch {
      toastErrorText(t.errors['photo-failed']);
    } finally {
      setErase({ busy: null });
    }
  });
  queue = next;
  return next;
}

/** Tras pintar con el pincel manual (el lienzo de la capa ya tiene el trazo): se guarda. */
export function commitManualStroke(): Promise<void> {
  return run('saving', commitLayer);
}

/** Automático por color: borra (o recupera) la zona de color parecido al punto (fracciones del original). */
export function eraseColorAt(fx: number, fy: number): Promise<void> {
  return run('working', async () => {
    const layerPainter = await readyPainter();
    const image = await photoPixels();
    if (!layerPainter || !image) return;
    const { tolerance, contiguous } = useErase.getState();
    const amount = colorRegion(image, fx * image.width, fy * image.height, tolerance, contiguous);
    const layer = layerPainter.readLayer();
    if (!layer || !combineLayer(layer, amount, false)) {
      setErase({ notice: t.erase.nothingFound });
      return;
    }
    layerPainter.writeLayer(layer);
    setErase({ busy: 'saving' });
    await commitLayer();
  });
}

/** Semiautomático: el trazo (en píxeles de la capa) borra o recupera solo lo parecido a su centro. */
export function eraseSmartStroke(dabs: readonly Dab[]): Promise<void> {
  return run('working', async () => {
    const layerPainter = await readyPainter();
    const image = await photoPixels();
    if (!layerPainter || !image || dabs.length === 0) return;
    const { tolerance, hardness, restore } = useErase.getState();
    const amount = smartStroke(image, dabs, hardness, tolerance);
    const layer = layerPainter.readLayer();
    if (!layer || !combineLayer(layer, amount, restore)) return;
    layerPainter.writeLayer(layer);
    setErase({ busy: 'saving' });
    await commitLayer();
  });
}

/** Automático con IA: suma el fondo que encuentra el modelo a lo ya borrado. */
export function eraseBackground(): Promise<void> {
  return run('working', async () => {
    const { backgroundMaskForEraser } = await import('../matte/actions');
    const mask = await backgroundMaskForEraser();
    const layerPainter = await readyPainter();
    if (!mask || !layerPainter) return;
    const size = layerPainter.size;
    if (!size) return;
    const bitmap = await createImageBitmap(mask.blob);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const rgba = context.getImageData(0, 0, size.width, size.height).data;
    const amount = new Uint8Array(size.width * size.height);
    for (let p = 0; p < amount.length; p += 1) amount[p] = rgba[p * 4] as number;
    const layer = layerPainter.readLayer();
    if (!layer) return;
    combineLayer(layer, amount, false);
    layerPainter.writeLayer(layer);
    setErase({ busy: 'saving' });
    await commitLayer();
    setErase({ notice: t.erase.background });
  });
}

/** Recupera todo lo borrado (un paso que se puede deshacer). */
export function restoreAllErased(): void {
  const current = visibleEdit();
  if (eraseOf(current)) commitEdit({ ...current, erase: null });
}

/** Cuánto hay borrado ahora (0–1), leído de la capa del documento. */
export async function erasedAmount(): Promise<number | null> {
  const target = currentTarget();
  const erased = eraseOf(target?.edit);
  const id = erased ? assetIdFromRef(erased.src) : null;
  if (!id) return 0;
  const layerPainter = await readyPainter();
  const layer = layerPainter?.readLayer();
  if (!layer) return null;
  let sum = 0;
  for (let p = 0; p < layer.length; p += 1) sum += layer[p] as number;
  return sum / (255 * layer.length);
}
