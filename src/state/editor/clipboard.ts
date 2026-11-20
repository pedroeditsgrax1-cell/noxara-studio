// Portapapeles interno. Vive en localStorage para que sirva entre proyectos y entre
// pestañas del mismo navegador. Los recursos viajan por referencia: están en la misma base.
import { objectBounds, unionBounds } from '../../core/document/bounds';
import type { DocumentObject } from '../../core/document/model';
import { withNewIds } from '../../core/document/tree';
import { upgradeLooseObjects } from '../../core/document/validate';

const KEY = 'noxara-portapapeles';
export const PASTE_OFFSET = 24;

interface ClipboardData {
  objects: DocumentObject[];
}

let memory: ClipboardData | null = null;

export function writeClipboard(objects: readonly DocumentObject[]): void {
  memory = { objects: [...objects] };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Sin espacio o sin acceso: sigue funcionando dentro de esta pestaña.
  }
}

export function readClipboard(): DocumentObject[] {
  try {
    const text = localStorage.getItem(KEY);
    if (text) return upgradeLooseObjects((JSON.parse(text) as ClipboardData).objects);
  } catch {
    // Texto dañado: se usa la copia en memoria.
  }
  return memory?.objects ?? [];
}

/**
 * Copias con ids nuevos, desplazadas. Si caerían fuera de la página (por venir de un
 * proyecto más grande), se centran para que la persona las vea.
 */
export function prepareCopies(
  objects: readonly DocumentObject[],
  offset: number,
  page: { width: number; height: number },
): DocumentObject[] {
  const copies = objects.map((object) => {
    const copy = withNewIds(object);
    return { ...copy, x: copy.x + offset, y: copy.y + offset };
  });
  const box = unionBounds(copies.map(objectBounds));
  if (!box) return copies;
  const outside = box.right < 0 || box.bottom < 0 || box.left > page.width || box.top > page.height;
  if (!outside) return copies;
  const dx = (page.width - (box.right - box.left)) / 2 - box.left;
  const dy = (page.height - (box.bottom - box.top)) / 2 - box.top;
  return copies.map((copy) => ({ ...copy, x: copy.x + dx, y: copy.y + dy }));
}
