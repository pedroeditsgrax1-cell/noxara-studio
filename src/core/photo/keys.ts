// Claves estables para reconocer una imagen ya procesada: el mismo recurso con la misma
// edición da la misma clave en el lienzo, la miniatura y la exportación.
import { assetIdFromRef } from '../document/model';
import { effectiveEdit, type PhotoEdit } from './types';

/** FNV-1a de 32 bits, en base 36. Suficiente para distinguir ediciones de una misma imagen. */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return (value >>> 0).toString(36);
}

/** Lo que cambia el resultado. La proporción elegida para recortar no lo cambia. */
export function editKey(edit: PhotoEdit): string {
  const { aspect: _aspect, ...rest } = edit;
  void _aspect;
  return hash(JSON.stringify(rest));
}

/** Clave de una imagen tal como se pinta: el id del recurso, más su edición si la tiene. */
export function imageKey(src: string, edit: PhotoEdit | null | undefined): string {
  const assetId = assetIdFromRef(src) ?? src;
  const active = effectiveEdit(edit);
  return active ? `${assetId}~${editKey(active)}` : assetId;
}

/**
 * Lado al que conviene leer el original para que el resultado llegue a `target`: un recorte
 * pequeño necesita más detalle de origen. Nunca pasa de `cap`.
 */
export function sourceSideFor(edit: PhotoEdit | null, target: number, cap: number): number {
  if (!edit) return target;
  const fraction = Math.max(0.05, Math.max(edit.crop.width, edit.crop.height));
  const wanted = target / fraction;
  // Se redondea a escalones para no volver a leer el original por cada ajuste del recorte.
  const step = 512;
  return Math.min(cap, Math.max(target, Math.ceil(wanted / step) * step));
}
