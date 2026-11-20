// Verbos del modo foto. Calculan la edición nueva con funciones puras y la guardan en el
// documento por el camino de siempre: un paso de historial, autoguardado y borrador.
import { findObject, isLockedInTree } from '../../core/document/tree';
import { fitImageBox } from '../../core/photo/fit';
import { hasGeometry, isNeutralEdit, neutralEdit, type PhotoEdit } from '../../core/photo/types';
import type { StepKey } from '../../editor-engine/history';
import { patchObject, setBackground, setSelection } from '../editor/actions';
import { getEngine } from '../editor/session';
import { currentPage, useEditor } from '../editor/store';
import { INITIAL_PHOTO_STATE, resolveTarget, usePhoto, type PhotoTarget, type PhotoTool } from './store';

export function currentTarget() {
  const state = useEditor.getState();
  return resolveTarget(state.doc, currentPage(state), usePhoto.getState().target);
}

/** La edición que se ve: la que se arrastra o, si no, la guardada. */
export function visibleEdit(): PhotoEdit {
  return usePhoto.getState().live ?? currentTarget()?.edit ?? neutralEdit();
}

export function canEditPhoto(target: PhotoTarget): boolean {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (state.readOnly || !page) return false;
  const resolved = resolveTarget(state.doc, page, target);
  if (!resolved) return false;
  return target.kind === 'background' || !isLockedInTree(page.objects, target.id);
}

export function enterPhotoMode(target: PhotoTarget, tool: PhotoTool = 'adjust'): void {
  if (!canEditPhoto(target)) return;
  getEngine()?.finishTextEditing();
  if (target.kind === 'object') setSelection([target.id]);
  useEditor.setState({ leftPanel: null, panelTab: 'design' });
  usePhoto.setState({ ...INITIAL_PHOTO_STATE, brush: usePhoto.getState().brush, target, tool });
}

export function exitPhotoMode(): void {
  if (!usePhoto.getState().target) return;
  usePhoto.setState({ ...INITIAL_PHOTO_STATE, brush: usePhoto.getState().brush });
}

export function setPhotoTool(tool: PhotoTool): void {
  usePhoto.setState({ tool, live: null, holdOriginal: false });
}

export function setLiveEdit(edit: PhotoEdit | null): void {
  usePhoto.setState({ live: edit });
}

/**
 * Guarda una edición. Si cambió la geometría de una imagen suelta, su caja se ajusta: al
 * recortar, lo que queda no se mueve en la página.
 */
export function commitEdit(next: PhotoEdit, key?: StepKey): void {
  const photo = usePhoto.getState();
  const target = photo.target;
  const resolved = currentTarget();
  usePhoto.setState({ live: null });
  if (!target || !resolved) return;
  const stored = isNeutralEdit(next) && next.aspect === 'free' ? null : next;
  if (JSON.stringify(stored) === JSON.stringify(resolved.edit ?? null)) return;
  if (target.kind === 'background') {
    const page = useEditor.getState().doc?.pages.find((item) => item.id === target.pageId);
    if (page?.background.type === 'image') setBackground({ ...page.background, edit: stored }, key);
    return;
  }
  let fit = null;
  const page = currentPage(useEditor.getState());
  const object = page ? findObject(page.objects, target.id) : undefined;
  if (object?.type === 'image' && photo.source && (hasGeometry(next) || (resolved.edit && hasGeometry(resolved.edit)))) {
    fit = fitImageBox(object, photo.source, resolved.edit, stored);
  }
  patchObject(target.id, { edit: stored, ...(fit ?? {}) }, key);
}

/** Cambia la edición guardada con una función pura. */
export function updateEdit(change: (edit: PhotoEdit) => PhotoEdit, key?: StepKey): void {
  const base = currentTarget()?.edit ?? neutralEdit();
  commitEdit(change(base), key);
}

export function resetAllEdits(): void {
  const resolved = currentTarget();
  if (!resolved?.edit) return;
  commitEdit(neutralEdit());
}

/** Clave que funde en un paso los cambios seguidos de un mismo control. */
export function photoKey(name: string): StepKey {
  const target = usePhoto.getState().target;
  const id = target?.kind === 'object' ? target.id : (target?.pageId ?? 'foto');
  return { id: `foto:${id}:${name}` };
}
