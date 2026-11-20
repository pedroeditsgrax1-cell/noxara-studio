// Estado del inspector que no es del documento (mejora, bloque 4): si «Posición y tamaño» está
// abierta y el candado de proporción de cada objeto. Dura lo que dura la sesión del editor.
import { create } from 'zustand';
import type { DocumentObject } from '../../core/document/model';

interface InspectorState {
  /** `null`: lo que toque por el ancho de la pantalla (abierta en escritorio, plegada en celular). */
  geometryOpen: boolean | null;
  /** Candado de proporción elegido a mano para cada objeto. */
  ratioLocks: Record<string, boolean>;
}

export const useInspector = create<InspectorState>(() => ({ geometryOpen: null, ratioLocks: {} }));

/** En pantallas angostas el panel es una hoja inferior: posición y tamaño empiezan plegados. */
export const NARROW_PANEL = '(max-width: 767px)';

export function defaultGeometryOpen(): boolean {
  return typeof window === 'undefined' || !window.matchMedia(NARROW_PANEL).matches;
}

/** El candado empieza puesto en fotos y videos: casi nunca se quieren deformar. */
export function defaultRatioLock(object: Pick<DocumentObject, 'type'>): boolean {
  return object.type === 'image' || object.type === 'video';
}

export function ratioLocked(object: Pick<DocumentObject, 'id' | 'type'>, locks: Record<string, boolean>): boolean {
  return locks[object.id] ?? defaultRatioLock(object);
}

export function setRatioLock(id: string, locked: boolean): void {
  useInspector.setState((state) => ({ ratioLocks: { ...state.ratioLocks, [id]: locked } }));
}

export function resetInspector(): void {
  useInspector.setState({ geometryOpen: null, ratioLocks: {} });
}
