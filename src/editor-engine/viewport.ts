// Zoom, encuadre y reglas: matemática pura.

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 16;

const ZOOM_STEPS = [0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16];

export interface Viewport {
  zoom: number;
  panX: number;
  panY: number;
  width: number;
  height: number;
}

export function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

/** Zoom con el que la página cabe entera y centrada. */
export function fitViewport(
  page: { width: number; height: number },
  view: { width: number; height: number },
  padding: number,
): Viewport {
  const usableWidth = Math.max(1, view.width - padding * 2);
  const usableHeight = Math.max(1, view.height - padding * 2);
  const zoom = clampZoom(Math.min(usableWidth / page.width, usableHeight / page.height));
  return centeredViewport(page, view, zoom);
}

export function centeredViewport(
  page: { width: number; height: number },
  view: { width: number; height: number },
  zoom: number,
): Viewport {
  return {
    zoom,
    panX: (view.width - page.width * zoom) / 2,
    panY: (view.height - page.height * zoom) / 2,
    width: view.width,
    height: view.height,
  };
}

/** Cambia el zoom dejando quieto el punto de pantalla indicado. */
export function zoomAt(view: Viewport, nextZoom: number, point: { x: number; y: number }): Viewport {
  const zoom = clampZoom(nextZoom);
  const factor = zoom / view.zoom;
  return {
    ...view,
    zoom,
    panX: point.x - (point.x - view.panX) * factor,
    panY: point.y - (point.y - view.panY) * factor,
  };
}

/** Siguiente escalón de los botones de zoom. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  if (direction > 0) return ZOOM_STEPS.find((step) => step > zoom * 1.001) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((step) => step < zoom * 0.999) ?? MIN_ZOOM;
}

export function toScreen(position: number, pan: number, zoom: number): number {
  return position * zoom + pan;
}

export function toDocument(screen: number, pan: number, zoom: number): number {
  return (screen - pan) / zoom;
}

/** Paso «redondo» (1, 2 o 5 por potencia de 10) con el que las marcas no se amontonan. */
export function rulerStep(zoom: number, minPixels = 56): number {
  const raw = minPixels / zoom;
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const multiple of [1, 2, 5, 10]) {
    if (multiple * power >= raw) return multiple * power;
  }
  return 10 * power;
}

export interface RulerTick {
  /** Posición en píxeles de la regla. */
  offset: number;
  /** Valor en píxeles del documento. */
  value: number;
}

export function rulerTicks(pan: number, zoom: number, length: number): { step: number; ticks: RulerTick[] } {
  const step = rulerStep(zoom);
  const first = Math.floor(toDocument(0, pan, zoom) / step) * step;
  const ticks: RulerTick[] = [];
  for (let value = first; toScreen(value, pan, zoom) <= length; value += step) {
    ticks.push({ offset: toScreen(value, pan, zoom), value });
  }
  return { step, ticks };
}
