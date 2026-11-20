// Cambiar de formato un diseño (mejora, bloque 5). Puro. Se crea una copia adaptada: lo que hacía de
// fondo (cubre casi toda la página) vuelve a cubrir la nueva; lo demás conserva su sitio relativo
// (arriba a la izquierda sigue arriba a la izquierda) con la escala que hace caber la página
// anterior en la nueva, sin deformarse. Nada se sale de la página y, en historias y videos
// verticales, los textos entran en la zona segura si caben.
import { reframePage } from '../video/format';
import { safeZone } from '../video/safe-zone';
import { objectBounds } from './bounds';
import type { DesignKind, DocumentObject, NoxaraDocument, Page } from './model';
import { placeScaled } from './pages';

type Size = { width: number; height: number };

/** Un objeto hace de fondo si cubre al menos este tanto de la página en los dos sentidos. */
export const BACKDROP_COVER = 0.9;
/** Lo que se achica para caber deja este margen. */
const FIT_ROOM = 0.94;

function isBackdrop(object: DocumentObject, page: Size): boolean {
  if ((object.type === 'image' || object.type === 'video') && object.framing) return true;
  const bounds = objectBounds(object);
  return bounds.right - bounds.left >= page.width * BACKDROP_COVER && bounds.bottom - bounds.top >= page.height * BACKDROP_COVER;
}

/** Escala `object` por `k` alrededor de su centro y lo mueve para que su centro quede en (cx, cy). */
function scaledAt(object: DocumentObject, k: number, cx: number, cy: number): DocumentObject {
  const width = object.width * k;
  const height = object.height * k;
  return placeScaled(object, k, cx - width / 2, cy - height / 2);
}

function center(object: DocumentObject): { x: number; y: number } {
  return { x: object.x + object.width / 2, y: object.y + object.height / 2 };
}

/** Deja el objeto dentro de un rectángulo: si no cabe se achica; después se mueve lo justo. */
function keepInside(object: DocumentObject, area: { left: number; top: number; right: number; bottom: number }): DocumentObject {
  let current = object;
  let bounds = objectBounds(current);
  const areaWidth = area.right - area.left;
  const areaHeight = area.bottom - area.top;
  const boundsWidth = bounds.right - bounds.left;
  const boundsHeight = bounds.bottom - bounds.top;
  if (boundsWidth > areaWidth || boundsHeight > areaHeight) {
    const k = Math.min((areaWidth * FIT_ROOM) / boundsWidth, (areaHeight * FIT_ROOM) / boundsHeight);
    const c = center(current);
    current = scaledAt(current, k, c.x, c.y);
    bounds = objectBounds(current);
  }
  const dx = bounds.left < area.left ? area.left - bounds.left : bounds.right > area.right ? area.right - bounds.right : 0;
  const dy = bounds.top < area.top ? area.top - bounds.top : bounds.bottom > area.bottom ? area.bottom - bounds.bottom : 0;
  return dx === 0 && dy === 0 ? current : { ...current, x: current.x + dx, y: current.y + dy };
}

export function adaptPage(page: Page, from: Size, to: Size): Page {
  if (from.width === to.width && from.height === to.height) return page;
  const fit = Math.min(to.width / from.width, to.height / from.height);
  const cover = Math.max(to.width / from.width, to.height / from.height);
  const zone = safeZone(to);
  const whole = { left: 0, top: 0, right: to.width, bottom: to.height };
  const objects = page.objects.map((object) => {
    const c = center(object);
    if (isBackdrop(object, from)) {
      // Escala para cubrir, centrado como estaba respecto al centro de la página.
      return scaledAt(object, cover, to.width / 2 + (c.x - from.width / 2) * cover, to.height / 2 + (c.y - from.height / 2) * cover);
    }
    let next = keepInside(scaledAt(object, fit, (c.x / from.width) * to.width, (c.y / from.height) * to.height), whole);
    if (zone && next.type === 'text') next = keepInside(next, zone);
    return next;
  });
  const guides = page.guides.map((guide) => ({ ...guide, position: Math.round(guide.axis === 'x' ? (guide.position / from.width) * to.width : (guide.position / from.height) * to.height) }));
  return reframePage({ ...page, objects, guides }, to);
}

/** Copia del documento en otro formato (mismos ids: quien la guarde le pone ids nuevos). */
export function adaptDocument(doc: NoxaraDocument, target: { kind: DesignKind; width: number; height: number; unit: NoxaraDocument['unit']; dpi: number; name: string }): NoxaraDocument {
  const to = { width: target.width, height: target.height };
  return {
    ...doc,
    name: target.name,
    kind: target.kind,
    width: target.width,
    height: target.height,
    unit: target.unit,
    dpi: target.dpi,
    pages: doc.pages.map((page) => adaptPage(page, doc, to)),
  };
}
