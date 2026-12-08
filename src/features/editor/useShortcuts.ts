// Conecta el teclado con el editor mientras la pantalla está montada.
import { useEffect } from 'react';
import {
  copySelection,
  copyStyle,
  pasteStyle,
  cutSelection,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  nudgeSelection,
  pasteClipboard,
  reorderSelection,
  selectAll,
  setSelectionLocked,
  ungroupSelection,
} from '../../state/editor/actions';
import { unionBounds } from '../../core/document/bounds';
import { pageBoundsOf } from '../../core/document/position';
import { findObject } from '../../core/document/tree';
import { openContextMenu } from '../../state/editor/context-menu';
import { addBlankPage, goToPageOffset } from '../../state/editor/pages';
import { getEngine, restoreStep } from '../../state/editor/session';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { usePhoto } from '../../state/photo/store';
import { usePresent } from '../../state/present';
import { selectionHandlesStep } from '../../state/retouch/selection';
import { t } from '../../i18n/es-MX';
import { toastSuccess } from '../../state/toasts';
import { placeFiles } from './importing';
import { isTypingTarget, matchShortcut, type ShortcutAction } from './shortcuts';

/** Marca propia en el portapapeles del sistema: dice que lo último copiado está en la app. */
const CLIPBOARD_MARK = 'noxara-studio/objetos';
/** Si el navegador no entrega el evento `paste`, se usa el portapapeles interno. */
const PASTE_FALLBACK_MS = 60;

let pasteFallback = 0;

function schedulePaste(): void {
  window.clearTimeout(pasteFallback);
  pasteFallback = window.setTimeout(pasteClipboard, PASTE_FALLBACK_MS);
}

function run(action: ShortcutAction): void {
  const engine = getEngine();
  switch (action.type) {
    case 'fit':
      engine?.fit();
      return;
    case 'zoom-100':
      engine?.setZoom(1);
      return;
    case 'copy':
      copySelection();
      return;
    case 'page':
      goToPageOffset(action.delta);
      return;
    case 'context-menu':
      openMenuFromKeyboard();
      return;
    case 'select-all':
      selectAll();
      return;
    case 'print': {
      engine?.finishTextEditing();
      const doc = useEditor.getState().doc;
      if (doc) void import('../print/direct-print').then(({ printDocument }) => printDocument(doc));
      return;
    }
    case 'copy-style':
      if (copyStyle()) toastSuccess(t.contextMenu.styleCopied);
      return;
    default:
      break;
  }
  if (useEditor.getState().readOnly) return;
  switch (action.type) {
    case 'delete':
      deleteSelection();
      break;
    case 'undo':
      restoreStep('undo');
      break;
    case 'redo':
      restoreStep('redo');
      break;
    case 'cut':
      cutSelection();
      break;
    case 'paste':
      schedulePaste();
      break;
    case 'duplicate':
      duplicateSelection();
      break;
    case 'group':
      groupSelection();
      break;
    case 'ungroup':
      ungroupSelection();
      break;
    case 'nudge':
      nudgeSelection(action.dx, action.dy);
      break;
    case 'add-page':
      addBlankPage();
      break;
    case 'paste-style':
      void pasteStyle();
      break;
    case 'layer':
      reorderSelection(action.move);
      break;
    case 'lock': {
      const state = useEditor.getState();
      const page = currentPage(state);
      const chosen = state.selection.map((id) => (page ? findObject(page.objects, id) : undefined)).filter((object) => object !== undefined);
      if (chosen.length > 0) setSelectionLocked(!chosen.every((object) => object.locked));
      break;
    }
  }
}

/**
 * Tecla Menú o Mayús + F10: el menú se abre sobre lo seleccionado (en el centro de su caja en
 * pantalla) o, sin selección, en el centro del lienzo. El foco entra en el menú.
 */
function openMenuFromKeyboard(): void {
  const host = document.getElementById('lienzo-noxara');
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!host || !page || getEngine()?.isEditingText()) return;
  const rect = host.getBoundingClientRect();
  const { zoom, panX, panY } = useViewport.getState();
  const boxes = state.selection.map((id) => pageBoundsOf(page.objects, id)).filter((box) => box !== null);
  const union = unionBounds(boxes);
  const x = union ? rect.left + panX + ((union.left + union.right) / 2) * zoom : rect.left + rect.width / 2;
  const y = union ? rect.top + panY + ((union.top + union.bottom) / 2) * zoom : rect.top + rect.height / 2;
  // Siempre dentro del lienzo visible, aunque lo elegido quede fuera de la vista.
  openContextMenu(Math.min(rect.right - 8, Math.max(rect.left + 8, x)), Math.min(rect.bottom - 8, Math.max(rect.top + 8, y)), true);
}

/** Con un diálogo abierto o un menú o selector con foco, el teclado es de ellos. */
function isBlocked(target: EventTarget | null): boolean {
  if (document.querySelector('dialog[open]')) return true;
  const element = target instanceof HTMLElement ? target : null;
  if (element?.closest('[role="menu"], [role="dialog"]')) return true;
  return isTypingTarget(element);
}

/** El espacio solo arrastra si el foco no está en un control que lo necesite. */
function spaceBelongsToControl(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest('button, a, [role="button"], [role="switch"]') !== null;
}

export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // La presentación tiene su propio teclado.
      if (usePresent.getState().open) return;
      // En la edición de foto solo valen deshacer y rehacer: el resto actuaría sobre objetos que
      // no se ven. Funcionan también con el foco en un deslizador, que es donde queda tras usarlo.
      if (usePhoto.getState().target) {
        const onSlider = event.target instanceof HTMLInputElement && (event.target.type === 'range' || event.target.type === 'checkbox');
        if ((isBlocked(event.target) && !onSlider) || document.querySelector('dialog[open]')) return;
        const action = matchShortcut(event);
        if (action?.type === 'undo' || action?.type === 'redo') {
          event.preventDefault();
          // Al eliminar objetos, deshacer actúa primero sobre los trazos de la selección.
          if (usePhoto.getState().tool === 'retouch' && selectionHandlesStep(action.type)) return;
          run(action);
        }
        return;
      }
      if (isBlocked(event.target) || getEngine()?.isEditingText()) return;
      if (event.code === 'Space' && !spaceBelongsToControl(event.target)) {
        event.preventDefault();
        if (!event.repeat) getEngine()?.setPanMode(true);
        return;
      }
      const action = matchShortcut(event);
      if (!action) return;
      // Copiar y pegar siguen su curso: el evento del navegador trae el portapapeles real.
      if (action.type !== 'copy' && action.type !== 'cut' && action.type !== 'paste') event.preventDefault();
      run(action);
    };
    const onCopy = (event: ClipboardEvent) => {
      if (isBlocked(event.target) || getEngine()?.isEditingText() || usePhoto.getState().target) return;
      if (useEditor.getState().selection.length === 0) return;
      event.clipboardData?.setData('text/plain', CLIPBOARD_MARK);
      event.preventDefault();
    };
    const onPaste = (event: ClipboardEvent) => {
      if (isBlocked(event.target) || getEngine()?.isEditingText() || usePhoto.getState().target) return;
      window.clearTimeout(pasteFallback);
      if (useEditor.getState().readOnly) return;
      event.preventDefault();
      const data = event.clipboardData;
      // El portapapeles las llama siempre «image.png»: se les da un nombre que diga algo.
      const files = [...(data?.files ?? [])]
        .filter((file) => file.type.startsWith('image/'))
        .map((file) => new File([file], t.editor.names.pastedImage, { type: file.type }));
      if (files.length > 0 && data?.getData('text/plain') !== CLIPBOARD_MARK) void placeFiles(files);
      else pasteClipboard();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') getEngine()?.setPanMode(false);
    };
    const onBlur = () => getEngine()?.setPanMode(false);
    // Tras un clic de ratón el foco no debe quedarse en el botón: Espacio lo pulsaría otra
    // vez. Con teclado (detail 0) el foco se queda donde está.
    const onClick = (event: MouseEvent) => {
      if (event.detail === 0 || !(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLElement>('button, [role="option"]');
      if (control && control === document.activeElement && !control.closest('dialog')) control.blur();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('click', onClick);
    window.addEventListener('copy', onCopy);
    window.addEventListener('cut', onCopy);
    window.addEventListener('paste', onPaste);
    return () => {
      window.clearTimeout(pasteFallback);
      window.removeEventListener('copy', onCopy);
      window.removeEventListener('cut', onCopy);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('click', onClick);
    };
  }, []);
}
