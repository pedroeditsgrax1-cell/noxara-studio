import { useEditor } from '../../../state/editor/store';

/** En el celular el panel izquierdo tapa el lienzo: tras usar algo se cierra para ver el resultado. */
export function closeOnPhone(): void {
  if (window.matchMedia('(max-width: 767px)').matches) useEditor.setState({ leftPanel: null });
}
