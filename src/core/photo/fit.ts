// Caja de una imagen tras cambiar su geometría. Al recortar, lo que queda se queda donde
// estaba en la página; al girar o enderezar, la imagen conserva su centro y su escala.
import { rotatePoint, roundCoord } from '../document/bounds';
import type { ImageObject } from '../document/model';
import { outputAspect, turnedSize, type Size } from './geometry';
import { neutralEdit, type PhotoEdit } from './types';

type Box = Pick<ImageObject, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'fit'>;

function sameExceptCrop(a: PhotoEdit, b: PhotoEdit): boolean {
  return (
    a.quarterTurns === b.quarterTurns &&
    a.straighten === b.straighten &&
    a.flipX === b.flipX &&
    a.flipY === b.flipY &&
    JSON.stringify(a.perspective) === JSON.stringify(b.perspective)
  );
}

/** Parte de la caja que ocupa la imagen, centrada en la caja. */
export function contentRect(box: Box, aspect: number): Size {
  const boxAspect = box.width / box.height;
  const wider = aspect > boxAspect;
  const cover = box.fit === 'cover';
  if (wider !== cover) return { width: box.width, height: box.width / aspect };
  return { width: box.height * aspect, height: box.height };
}

/** Nueva caja, o `null` si no hace falta tocarla. `source` puede estar reducido: solo importa la proporción. */
export function fitImageBox(box: Box, source: Size, before: PhotoEdit | null, after: PhotoEdit | null): Partial<ImageObject> | null {
  const from = before ?? neutralEdit();
  const to = after ?? neutralEdit();
  const oldAspect = outputAspect(source, from);
  const newAspect = outputAspect(source, to);
  const content = contentRect(box, oldAspect);
  let width: number;
  let height: number;
  let offsetX = 0;
  let offsetY = 0;
  if (sameExceptCrop(from, to)) {
    const c0 = from.crop;
    const c1 = to.crop;
    if (JSON.stringify(c0) === JSON.stringify(c1)) return null;
    width = (c1.width / c0.width) * content.width;
    height = (c1.height / c0.height) * content.height;
    // Centro del recorte nuevo respecto al centro del contenido anterior, sin girar.
    offsetX = ((c1.x + c1.width / 2 - (c0.x + c0.width / 2)) / c0.width) * content.width;
    offsetY = ((c1.y + c1.height / 2 - (c0.y + c0.height / 2)) / c0.height) * content.height;
  } else {
    // Misma escala: píxeles del documento por píxel del original.
    const turnedOld = turnedSize(source, from.quarterTurns);
    const scale = content.width / (from.crop.width * turnedOld.width);
    const turnedNew = turnedSize(source, to.quarterTurns);
    width = to.crop.width * turnedNew.width * scale;
    height = to.crop.height * turnedNew.height * scale;
    if (Math.abs(width / height - newAspect) > 1e-6) height = width / newAspect;
  }
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const moved = rotatePoint({ x: center.x + offsetX, y: center.y + offsetY }, center, box.rotation);
  const w = Math.max(1, roundCoord(width));
  const h = Math.max(1, roundCoord(height));
  return { x: roundCoord(moved.x - w / 2), y: roundCoord(moved.y - h / 2), width: w, height: h };
}
