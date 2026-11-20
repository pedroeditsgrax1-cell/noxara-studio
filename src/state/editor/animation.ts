// Verbos de animación, vídeo y audio del editor (Etapa 9). Calculan el cambio con funciones
// puras de `core/animation` y lo aplican por `applyDocument`: todo se deshace con Ctrl + Z.
import { addClip, newClip, patchClip, removeClip } from '../../core/animation/audio-edit';
import {
  addKeyframe,
  emptyAnimation,
  fitAnimationToPage,
  isEmptyAnimation,
  patchKeyframe,
  removeKeyframe,
} from '../../core/animation/edit';
import { pageOffsets } from '../../core/animation/timeline';
import {
  MAX_PAGE_MS,
  MIN_PAGE_MS,
  assetRef,
  pageDuration,
  type AudioClip,
  type Keyframe,
  type NoxaraDocument,
  type ObjectAnimation,
  type Page,
  type VideoObject,
} from '../../core/document/model';
import { patchObjects } from '../../core/document/operations';
import { patchPage } from '../../core/document/pages';
import { newId } from '../../core/ids';
import type { StepKey } from '../../editor-engine/history';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';
import { useAnimation } from '../animation';
import { toastErrorText, toastSuccess } from '../toasts';
import { insertObjectAt } from './actions';
import { applyDocument, getEngine } from './session';
import { currentPage, useEditor } from './store';

function fresh(): { doc: NoxaraDocument; page: Page } | null {
  getEngine()?.finishTextEditing();
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return null;
  return { doc: state.doc, page };
}

function withPage(doc: NoxaraDocument, page: Page): NoxaraDocument {
  return { ...doc, pages: doc.pages.map((item) => (item.id === page.id ? page : item)) };
}

/** Animación de un objeto de primer nivel de la página actual (o una vacía si no tiene). */
export function animationOf(objectId: string): ObjectAnimation {
  const page = currentPage(useEditor.getState());
  return page?.objects.find((object) => object.id === objectId)?.animation ?? emptyAnimation();
}

/**
 * Cambia la animación de un objeto. Si se queda sin nada que hacer se quita del todo (el
 * objeto vuelve a ser quieto). `key` junta los cambios seguidos de un mismo control.
 */
export function updateAnimation(objectId: string, change: (animation: ObjectAnimation, duration: number) => ObjectAnimation, key?: StepKey): void {
  const current = fresh();
  if (!current) return;
  const object = current.page.objects.find((item) => item.id === objectId);
  if (!object) return;
  const duration = pageDuration(current.page);
  const before = object.animation ?? emptyAnimation();
  const after = change(before, duration);
  if (after === before) return;
  const next = isEmptyAnimation(after) ? null : after;
  if (next === null && !object.animation) return;
  const page = patchObjects(current.page, [{ id: objectId, patch: { animation: next } }]);
  if (page !== current.page) applyDocument(withPage(current.doc, page), key ? { key } : {});
}

export function clearAnimation(objectId: string): void {
  updateAnimation(objectId, () => emptyAnimation());
}

// ---- Duración de la página ----

export function setPageDuration(pageId: string, ms: number): void {
  const current = fresh();
  if (!current) return;
  const target = current.doc.pages.find((page) => page.id === pageId);
  if (!target) return;
  const duration = Math.round(Math.min(MAX_PAGE_MS, Math.max(MIN_PAGE_MS, ms)));
  if (duration === pageDuration(target)) return;
  // Lo que quedaría fuera de la página se recoge dentro.
  const objects = target.objects.map((object) => {
    if (!object.animation) return object;
    const fitted = fitAnimationToPage(object.animation, duration);
    return fitted === object.animation ? object : { ...object, animation: fitted };
  });
  const changed = patchPage(current.doc, pageId, { duration, objects } as Partial<Page>);
  applyDocument(changed, { key: { id: `duracion:${pageId}` } });
  const time = useAnimation.getState().time;
  if (time > duration) useAnimation.setState({ time: duration });
}

export function applyDurationToAllPages(): void {
  const current = fresh();
  if (!current) return;
  const duration = pageDuration(current.page);
  const pages = current.doc.pages.map((page) => (pageDuration(page) === duration ? page : { ...page, duration }));
  if (pages.every((page, index) => page === current.doc.pages[index])) return;
  applyDocument({ ...current.doc, pages });
  toastSuccess(t.animation.durationApplied);
}

// ---- Fotogramas clave ----

/** Añade un fotograma clave en el cabezal con la pose que ya tiene el objeto ahí. */
export function addKeyframeAtPlayhead(objectId: string): void {
  const time = useAnimation.getState().time;
  let created = '';
  updateAnimation(objectId, (animation, duration) => {
    const result = addKeyframe(animation, time, newId(), duration);
    created = result.id;
    return result.animation;
  });
  if (created) useAnimation.setState({ keyframe: { objectId, id: created }, previewing: true });
  else toastErrorText(t.animation.keyframeLimit);
}

export function changeKeyframe(objectId: string, id: string, patch: Partial<Omit<Keyframe, 'id'>>, key?: StepKey): void {
  updateAnimation(objectId, (animation, duration) => patchKeyframe(animation, id, patch, duration), key);
}

export function deleteKeyframe(objectId: string, id: string): void {
  updateAnimation(objectId, (animation) => removeKeyframe(animation, id));
  const selected = useAnimation.getState().keyframe;
  if (selected?.id === id) useAnimation.setState({ keyframe: null });
}

// ---- Vídeo ----

export function insertVideo(asset: AssetRecord, at?: { x: number; y: number }): void {
  const duration = Math.max(1, Math.round(asset.duration ?? 1000));
  insertObjectAt(
    (base) =>
      ({
        ...base,
        type: 'video',
        src: assetRef(asset.id),
        fit: 'contain',
        trimStart: 0,
        trimEnd: duration,
        sourceDuration: duration,
        muted: false,
        volume: 1,
        loop: false,
      }) satisfies VideoObject,
    asset.name,
    asset.width ?? 1280,
    asset.height ?? 720,
    at,
  );
}

// ---- Audio ----

/** Pone un audio en el diseño, empezando con la página actual. */
export function addAudioClip(asset: AssetRecord): void {
  const current = fresh();
  if (!current) return;
  const index = current.doc.pages.findIndex((page) => page.id === current.page.id);
  const start = pageOffsets(current.doc)[index] ?? 0;
  const clip = newClip({ id: newId(), name: asset.name, src: assetRef(asset.id), start, sourceDuration: Math.max(100, Math.round(asset.duration ?? 1000)) });
  const next = addClip(current.doc, clip);
  if (!next) {
    toastErrorText(t.errors['audio-limit']);
    return;
  }
  applyDocument(next);
  useAnimation.setState({ audioClip: clip.id, open: true });
  useEditor.setState({ selection: [] });
  toastSuccess(t.animation.audioAdded(asset.name));
}

export function changeAudioClip(id: string, patch: Partial<Omit<AudioClip, 'id' | 'src' | 'sourceDuration'>>, key?: StepKey): void {
  const current = fresh();
  if (!current) return;
  const next = patchClip(current.doc, id, patch);
  if (next !== current.doc) applyDocument(next, key ? { key } : {});
}

export function deleteAudioClip(id: string): void {
  const current = fresh();
  if (!current) return;
  const next = removeClip(current.doc, id);
  if (next === current.doc) return;
  applyDocument(next);
  if (useAnimation.getState().audioClip === id) useAnimation.setState({ audioClip: null });
}
