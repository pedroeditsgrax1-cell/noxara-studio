// Sesión de edición de un proyecto: abre, guarda, recupera y resuelve conflictos.
// Aquí vive la regla central: todo cambio pasa por `applyDocument`.
import { collectEditAssetIds, type NoxaraDocument } from '../../core/document/model';
import { renumberPages } from '../../core/document/pages';
import { newId } from '../../core/ids';
import { History, type StepKey } from '../../editor-engine/history';
import type { EditorEngine } from '../../editor-engine';
import { buildThumbnail } from '../../features/projects/thumbnails';
import { t } from '../../i18n/es-MX';
import { releaseOrphanMasks } from '../../storage/assets';
import { clearDraftSync, discardDraft, readDraft, writeDraft, writeDraftSync } from '../../storage/drafts';
import { getDocument, getProject, markOpened, saveDocument } from '../../storage/projects';
import type { DraftRecord, ProjectMeta } from '../../storage/types';
import { addVersion } from '../../storage/versions';
import { stopPreview, useAnimation } from '../animation';
import { applyProjectMeta, mutate, useData } from '../data';
import { announceChange } from '../sync';
import { toastError, toastSuccess, useToasts } from '../toasts';
import { Autosaver, type SaveOutcome } from './autosave';
import { INITIAL_EDITOR_STATE, currentPage, useEditor, useLiveGeometry } from './store';

interface Snapshot {
  doc: NoxaraDocument;
  pageId: string | null;
  selection: string[];
}

interface Runtime {
  projectId: string;
  sessionId: string;
  history: History<Snapshot>;
  autosaver: Autosaver;
  baseRevision: number;
  saving: boolean;
  /** La persona eligió conservar su versión: el próximo guardado sobrescribe. */
  overwrite: boolean;
  /** Al cerrar no hay tiempo de preparar la miniatura con imágenes. */
  fastSave: boolean;
  draftBusy: boolean;
  draftQueued: boolean;
  /** Documento final al cerrar: el estado ya se limpió cuando corre el último guardado. */
  finalDoc: NoxaraDocument | null;
  stopWatching: () => void;
}

const RESUME_AFTER_LEAVE_MS = 1500;

let runtime: Runtime | null = null;
let engine: EditorEngine | null = null;
let closing: Promise<void> = Promise.resolve();
// Cada apertura o cierre invalida las aperturas que aún estaban en camino.
let openTicket = 0;

export function attachEngine(next: EditorEngine | null): void {
  engine = next;
}

export function getEngine(): EditorEngine | null {
  return engine;
}

function snapshot(): Snapshot | null {
  const { doc, pageId, selection } = useEditor.getState();
  return doc ? { doc, pageId, selection } : null;
}

function syncHistoryFlags(): void {
  useEditor.setState({ canUndo: runtime?.history.canUndo ?? false, canRedo: runtime?.history.canRedo ?? false });
}

// ---- Borradores ----

function draftRecord(active: Runtime, doc: NoxaraDocument): DraftRecord {
  return {
    projectId: active.projectId,
    sessionId: active.sessionId,
    seq: active.autosaver.currentSeq,
    baseRevision: active.baseRevision,
    savedAt: Date.now(),
    doc,
  };
}

/** Escribe el último estado; si llegan más cambios mientras tanto, solo el más reciente. */
function queueDraft(active: Runtime): void {
  if (active.draftBusy) {
    active.draftQueued = true;
    return;
  }
  const doc = useEditor.getState().doc;
  if (!doc || runtime !== active) return;
  active.draftBusy = true;
  void writeDraft(draftRecord(active, doc))
    .catch(() => undefined)
    .finally(() => {
      active.draftBusy = false;
      if (active.draftQueued) {
        active.draftQueued = false;
        queueDraft(active);
      }
    });
}

// ---- Cambios ----

/**
 * Mejora, bloque 4: al añadir o editar algo, el lienzo del video vuelve a modo edición (sin el
 * fotograma de la vista previa encima), así se ve lo nuevo. La reproducción se para.
 */
function leavePreview(): void {
  const animation = useAnimation.getState();
  if (animation.previewing || animation.playing) stopPreview();
}

interface ApplyOptions {
  key?: StepKey | null;
  selection?: string[];
  pageId?: string;
}

/**
 * Único camino de cualquier cambio del documento: un paso de historial, autoguardado
 * y borrador. Los cambios que vienen de un panel cierran antes la edición de texto.
 */
export function applyDocument(next: NoxaraDocument, options: ApplyOptions = {}): void {
  const active = runtime;
  const before = snapshot();
  if (!active || !before || useEditor.getState().readOnly) return;
  // Los números de página automáticos siempre dicen dónde están (pegar, duplicar, mover…).
  const doc = renumberPages(next);
  active.history.record(before, options.key ?? null);
  leavePreview();
  useEditor.setState({
    doc,
    ...(options.pageId ? { pageId: options.pageId } : {}),
    ...(options.selection ? { selection: options.selection } : {}),
  });
  syncHistoryFlags();
  active.autosaver.markDirty();
  queueDraft(active);
}

export function restoreStep(direction: 'undo' | 'redo'): void {
  const active = runtime;
  const current = snapshot();
  if (!active || !current || useEditor.getState().readOnly) return;
  engine?.finishTextEditing();
  const latest = snapshot() ?? current;
  const target = direction === 'undo' ? active.history.undo(latest) : active.history.redo(latest);
  if (!target) return;
  const page = target.doc.pages.find((item) => item.id === target.pageId) ?? target.doc.pages[0];
  leavePreview();
  useEditor.setState({ doc: target.doc, pageId: page?.id ?? null, selection: target.selection });
  syncHistoryFlags();
  active.autosaver.markDirty();
  queueDraft(active);
}

// ---- Guardado ----

function contentKey(doc: NoxaraDocument): string {
  return JSON.stringify([doc.width, doc.height, doc.pages]);
}

async function sameContent(doc: NoxaraDocument): Promise<boolean> {
  const stored = await getDocument(doc.id);
  return stored !== undefined && contentKey(stored) === contentKey(doc);
}

async function persist(active: Runtime, seq: number): Promise<SaveOutcome> {
  const doc = active.finalDoc ?? useEditor.getState().doc;
  if (!doc) return 'saved';
  active.saving = true;
  try {
    const thumbnail = active.fastSave ? undefined : await buildThumbnail(doc).catch(() => undefined);
    const result = await saveDocument(doc, {
      baseRevision: active.overwrite ? null : active.baseRevision,
      thumbnail,
      sessionId: active.sessionId,
      seq,
    });
    if (result.status === 'conflict') {
      // Dos pestañas que recuperan el mismo borrador (por ejemplo, tras un apagón) no
      // discrepan en nada: no hay nada que elegir.
      if (!(await sameContent(doc))) return 'conflict';
      active.baseRevision = result.meta.revision ?? 0;
      return await persist(active, seq);
    }
    active.overwrite = false;
    active.baseRevision = result.meta.revision ?? 0;
    if (seq === active.autosaver.currentSeq) clearDraftSync(active.projectId);
    applyProjectMeta(result.meta);
    announceChange();
    return 'saved';
  } finally {
    active.saving = false;
    void checkExternalChange(active);
  }
}

/** Si otra pestaña guardó y aquí no hay nada pendiente, se trae su versión. */
async function checkExternalChange(active: Runtime): Promise<void> {
  if (runtime !== active || active.saving) return;
  const meta = useData.getState().projects.find((project) => project.id === active.projectId);
  if (!meta || (meta.revision ?? 0) <= active.baseRevision) return;
  if (active.autosaver.isDirty) {
    // Se resuelve al guardar, con el diálogo de conflicto.
    return;
  }
  const doc = await getDocument(active.projectId).catch(() => undefined);
  const fresh = await getProject(active.projectId).catch(() => undefined);
  if (!doc || !fresh || runtime !== active || active.autosaver.isDirty) return;
  replaceDocument(active, doc, fresh);
  toastSuccess(t.editor.save.updatedElsewhere);
}

/** Sustituye el contenido por el guardado, deshacible y sin marcarlo como pendiente. */
function replaceDocument(active: Runtime, doc: NoxaraDocument, meta: ProjectMeta): void {
  const before = snapshot();
  if (before) active.history.record(before);
  const state = useEditor.getState();
  const stillThere = doc.pages.some((page) => page.id === state.pageId);
  active.baseRevision = meta.revision ?? 0;
  useEditor.setState({ doc, pageId: stillThere ? state.pageId : (doc.pages[0]?.id ?? null), selection: [] });
  syncHistoryFlags();
}

function startWatching(active: Runtime): () => void {
  const onHidden = () => {
    if (document.visibilityState !== 'hidden') return;
    engine?.flushText();
    void active.autosaver.flush();
  };
  const onLeave = () => {
    engine?.flushText();
    active.fastSave = true;
    const doc = useEditor.getState().doc;
    if (doc && active.autosaver.isDirty) writeDraftSync(draftRecord(active, doc));
    void active.autosaver.flush();
    // Si la página sigue viva es que la persona canceló el cierre.
    window.setTimeout(() => {
      active.fastSave = false;
    }, RESUME_AFTER_LEAVE_MS);
  };
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    onLeave();
    const { saveStatus } = useEditor.getState();
    if (saveStatus === 'error' || saveStatus === 'conflict') event.preventDefault();
  };
  // La página puede volver de la caché del navegador: entonces hay tiempo otra vez.
  const onPageShow = () => {
    active.fastSave = false;
  };
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onBeforeUnload);
  window.addEventListener('pageshow', onPageShow);
  const stopData = useData.subscribe(() => {
    void checkExternalChange(active);
    const meta = useData.getState().projects.find((project) => project.id === active.projectId);
    if (meta) syncReadOnly(meta);
  });
  return () => {
    document.removeEventListener('visibilitychange', onHidden);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('beforeunload', onBeforeUnload);
    window.removeEventListener('pageshow', onPageShow);
    stopData();
  };
}

function syncReadOnly(meta: ProjectMeta): void {
  const readOnly = meta.trashedAt !== null;
  if (useEditor.getState().readOnly === readOnly) return;
  if (readOnly) engine?.finishTextEditing();
  useEditor.setState({ readOnly, selection: [] });
}

// ---- Abrir y cerrar ----

export type OpenResult = 'ready' | 'missing' | 'cancelled';

function notice(message: string, action?: { label: string; run: () => void }): void {
  useToasts.getState().push({ kind: 'success', message, action });
}

/** Aplica lo que quedó sin guardar en una sesión anterior. */
async function recoverDraft(active: Runtime, meta: ProjectMeta, stored: NoxaraDocument): Promise<void> {
  const draft = await readDraft(active.projectId).catch(() => undefined);
  if (!draft || meta.trashedAt !== null) return;
  // El guardado llegó a tiempo y solo faltó borrar el borrador: no hay nada que recuperar.
  if (contentKey(draft.doc) === contentKey(stored)) {
    await discardDraft(active.projectId);
    return;
  }
  if (draft.baseRevision === active.baseRevision) {
    applyDocument({ ...draft.doc, name: meta.name });
    notice(t.editor.save.recovered, { label: t.common.undo, run: () => restoreStep('undo') });
    return;
  }
  // Se editó sobre algo que ya cambió: no se pisa, se guarda como versión.
  const thumbnail = await buildThumbnail(draft.doc).catch(() => '');
  await addVersion(draft.doc, 'recovery', thumbnail);
  await discardDraft(active.projectId);
  notice(t.editor.save.recoveredAsVersion);
}

export async function openSession(id: string): Promise<OpenResult> {
  openTicket += 1;
  const ticket = openTicket;
  await closing;
  const [meta, doc] = await Promise.all([getProject(id), getDocument(id)]);
  if (ticket !== openTicket) return 'cancelled';
  if (!meta || !doc) return 'missing';

  const active: Runtime = {
    projectId: id,
    sessionId: newId(12),
    history: new History<Snapshot>(),
    autosaver: new Autosaver({
      save: (seq) => persist(active, seq),
      isBlocked: () => engine?.isInteracting() === true,
      onStatus: (saveStatus, saveError) => {
        if (runtime === active) useEditor.setState({ saveStatus, saveError });
      },
    }),
    baseRevision: meta.revision ?? 0,
    saving: false,
    overwrite: false,
    fastSave: false,
    draftBusy: false,
    draftQueued: false,
    finalDoc: null,
    stopWatching: () => undefined,
  };
  runtime = active;
  useEditor.setState({
    ...INITIAL_EDITOR_STATE,
    projectId: id,
    doc,
    pageId: doc.pages[0]?.id ?? null,
    readOnly: meta.trashedAt !== null,
  });
  active.stopWatching = startWatching(active);
  await recoverDraft(active, meta, doc).catch(toastError);
  // Al abrir el historial está vacío: las máscaras de una sesión que se cerró de golpe (pestaña
  // cerrada, recarga) y que ya nadie usa se limpian aquí. Lo que hay en pantalla se respeta.
  const current = useEditor.getState().doc;
  if (current && runtime === active) void releaseOrphanMasks(id, collectEditAssetIds(current)).catch(() => undefined);
  if (meta.trashedAt === null) void mutate(() => markOpened(id)).catch(() => undefined);
  return 'ready';
}

export function closeSession(id: string): void {
  openTicket += 1;
  const active = runtime;
  if (!active || active.projectId !== id) return;
  active.stopWatching();
  engine?.finishTextEditing();
  active.finalDoc = useEditor.getState().doc;
  closing = closing.then(async () => {
    // Si no se pudo guardar, el borrador queda para la próxima vez que se abra.
    await active.autosaver.flush().catch(() => undefined);
    active.autosaver.close();
    // Con todo guardado y el historial cerrado, las máscaras que ya no usa nadie sobran.
    if (!active.autosaver.isDirty) await releaseOrphanMasks(active.projectId).catch(() => undefined);
  });
  runtime = null;
  useEditor.setState(INITIAL_EDITOR_STATE);
  useLiveGeometry.setState({ geometry: null });
}

/** Asegura que lo editado está en la base antes de exportar, duplicar o similares. */
export async function flushNow(): Promise<void> {
  engine?.flushText();
  await runtime?.autosaver.flush();
}

export function retrySave(): void {
  runtime?.autosaver.retry();
}

// ---- Conflictos entre pestañas ----

/** Conserva lo de esta pestaña. Lo que guardó la otra queda como versión. */
export function resolveKeepMine(): void {
  const active = runtime;
  if (!active) return;
  active.overwrite = true;
  useEditor.setState({ saveStatus: 'pending', saveError: null });
  active.autosaver.resume();
}

/** Trae lo de la otra pestaña. Lo de esta queda como versión. */
export async function resolveUseTheirs(): Promise<void> {
  const active = runtime;
  const mine = useEditor.getState().doc;
  if (!active || !mine) return;
  try {
    const [doc, meta] = await Promise.all([getDocument(active.projectId), getProject(active.projectId)]);
    if (!doc || !meta) return;
    await addVersion(mine, 'conflict', await buildThumbnail(mine).catch(() => ''));
    replaceDocument(active, doc, meta);
    active.autosaver.markClean();
    await discardDraft(active.projectId);
  } catch (error) {
    toastError(error);
  }
}

// ---- Versiones ----

/** Crea una versión de lo actual a petición de la persona. */
export async function saveVersionNow(): Promise<boolean> {
  const active = runtime;
  try {
    await flushNow();
    const doc = useEditor.getState().doc;
    if (!active || !doc) return false;
    await addVersion(doc, 'manual', await buildThumbnail(doc).catch(() => ''));
    return true;
  } catch (error) {
    toastError(error);
    return false;
  }
}

/** Restaura una versión: antes guarda lo actual como otra versión, y se puede deshacer. */
export async function restoreVersion(version: NoxaraDocument): Promise<boolean> {
  const active = runtime;
  try {
    await flushNow();
    const doc = useEditor.getState().doc;
    if (!active || !doc) return false;
    await addVersion(doc, 'before-restore', await buildThumbnail(doc).catch(() => ''));
    const restored = { ...doc, width: version.width, height: version.height, pages: version.pages };
    const page = currentPage(useEditor.getState());
    const stillThere = restored.pages.some((item) => item.id === page?.id);
    engine?.finishTextEditing();
    applyDocument(restored, {
      selection: [],
      pageId: stillThere ? page?.id : restored.pages[0]?.id,
    });
    return true;
  } catch (error) {
    toastError(error);
    return false;
  }
}
