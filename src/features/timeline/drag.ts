// Arrastres de la línea de tiempo (Etapa 9, ampliado en la mejora, bloque 2): con captura del
// puntero (ratón, lápiz o dedo), en milisegundos según el ancho de la regla (con su zoom), con la
// pista que queda bajo el puntero y, con el dedo, mantener pulsado abre el menú.
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

/** Los arrastres van de 10 en 10 ms: preciso sin números raros. */
export const DRAG_STEP = 10;
export const snapStep = (ms: number) => Math.round(ms / DRAG_STEP) * DRAG_STEP;
/** El imán se pega a menos de estos píxeles. */
export const MAGNET_PX = 8;
const LONG_PRESS_MS = 550;
const LONG_PRESS_SLOP = 10;

export interface DragMove {
  delta: number;
  /** Pista bajo el puntero (`data-pista-id`) del mismo grupo (visual o audio). */
  lane: string | null;
}

export interface DragHandlers {
  onMove: (move: DragMove) => void;
  onEnd: (move: DragMove, moved: boolean) => void;
  /** Mantener pulsado con el dedo sin moverse: abre el menú y cancela el arrastre. */
  onLongPress?: (x: number, y: number) => void;
  /** Grupo de pistas en el que buscar la de debajo (para mover entre pistas). */
  laneGroup?: 'visual' | 'audio';
}

function laneUnder(x: number, y: number, group: 'visual' | 'audio' | undefined): string | null {
  if (!group) return null;
  for (const element of document.elementsFromPoint(x, y)) {
    const lane = element instanceof HTMLElement ? element.closest<HTMLElement>(`[data-pista-id][data-pista-grupo="${group}"]`) : null;
    if (lane) return lane.dataset.pistaId ?? null;
  }
  return null;
}

/** Devuelve el manejador de `pointerdown` para un elemento arrastrable. */
export function useDragger(trackRef: RefObject<HTMLDivElement | null>, duration: number) {
  return (event: ReactPointerEvent, handlers: DragHandlers) => {
    if (event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    const element = event.currentTarget as HTMLElement;
    element.setPointerCapture(event.pointerId);
    const width = trackRef.current?.getBoundingClientRect().width ?? 1;
    const startX = event.clientX;
    const startY = event.clientY;
    let last: DragMove = { delta: 0, lane: laneUnder(startX, startY, handlers.laneGroup) };
    let moved = false;
    let cancelled = false;
    let timer = 0;
    if (event.pointerType === 'touch' && handlers.onLongPress) {
      timer = window.setTimeout(() => {
        if (moved) return;
        cancelled = true;
        handlers.onLongPress?.(startX, startY);
      }, LONG_PRESS_MS);
    }
    const move = (next: PointerEvent) => {
      if (cancelled) return;
      if (Math.abs(next.clientX - startX) > 3 || Math.abs(next.clientY - startY) > 3) moved = true;
      if (Math.hypot(next.clientX - startX, next.clientY - startY) > LONG_PRESS_SLOP) window.clearTimeout(timer);
      last = { delta: snapStep(((next.clientX - startX) / Math.max(1, width)) * duration), lane: laneUnder(next.clientX, next.clientY, handlers.laneGroup) };
      handlers.onMove(last);
    };
    const up = () => {
      window.clearTimeout(timer);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      if (cancelled) {
        handlers.onEnd({ delta: 0, lane: null }, false);
        return;
      }
      handlers.onEnd(last, moved);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
  };
}

export type Dragger = ReturnType<typeof useDragger>;

/** Paso de las marcas de la regla para que haya unos 56 px entre ellas. */
export function rulerStep(pxPerSecond: number): number {
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((step) => step * pxPerSecond >= 56) ?? 600;
}

/** Texto de una marca de la regla: «2», «2.5» o «1:05». */
export function tickLabel(seconds: number): string {
  if (seconds < 60) return String(Math.round(seconds * 100) / 100);
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
