// Estado y cuentas del arrastre de guías, compartidos por reglas y guías.
import type { PointerEvent } from 'react';
import { create } from 'zustand';
import type { Guide } from '../../core/document/model';
import { toDocument } from '../../editor-engine/viewport';
import { useViewport } from '../../state/editor/store';

export interface GuideDraft {
  axis: Guide['axis'];
  position: number;
  /** Guía existente que se está moviendo; sin él, es una nueva. */
  id?: string;
}

export const useGuideDraft = create<{ draft: GuideDraft | null }>(() => ({ draft: null }));

export function pointerToDocument(event: PointerEvent, axis: Guide['axis'], stage: HTMLElement | null): number {
  const rect = stage?.getBoundingClientRect();
  const { zoom, panX, panY } = useViewport.getState();
  return axis === 'x'
    ? toDocument(event.clientX - (rect?.left ?? 0), panX, zoom)
    : toDocument(event.clientY - (rect?.top ?? 0), panY, zoom);
}

export function isOverStage(event: PointerEvent, stage: HTMLElement | null): boolean {
  const rect = stage?.getBoundingClientRect();
  if (!rect) return false;
  return (
    event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
  );
}
