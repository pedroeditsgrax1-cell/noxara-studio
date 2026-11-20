// Gestos de vista: rueda, pellizco y desplazar. Se escuchan en captura, antes que Fabric,
// para que nunca se confundan con seleccionar o mover un objeto.
import type { Viewport } from './viewport';
import { clampZoom, zoomAt } from './viewport';

const WHEEL_ZOOM_SPEED = 0.0025;

export interface GestureHost {
  element: HTMLElement;
  getViewport: () => Viewport;
  setViewport: (viewport: Viewport) => void;
  isPanMode: () => boolean;
  /** Cancela lo que el primer dedo empezara en el lienzo. */
  cancelPointerGesture: () => void;
  setCursor: (cursor: string | null) => void;
}

function touchDistance(touches: TouchList): number {
  const [a, b] = [touches[0], touches[1]];
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
}

function touchCenter(touches: TouchList, rect: DOMRect): { x: number; y: number } {
  const [a, b] = [touches[0], touches[1]];
  if (!a || !b) return { x: 0, y: 0 };
  return { x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top };
}

export function attachGestures(host: GestureHost): () => void {
  const { element } = host;

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const view = host.getViewport();
    if (event.ctrlKey || event.metaKey) {
      const rect = element.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED);
      host.setViewport(zoomAt(view, clampZoom(view.zoom * factor), { x: event.clientX - rect.left, y: event.clientY - rect.top }));
      return;
    }
    const [dx, dy] = event.shiftKey ? [event.deltaY, event.deltaX] : [event.deltaX, event.deltaY];
    host.setViewport({ ...view, panX: view.panX - dx, panY: view.panY - dy });
  };

  let pan: { pointerId: number; x: number; y: number } | null = null;

  const onPointerDown = (event: PointerEvent) => {
    const wantsPan = event.button === 1 || (event.button === 0 && host.isPanMode());
    if (!wantsPan) return;
    event.stopPropagation();
    event.preventDefault();
    pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    element.setPointerCapture(event.pointerId);
    host.setCursor('grabbing');
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    event.stopPropagation();
    const view = host.getViewport();
    host.setViewport({ ...view, panX: view.panX + event.clientX - pan.x, panY: view.panY + event.clientY - pan.y });
    pan = { ...pan, x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    event.stopPropagation();
    pan = null;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    host.setCursor(host.isPanMode() ? 'grab' : null);
  };

  let pinch: { distance: number; x: number; y: number } | null = null;

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length < 2) return;
    event.stopPropagation();
    event.preventDefault();
    host.cancelPointerGesture();
    pinch = { distance: touchDistance(event.touches), ...touchCenter(event.touches, element.getBoundingClientRect()) };
  };

  const onTouchMove = (event: TouchEvent) => {
    if (!pinch || event.touches.length < 2) return;
    event.stopPropagation();
    event.preventDefault();
    const center = touchCenter(event.touches, element.getBoundingClientRect());
    const distance = touchDistance(event.touches);
    const view = host.getViewport();
    const zoomed = zoomAt(view, view.zoom * (distance / Math.max(pinch.distance, 1)), center);
    host.setViewport({ ...zoomed, panX: zoomed.panX + center.x - pinch.x, panY: zoomed.panY + center.y - pinch.y });
    pinch = { distance, ...center };
  };

  const onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length < 2) pinch = null;
  };

  const capture = { capture: true, passive: false } as const;
  element.addEventListener('wheel', onWheel, capture);
  element.addEventListener('pointerdown', onPointerDown, capture);
  element.addEventListener('pointermove', onPointerMove, capture);
  element.addEventListener('pointerup', onPointerUp, capture);
  element.addEventListener('pointercancel', onPointerUp, capture);
  element.addEventListener('touchstart', onTouchStart, capture);
  // Fabric sigue el dedo desde `document`: el pellizco debe cortarlo antes, en `window`.
  window.addEventListener('touchmove', onTouchMove, capture);
  window.addEventListener('touchend', onTouchEnd, capture);
  window.addEventListener('touchcancel', onTouchEnd, capture);

  return () => {
    element.removeEventListener('wheel', onWheel, capture);
    element.removeEventListener('pointerdown', onPointerDown, capture);
    element.removeEventListener('pointermove', onPointerMove, capture);
    element.removeEventListener('pointerup', onPointerUp, capture);
    element.removeEventListener('pointercancel', onPointerUp, capture);
    element.removeEventListener('touchstart', onTouchStart, capture);
    window.removeEventListener('touchmove', onTouchMove, capture);
    window.removeEventListener('touchend', onTouchEnd, capture);
    window.removeEventListener('touchcancel', onTouchEnd, capture);
  };
}
