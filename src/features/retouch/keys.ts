// Teclado de «Eliminar objetos». B, P y R eligen la herramienta; [ y ] cambian el pincel;
// Supr quita la selección; Intro cierra el polígono, elimina o acepta; Esc deshace lo que esté
// a medias antes de salir del modo foto.
import { retouchSelection } from '../../state/retouch/selection';
import { useRetouch, type SelectTool } from '../../state/retouch/store';
import { acceptPreview, cancelRetouch, discardPreview, runRetouch } from './actions';

const TOOL_KEYS: Record<string, SelectTool> = { b: 'brush', p: 'polygon', r: 'rect' };

/** Un control con foco usa Intro, Espacio y las letras a su manera. */
function ownsKeys(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a, input, select, textarea, [role="radio"], [role="slider"]') !== null;
}

/** Esc: cancela el polígono, el proceso o la vista previa. Devuelve si hizo algo. */
export function retouchEscape(): boolean {
  const state = useRetouch.getState();
  if (state.polygonOpen) {
    window.dispatchEvent(new Event('noxara:polygon-cancel'));
    return true;
  }
  if (state.phase === 'processing') {
    cancelRetouch();
    return true;
  }
  if (state.phase === 'preview') {
    discardPreview();
    return true;
  }
  return false;
}

/** Devuelve si la tecla era suya. */
export function retouchKey(event: KeyboardEvent): boolean {
  const state = useRetouch.getState();
  const key = event.key.toLowerCase();
  if (key === 'enter') {
    if (ownsKeys(event.target)) return false;
    if (state.polygonOpen) {
      window.dispatchEvent(new Event('noxara:polygon-close'));
      return true;
    }
    if (state.phase === 'preview') {
      void acceptPreview();
      return true;
    }
    if (state.phase === 'select' && !state.empty) {
      void runRetouch();
      return true;
    }
    return false;
  }
  if (state.phase !== 'select' || event.altKey) return false;
  const tool = TOOL_KEYS[key];
  if (tool) {
    if (event.repeat || ownsKeys(event.target)) return false;
    useRetouch.setState({ selectTool: tool });
    return true;
  }
  if (key === '[' || key === ']') {
    const size = Math.min(60, Math.max(1, state.brush.size + (key === ']' ? 1 : -1)));
    useRetouch.setState({ brush: { ...state.brush, size } });
    return true;
  }
  if ((key === 'delete' || key === 'backspace') && !state.polygonOpen) {
    if (ownsKeys(event.target)) return false;
    retouchSelection.clear();
    return true;
  }
  return false;
}
