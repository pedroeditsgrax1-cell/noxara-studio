// Operaciones puras sobre las páginas de un documento (Etapa 8). Cada una devuelve un documento
// nuevo, o el mismo si no cambió nada, y conserva las páginas que no toca: así el lienzo y las
// miniaturas solo se rehacen donde hace falta.
import { newId } from '../ids';
import { roundCoord } from './bounds';
import { scaleContent } from './groups';
import type { DocumentObject, NoxaraDocument, Page, PageBackground, PageNumberFormat, PageTransition, Shadow } from './model';
import { withNewIds } from './tree';

interface Size {
  width: number;
  height: number;
}

/** Texto de una numeración automática. */
export function pageNumberText(format: PageNumberFormat, number: number, total: number): string {
  return format === 'of-total' ? `${number} / ${total}` : String(number);
}

function renumberObjects(objects: DocumentObject[], number: number, total: number): DocumentObject[] {
  let changed = false;
  const next = objects.map((object) => {
    if (object.type === 'text' && object.pageNumber) {
      const text = pageNumberText(object.pageNumber, number, total);
      if (text === object.text) return object;
      changed = true;
      return { ...object, text };
    }
    if (object.type === 'group') {
      const children = renumberObjects(object.children, number, total);
      if (children === object.children) return object;
      changed = true;
      return { ...object, children };
    }
    return object;
  });
  return changed ? next : objects;
}

/** Escribe en cada texto numerado el número de su página. Lo que no cambia se conserva. */
export function renumberPages(doc: NoxaraDocument): NoxaraDocument {
  const total = doc.pages.length;
  let changed = false;
  const pages = doc.pages.map((page, index) => {
    const objects = renumberObjects(page.objects, index + 1, total);
    if (objects === page.objects) return page;
    changed = true;
    return { ...page, objects };
  });
  return changed ? { ...doc, pages } : doc;
}

function withPages(doc: NoxaraDocument, pages: Page[]): NoxaraDocument {
  return renumberPages({ ...doc, pages });
}

/** Copia profunda de una página con ids nuevos (página, objetos y guías). */
export function clonePage(page: Page, name = page.name): Page {
  const copy = structuredClone(page);
  return {
    ...copy,
    id: newId(),
    name,
    objects: copy.objects.map(withNewIds),
    guides: copy.guides.map((guide) => ({ ...guide, id: newId() })),
  };
}

function indexOf(doc: NoxaraDocument, pageId: string): number {
  return doc.pages.findIndex((page) => page.id === pageId);
}

/** Inserta páginas en la posición indicada (al final si se pasa de largo). */
export function insertPages(doc: NoxaraDocument, pages: readonly Page[], index: number): NoxaraDocument {
  if (pages.length === 0) return doc;
  const at = Math.max(0, Math.min(doc.pages.length, index));
  return withPages(doc, [...doc.pages.slice(0, at), ...pages, ...doc.pages.slice(at)]);
}

/** Inserta páginas justo después de otra. */
export function insertPagesAfter(doc: NoxaraDocument, afterId: string | null, pages: readonly Page[]): NoxaraDocument {
  const index = afterId === null ? doc.pages.length - 1 : indexOf(doc, afterId);
  return insertPages(doc, pages, index < 0 ? doc.pages.length : index + 1);
}

/** Copia de una página justo detrás de ella. Devuelve también el id de la copia. */
export function duplicatePage(doc: NoxaraDocument, pageId: string, name: (original: string) => string): { doc: NoxaraDocument; pageId: string } | null {
  const index = indexOf(doc, pageId);
  const original = doc.pages[index];
  if (!original) return null;
  const copy = clonePage(original, name(original.name));
  return { doc: insertPages(doc, [copy], index + 1), pageId: copy.id };
}

/**
 * Quita una página. Nunca deja el documento sin páginas. Devuelve la página que pasa a verse:
 * la siguiente, o la anterior si era la última.
 */
export function removePage(doc: NoxaraDocument, pageId: string): { doc: NoxaraDocument; pageId: string } | null {
  const index = indexOf(doc, pageId);
  if (index < 0 || doc.pages.length <= 1) return null;
  const pages = doc.pages.filter((page) => page.id !== pageId);
  const neighbour = pages[Math.min(index, pages.length - 1)] as Page;
  return { doc: withPages(doc, pages), pageId: neighbour.id };
}

/** Lleva una página a otra posición (0 es la primera). */
export function movePage(doc: NoxaraDocument, pageId: string, toIndex: number): NoxaraDocument {
  const from = indexOf(doc, pageId);
  const page = doc.pages[from];
  if (!page) return doc;
  const target = Math.max(0, Math.min(doc.pages.length - 1, Math.round(toIndex)));
  if (target === from) return doc;
  const pages = doc.pages.filter((item) => item.id !== pageId);
  pages.splice(target, 0, page);
  return withPages(doc, pages);
}

/** Cambia campos de una página. Un nombre vacío no se acepta. */
export function patchPage(doc: NoxaraDocument, pageId: string, patch: Partial<Pick<Page, 'name' | 'background' | 'transition' | 'notes'>>): NoxaraDocument {
  const index = indexOf(doc, pageId);
  const page = doc.pages[index];
  if (!page) return doc;
  if (patch.name !== undefined && patch.name.trim() === '') return doc;
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (keys.every((key) => page[key] === patch[key])) return doc;
  const pages = [...doc.pages];
  pages[index] = { ...page, ...patch };
  return { ...doc, pages };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** El mismo fondo en todas las páginas (cada una con su copia). */
export function applyBackgroundToAll(doc: NoxaraDocument, background: PageBackground): NoxaraDocument {
  if (doc.pages.every((page) => sameJson(page.background, background))) return doc;
  return { ...doc, pages: doc.pages.map((page) => (sameJson(page.background, background) ? page : { ...page, background: structuredClone(background) })) };
}

/** La misma transición en todas las páginas. */
export function applyTransitionToAll(doc: NoxaraDocument, transition: PageTransition): NoxaraDocument {
  if (doc.pages.every((page) => sameJson(page.transition, transition))) return doc;
  return { ...doc, pages: doc.pages.map((page) => (sameJson(page.transition, transition) ? page : { ...page, transition: { ...transition } })) };
}

function scaledShadow(shadow: Shadow | null, scale: number): Shadow | null {
  return shadow ? { ...shadow, blur: roundCoord(shadow.blur * scale), offsetX: roundCoord(shadow.offsetX * scale), offsetY: roundCoord(shadow.offsetY * scale) } : null;
}

function strokeOf(object: DocumentObject, scale: number): Partial<DocumentObject> {
  if (object.type === 'text' || object.type === 'image' || object.type === 'video' || object.type === 'vector' || object.type === 'group') return {};
  return { strokeWidth: roundCoord(object.strokeWidth * scale) } as Partial<DocumentObject>;
}

/**
 * Un objeto escalado por igual (letra, contornos, sombras y recorridos incluidos) con su esquina en
 * (x, y). Lo usa «cambiar de formato» (mejora, bloque 5).
 */
export function placeScaled(object: DocumentObject, scale: number, x: number, y: number): DocumentObject {
  const content = scaleContent(object, scale, scale);
  return {
    ...content,
    x: roundCoord(x),
    y: roundCoord(y),
    width: roundCoord(object.width * scale),
    height: roundCoord(object.height * scale),
    ...(object.type === 'text' ? {} : { shadow: scaledShadow(object.shadow, scale) }),
    ...strokeOf(object, scale),
    ...(object.animation
      ? { animation: { ...object.animation, keyframes: object.animation.keyframes.map((frame) => ({ ...frame, dx: roundCoord(frame.dx * scale), dy: roundCoord(frame.dy * scale) })) } }
      : {}),
  } as DocumentObject;
}

/**
 * Adapta una página hecha para otro tamaño: todo se escala por igual y queda centrado, sin
 * deformarse (como «ver completa»). Los fondos llenan la página nueva por sí solos.
 */
export function fitPageToSize(page: Page, from: Size, to: Size): Page {
  if (from.width === to.width && from.height === to.height) return page;
  const scale = Math.min(to.width / from.width, to.height / from.height);
  const offsetX = (to.width - from.width * scale) / 2;
  const offsetY = (to.height - from.height * scale) / 2;
  const objects = page.objects.map((object) => {
    const content = scaleContent(object, scale, scale);
    return {
      ...content,
      x: roundCoord(offsetX + object.x * scale),
      y: roundCoord(offsetY + object.y * scale),
      width: roundCoord(object.width * scale),
      height: roundCoord(object.height * scale),
      ...(object.type === 'text' ? {} : { shadow: scaledShadow(object.shadow, scale) }),
      ...strokeOf(object, scale),
      // Los recorridos de los fotogramas clave son píxeles: se escalan con todo lo demás.
      ...(object.animation
        ? { animation: { ...object.animation, keyframes: object.animation.keyframes.map((frame) => ({ ...frame, dx: roundCoord(frame.dx * scale), dy: roundCoord(frame.dy * scale) })) } }
        : {}),
    } as DocumentObject;
  });
  const guides = page.guides.map((guide) => ({
    ...guide,
    position: roundCoord(guide.axis === 'x' ? offsetX + guide.position * scale : offsetY + guide.position * scale),
  }));
  return { ...page, objects, guides };
}
