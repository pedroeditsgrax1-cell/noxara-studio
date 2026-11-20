// Dónde va la barra flotante (mejora, bloque 5). Puro: encima del objeto si cabe; si no, debajo; si
// tampoco (el objeto llena el lienzo), en el lado con más sitio, dentro de lo visible.

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BarPlace {
  left: number;
  top: number;
  side: 'above' | 'below' | 'inside';
}

/** Separación entre la barra y el objeto, y margen con el borde del lienzo. */
export const BAR_GAP = 10;
export const BAR_MARGIN = 6;

/** Radio alrededor del asa de giro que la barra deja libre (zona táctil de 32 px y algo de aire). */
export const HANDLE_CLEAR = 24;

/** Caja que la barra no debe tocar alrededor del asa de giro. */
export function handleRect(handle: { x: number; y: number }): ScreenRect {
  return { left: handle.x - HANDLE_CLEAR, top: handle.y - HANDLE_CLEAR, right: handle.x + HANDLE_CLEAR, bottom: handle.y + HANDLE_CLEAR };
}

/**
 * `handle` es dónde está el asa de giro en la pantalla (si se conoce): la barra lo evita, porque si lo
 * tapa no se puede girar con el ratón.
 */
export function placeBar(target: ScreenRect, bar: { width: number; height: number }, stage: { width: number; height: number }, handle?: { x: number; y: number }): BarPlace {
  const maxLeft = Math.max(BAR_MARGIN, stage.width - bar.width - BAR_MARGIN);
  const center = (target.left + target.right) / 2;
  const left = Math.round(Math.min(maxLeft, Math.max(BAR_MARGIN, center - bar.width / 2)));
  const knob = handle ? handleRect(handle) : null;
  // Lo que hay que esquivar: el objeto y, si se sabe, el asa de giro.
  const avoid = knob ? { left: Math.min(target.left, knob.left), top: Math.min(target.top, knob.top), right: Math.max(target.right, knob.right), bottom: Math.max(target.bottom, knob.bottom) } : target;
  const above = avoid.top - BAR_GAP - bar.height;
  if (above >= BAR_MARGIN) return { left, top: Math.round(above), side: 'above' };
  const below = avoid.bottom + BAR_GAP;
  if (below + bar.height <= stage.height - BAR_MARGIN) return { left, top: Math.round(below), side: 'below' };
  // No cabe fuera: se pega al borde con más sitio (arriba o abajo del lienzo), salvo que ahí tape el asa.
  const roomAbove = target.top;
  const roomBelow = stage.height - target.bottom;
  const topEdge = BAR_MARGIN;
  const bottomEdge = Math.max(BAR_MARGIN, stage.height - bar.height - BAR_MARGIN);
  let top = roomAbove >= roomBelow ? topEdge : bottomEdge;
  if (knob) {
    const covers = (y: number) => overlaps({ left, top: y, right: left + bar.width, bottom: y + bar.height }, knob);
    if (covers(top)) {
      const other = top === topEdge ? bottomEdge : topEdge;
      if (!covers(other)) top = other;
    }
  }
  return { left, top: Math.round(top), side: 'inside' };
}

/** ¿Se ve algo del objeto en el lienzo? */
export function rectVisible(target: ScreenRect, stage: { width: number; height: number }): boolean {
  return target.right > 0 && target.bottom > 0 && target.left < stage.width && target.top < stage.height;
}

/** ¿Se tocan dos rectángulos? (Para comprobar que la barra no tapa el objeto.) */
export function overlaps(a: ScreenRect, b: ScreenRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
