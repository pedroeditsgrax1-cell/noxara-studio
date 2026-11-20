// Reemplazar la imagen de una foto (mejora, bloque 5). Puro.
import { FULL_CROP, effectiveEdit, type PhotoEdit } from './types';

/**
 * Lo que se conserva al poner otra imagen en el mismo sitio: luz, color, filtro, giros y volteos.
 * El recorte, la perspectiva, la máscara, los objetos eliminados y lo borrado eran de la foto
 * anterior (sus píxeles) y no tienen sentido en la nueva.
 */
export function editForReplacement(edit: PhotoEdit | null | undefined): PhotoEdit | null {
  if (!edit) return null;
  const kept: PhotoEdit = { ...edit, crop: { ...FULL_CROP }, aspect: 'free', perspective: null, mask: null, retouch: null, erase: null };
  return effectiveEdit(kept) ? kept : null;
}
