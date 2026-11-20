// Verbos de páginas del editor (Etapa 8). Calculan el cambio con `core/document/pages.ts` y lo
// aplican por `applyDocument`: cada uno es un paso de historial que se deshace con Ctrl + Z.
import { DESIGN_DEFAULTS } from '../../core/document/defaults';
import { newPage } from '../../core/document/create';
import type { NoxaraDocument, Page, PageNumberFormat, PageTransition, TextObject } from '../../core/document/model';
import {
  applyBackgroundToAll,
  applyTransitionToAll,
  clonePage,
  duplicatePage,
  fitPageToSize,
  insertPagesAfter,
  movePage,
  patchPage,
  removePage,
  renumberPages,
} from '../../core/document/pages';
import { findObject, replaceObject } from '../../core/document/tree';
import { newId } from '../../core/ids';
import { cleanName } from '../../core/names';
import type { StepKey } from '../../editor-engine/history';
import { t } from '../../i18n/es-MX';
import { askText } from '../dialogs';
import { toastError, toastErrorText, toastSuccess } from '../toasts';
import { backgroundIsDark } from './actions';
import { applyDocument, getEngine, restoreStep } from './session';
import { currentPage, useEditor } from './store';

/** Documento y página actuales, con la edición de texto ya cerrada. */
function fresh(): { doc: NoxaraDocument; page: Page } | null {
  getEngine()?.finishTextEditing();
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return null;
  return { doc: state.doc, page };
}

function commit(doc: NoxaraDocument, next: NoxaraDocument, options: { pageId?: string; key?: StepKey } = {}): boolean {
  if (next === doc) return false;
  applyDocument(next, { ...(options.pageId ? { pageId: options.pageId, selection: [] } : {}), key: options.key ?? null });
  return true;
}

// ---- Ir a otra página ----

export function goToPageOffset(delta: number): void {
  const state = useEditor.getState();
  const doc = state.doc;
  if (!doc) return;
  const index = doc.pages.findIndex((page) => page.id === state.pageId);
  const target = doc.pages[Math.max(0, Math.min(doc.pages.length - 1, index + delta))];
  if (!target || target.id === state.pageId) return;
  getEngine()?.finishTextEditing();
  useEditor.setState({ pageId: target.id, selection: [] });
}

// ---- Crear, duplicar, borrar y mover ----

export function addBlankPage(): void {
  const current = fresh();
  if (!current) return;
  const page = newPage(t.editor.pages.newName(current.doc.pages.length + 1));
  commit(current.doc, insertPagesAfter(current.doc, current.page.id, [page]), { pageId: page.id });
}

export function duplicatePageById(pageId: string): void {
  const current = fresh();
  if (!current) return;
  const result = duplicatePage(current.doc, pageId, t.editor.pages.copyName);
  if (result && commit(current.doc, result.doc, { pageId: result.pageId })) toastSuccess(t.editor.pages.duplicated);
}

export function deletePageById(pageId: string): void {
  const current = fresh();
  if (!current) return;
  const page = current.doc.pages.find((item) => item.id === pageId);
  const result = removePage(current.doc, pageId);
  if (!page) return;
  if (!result) {
    toastErrorText(t.editor.pages.lastPage);
    return;
  }
  if (commit(current.doc, result.doc, { pageId: result.pageId })) {
    toastSuccess(t.editor.pages.deleted(page.name), { label: t.common.undo, run: () => restoreStep('undo') });
  }
}

/** Lleva una página a la posición `index` (0 es la primera). Sigue viéndose la misma página. */
export function movePageTo(pageId: string, index: number): boolean {
  const current = fresh();
  if (!current) return false;
  return commit(current.doc, movePage(current.doc, pageId, index));
}

export function movePageBy(pageId: string, delta: number): boolean {
  const doc = useEditor.getState().doc;
  const from = doc?.pages.findIndex((page) => page.id === pageId) ?? -1;
  return from >= 0 && movePageTo(pageId, from + delta);
}

export async function renamePageWithPrompt(pageId: string): Promise<void> {
  const page = useEditor.getState().doc?.pages.find((item) => item.id === pageId);
  if (!page || useEditor.getState().readOnly) return;
  const name = await askText({ title: t.editor.pages.renameTitle, label: t.editor.pages.renameLabel, initial: page.name, confirmLabel: t.common.save });
  if (name === null) return;
  try {
    const clean = cleanName(name);
    const current = fresh();
    if (current) commit(current.doc, patchPage(current.doc, pageId, { name: clean }));
  } catch (error) {
    toastError(error);
  }
}

// ---- Fondos, transiciones y notas ----

export function applyBackgroundToAllPages(): void {
  const current = fresh();
  if (!current) return;
  if (commit(current.doc, applyBackgroundToAll(current.doc, current.page.background))) toastSuccess(t.editor.pageSettings.backgroundApplied);
}

export function setPageTransition(pageId: string, transition: PageTransition): void {
  const current = fresh();
  if (!current) return;
  commit(current.doc, patchPage(current.doc, pageId, { transition }), { key: { id: `transicion:${pageId}` } });
}

export function applyTransitionToAllPages(): void {
  const current = fresh();
  if (!current) return;
  if (commit(current.doc, applyTransitionToAll(current.doc, current.page.transition))) toastSuccess(t.editor.pageSettings.transitionApplied);
}

/** Escribir notas es un solo paso de historial aunque haya pausas. */
export function setPageNotes(pageId: string, notes: string): void {
  const state = useEditor.getState();
  if (!state.doc || state.readOnly) return;
  commit(state.doc, patchPage(state.doc, pageId, { notes }), { key: { id: `notas:${pageId}`, sticky: true } });
}

// ---- Numeración automática ----

export function insertPageNumber(): void {
  const current = fresh();
  if (!current) return;
  const { doc, page } = current;
  const fontSize = Math.max(12, Math.round(Math.min(doc.width, doc.height) / 36));
  const width = Math.max(fontSize * 6, Math.round(doc.width * 0.2));
  const height = Math.round(fontSize * 1.25);
  const text: TextObject = {
    id: newId(),
    name: t.editor.pageSettings.pageNumberName,
    x: Math.round((doc.width - width) / 2),
    y: Math.round(doc.height - height - fontSize * 1.5),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    type: 'text',
    text: '',
    fontFamily: 'Inter Variable',
    fontSize,
    fontWeight: 500,
    italic: false,
    underline: false,
    color: backgroundIsDark(page.background) ? DESIGN_DEFAULTS.white : DESIGN_DEFAULTS.ink,
    align: 'center',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
    pageNumber: 'number',
  };
  const pages = doc.pages.map((item) => (item.id === page.id ? { ...item, objects: [...item.objects, text] } : item));
  applyDocument(renumberPages({ ...doc, pages }), { selection: [text.id] });
}

/** Cambia el formato de un número de página, o lo vuelve un texto normal (`null`). */
export function setPageNumberFormat(id: string, format: PageNumberFormat | null): void {
  const current = fresh();
  if (!current) return;
  const object = findObject(current.page.objects, id);
  if (object?.type !== 'text') return;
  const objects = replaceObject(current.page.objects, id, (item) => ({ ...item, pageNumber: format }) as TextObject);
  const pages = current.doc.pages.map((item) => (item.id === current.page.id ? { ...item, objects } : item));
  commit(current.doc, renumberPages({ ...current.doc, pages }));
}

// ---- Páginas que llegan de una plantilla ----

/**
 * Añade todas las páginas de otro documento después de la actual, adaptadas al tamaño de este
 * diseño. Devuelve cuántas se añadieron.
 */
export function insertPagesFrom(source: NoxaraDocument): number {
  const current = fresh();
  if (!current || source.pages.length === 0) return 0;
  const size = { width: current.doc.width, height: current.doc.height };
  const pages = source.pages.map((page) => fitPageToSize(clonePage(page), source, size));
  const [first] = pages;
  if (!first) return 0;
  commit(current.doc, insertPagesAfter(current.doc, current.page.id, pages), { pageId: first.id });
  toastSuccess(t.editor.pages.inserted(pages.length));
  if (source.width !== size.width || source.height !== size.height) toastSuccess(t.editor.pages.fitted);
  return pages.length;
}
