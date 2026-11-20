// Enlace entre la línea de tiempo y la vista previa del lienzo: la capa de vista previa
// registra su controlador y los botones de reproducir lo usan.
import type { PreviewController } from '../../animation/preview';
import { stopPreview, useAnimation } from '../../state/animation';
import { getEngine } from '../../state/editor/session';
import { currentPage, useEditor } from '../../state/editor/store';

let controller: PreviewController | null = null;

export function registerPreview(next: PreviewController | null): void {
  controller = next;
}

export function play(): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  getEngine()?.finishTextEditing();
  const index = state.doc.pages.findIndex((item) => item.id === page.id);
  if (!controller) return;
  useAnimation.setState({ previewing: true, playing: true });
  void controller.play(state.doc, index, useAnimation.getState().time);
}

export function pause(): void {
  controller?.stop();
  useAnimation.setState({ playing: false });
}

export function togglePlay(): void {
  if (useAnimation.getState().playing) pause();
  else play();
}

/** Deja de reproducir y vuelve al diseño quieto. */
export function exitPreview(): void {
  controller?.stop();
  stopPreview();
}

/** Desde el inicio (lo usa «Ver la animación» del panel). */
export function playFromStart(): void {
  controller?.stop();
  useAnimation.setState({ time: 0, open: true });
  play();
}
