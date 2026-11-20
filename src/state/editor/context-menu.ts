// Menú del clic derecho del lienzo (mejora, bloque 1). Dónde se abre y para qué; las acciones
// salen de la selección del editor en el momento de abrirlo. Desde el bloque 2 también se abre
// sobre clips, pistas y transiciones de la línea de tiempo (`target`).
import { create } from 'zustand';

export type MenuTarget =
  | { kind: 'canvas' }
  | { kind: 'clip'; id: string }
  | { kind: 'audio'; id: string }
  | { kind: 'track'; id: string; audio: boolean }
  | { kind: 'transition'; id: string }
  | { kind: 'add' };

export interface ContextMenuState {
  open: boolean;
  /** Punto de la pantalla donde se abre. */
  x: number;
  y: number;
  /** Se abrió con el teclado: el foco va al primer elemento y vuelve a donde estaba. */
  keyboard: boolean;
  /** Margen para «Posición», en % del lado corto de la página. Se recuerda en la sesión. */
  margin: number;
  /** Sobre qué se abrió: el lienzo (lo elegido) o algo de la línea de tiempo. */
  target: MenuTarget;
}

export const useContextMenu = create<ContextMenuState>(() => ({ open: false, x: 0, y: 0, keyboard: false, margin: 0, target: { kind: 'canvas' } }));

let returnFocus: HTMLElement | null = null;

export function openContextMenu(x: number, y: number, keyboard: boolean, target: MenuTarget = { kind: 'canvas' }): void {
  returnFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  useContextMenu.setState({ open: true, x, y, keyboard, target });
}

export function closeContextMenu(restoreFocus: boolean): void {
  if (!useContextMenu.getState().open) return;
  useContextMenu.setState({ open: false });
  if (restoreFocus) {
    const target = returnFocus && returnFocus.isConnected ? returnFocus : document.getElementById('lienzo-noxara');
    target?.focus({ preventScroll: true });
  }
  returnFocus = null;
}
