// Qué edición de la Etapa 4 sobrevive al cambiar la foto por su versión ampliada (o recortada).
// - Lo eliminado (Etapa 5) ya va dentro de la imagen ampliada: el parche se quita para no ponerlo dos veces.
// - Luz, color, filtro, giros y volteos se conservan siempre.
// - Recorte, perspectiva y máscara se guardan en fracciones de la foto: siguen en su sitio si la
//   imagen nueva muestra lo mismo (mismo encuadre, aunque se deforme). Si se recortó o se ajustó
//   con relleno, el contenido se movió y se quitan: quedarían desplazados.
// - Con un recorte libre, una imagen suelta ajusta su caja (`boxAfterCrop`): la zona recortada
//   se queda donde estaba en la página y a la misma escala. Marcos y fondos no cambian de forma.
import { rotatePoint, roundCoord } from '../document/bounds';
import type { ImageObject } from '../document/model';
import { contentRect } from '../photo/fit';
import { outputAspect, straightenZoom, turnedSize, type Size } from '../photo/geometry';
import { FULL_CROP, isNeutralEdit, neutralEdit, type PhotoEdit } from '../photo/types';
import type { UpscalePlan } from './plan';

export function carryEdit(edit: PhotoEdit | null | undefined, plan: Pick<UpscalePlan, 'moved'>): PhotoEdit | null {
  if (!edit) return null;
  let next: PhotoEdit = { ...edit, retouch: null };
  // La capa de lo borrado (Borrador) va en fracciones de la foto, como la máscara: sigue si el
  // encuadre no cambia y se quita si el contenido se movió.
  if (plan.moved) next = { ...next, crop: { ...FULL_CROP }, aspect: 'free', perspective: null, mask: null, erase: null };
  return isNeutralEdit(next) && next.aspect === 'free' ? null : next;
}

/** Qué se pierde, para explicarlo antes de aplicar. Lo borrado cuenta como máscara. */
export function carryLosses(edit: PhotoEdit | null | undefined, plan: Pick<UpscalePlan, 'moved'>): { geometry: boolean; mask: boolean } {
  if (!edit || !plan.moved) return { geometry: false, mask: false };
  const geometry = edit.perspective !== null || edit.crop.x !== 0 || edit.crop.y !== 0 || edit.crop.width !== 1 || edit.crop.height !== 1;
  return { geometry, mask: edit.mask !== null || (edit.erase ?? null) !== null };
}

type Box = Pick<ImageObject, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'fit'>;

/**
 * Del punto del original (en fracciones) al punto de lo que se ve de la foto (en fracciones),
 * deshaciendo giros, volteos, enderezado y recorte. `null` con perspectiva (no se invierte).
 */
function sourceToOutput(edit: PhotoEdit, source: Size, u: number, v: number): [number, number] | null {
  if (edit.perspective !== null) return null;
  const turns = ((edit.quarterTurns % 4) + 4) % 4;
  const turned = turnedSize(source, turns);
  const sx = u * source.width;
  const sy = v * source.height;
  let X: number;
  let Y: number;
  if (turns === 1) [X, Y] = [source.height - sy, sx];
  else if (turns === 2) [X, Y] = [source.width - sx, source.height - sy];
  else if (turns === 3) [X, Y] = [sy, source.width - sx];
  else [X, Y] = [sx, sy];
  if (edit.flipX) X = turned.width - X;
  if (edit.flipY) Y = turned.height - Y;
  if (edit.straighten !== 0) {
    const radians = (edit.straighten * Math.PI) / 180;
    const zoom = straightenZoom(edit.straighten, turned);
    const cx = turned.width / 2;
    const cy = turned.height / 2;
    const dx = (X - cx) * zoom;
    const dy = (Y - cy) * zoom;
    X = Math.cos(radians) * dx - Math.sin(radians) * dy + cx;
    Y = Math.sin(radians) * dx + Math.cos(radians) * dy + cy;
  }
  const a = X / turned.width;
  const b = Y / turned.height;
  return [(a - edit.crop.x) / edit.crop.width, (b - edit.crop.y) / edit.crop.height];
}

/**
 * Caja de una imagen suelta tras aplicar un resultado recortado. Misma escala (píxeles del
 * documento por píxel del original) y la zona recortada en el sitio donde se veía; la caja toma
 * la proporción del resultado, así se ve entero y sin deformar. `crop` en píxeles del original,
 * `size` es el del resultado. Con perspectiva solo se conservan el centro y la escala.
 */
export function boxAfterCrop(box: Box, source: Size, before: PhotoEdit | null, after: PhotoEdit | null, crop: { x: number; y: number; width: number; height: number }, size: Size): Partial<ImageObject> {
  const from = before ?? neutralEdit();
  const to = after ?? neutralEdit();
  const content = contentRect(box, outputAspect(source, from));
  const turnedOld = turnedSize(source, from.quarterTurns);
  const zoomOld = straightenZoom(from.straighten, turnedOld);
  // Documento por píxel del original.
  const scale = (content.width * zoomOld) / (from.crop.width * turnedOld.width);
  const cropTurned = turnedSize({ width: crop.width, height: crop.height }, to.quarterTurns);
  const zoomNew = straightenZoom(to.straighten, turnedSize(size, to.quarterTurns));
  const width = (cropTurned.width / zoomNew) * scale;
  const outTurned = turnedSize(size, to.quarterTurns);
  const height = width / (outTurned.width / outTurned.height);
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const mapped = sourceToOutput(from, source, (crop.x + crop.width / 2) / source.width, (crop.y + crop.height / 2) / source.height);
  const offsetX = mapped ? (mapped[0] - 0.5) * content.width : 0;
  const offsetY = mapped ? (mapped[1] - 0.5) * content.height : 0;
  const moved = rotatePoint({ x: center.x + offsetX, y: center.y + offsetY }, center, box.rotation);
  const w = Math.max(1, roundCoord(width));
  const h = Math.max(1, roundCoord(height));
  return { x: roundCoord(moved.x - w / 2), y: roundCoord(moved.y - h / 2), width: w, height: h };
}
