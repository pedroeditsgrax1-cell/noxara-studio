// Verbos de «Eliminar objetos»: procesar (clásico o IA) con avance y cancelación, revisar el
// resultado y aceptarlo (un paso de historial) o descartarlo. El original nunca se toca.
import { AiInpaintClient } from '../../ai/inpaint-client';
import { assetIdFromRef, assetRef } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { newId } from '../../core/ids';
import { ProcessCancelled } from '../../core/photo/pipeline';
import { retouchFormat, retouchOf, type PhotoEdit, type RetouchFormat } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { useEditor } from '../../state/editor/store';
import { commitEdit, visibleEdit } from '../../state/photo/actions';
import { retouchSelection } from '../../state/retouch/selection';
import { useRetouch } from '../../state/retouch/store';
import { toastError, toastErrorText } from '../../state/toasts';
import { addAssets, getAsset } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { RETOUCH_SIDE, type PhotoRenderer } from '../photo/renderer';

let renderer: PhotoRenderer | null = null;
let ai: AiInpaintClient | null = null;
let cancelCurrent: (() => void) | null = null;

/** El modo foto registra aquí su vista: el relleno clásico usa su mismo Worker. */
export function setRetouchRenderer(next: PhotoRenderer | null): void {
  if (renderer !== next) {
    cancelRetouch();
    discardPreview();
  }
  renderer = next;
}

/** Al salir de la foto: se para todo y se cierra el Worker de IA (y su memoria). */
export function disposeRetouchRuntime(): void {
  cancelRetouch();
  ai?.dispose();
  ai = null;
}

export function cancelRetouch(): void {
  const cancel = cancelCurrent;
  cancelCurrent = null;
  cancel?.();
}

export function discardPreview(): void {
  const preview = useRetouch.getState().preview;
  preview?.bitmap.close();
  useRetouch.setState({ preview: null, phase: 'select', compare: false, progress: 0, stage: null });
}

async function loadPatch(edit: PhotoEdit): Promise<{ blob: Blob; rect: PhotoEdit['crop']; format: RetouchFormat } | null> {
  const retouch = retouchOf(edit);
  const id = retouch ? assetIdFromRef(retouch.src) : null;
  if (!retouch || !id) return null;
  const asset = await getAsset(id);
  if (!asset) throw new NoxaraError('noxara-missing-asset');
  return { blob: asset.blob, rect: retouch.rect, format: retouchFormat(retouch) };
}

/** Procesa la selección con el método elegido y deja el resultado en vista previa. */
export async function runRetouch(): Promise<void> {
  const state = useRetouch.getState();
  if (state.phase !== 'select' || !renderer) return;
  if (state.empty) {
    toastErrorText(t.errors['retouch-empty']);
    return;
  }
  const selection = retouchSelection.snapshot();
  if (!selection) return;
  const edit = visibleEdit();
  const baseSrc = retouchOf(edit)?.src ?? null;
  const method = state.method;
  const started = performance.now();
  useRetouch.setState({ phase: 'processing', progress: 0, stage: null, backend: null, startedAt: Date.now(), notice: null });
  let cancelled = false;
  try {
    let result: { blob: Blob; rect: PhotoEdit['crop']; format: RetouchFormat; width: number; height: number; backend: 'webgpu' | 'wasm' | null };
    if (method === 'classic' || method === 'erase') {
      const job = renderer.retouch(edit, selection, (value) => useRetouch.setState({ progress: value }), method === 'erase' ? 'erase' : 'fill');
      cancelCurrent = () => {
        cancelled = true;
        job.cancel();
      };
      result = { ...(await job.promise), backend: null };
    } else {
      const original = renderer.originalBlob;
      if (!original) throw new NoxaraError('photo-failed');
      ai ??= new AiInpaintClient();
      const client = ai;
      cancelCurrent = () => {
        cancelled = true;
        client.cancel();
      };
      const patch = await loadPatch(edit);
      const stages = { model: 0.1, prepare: 0.25, infer: 0.35, merge: 0.9 } as const;
      result = await client.run({ original, side: RETOUCH_SIDE, patch, selection }, (stage, backend) =>
        useRetouch.setState({ stage, backend, progress: stages[stage] }),
      );
    }
    cancelCurrent = null;
    // La vista previa es la foto ya compuesta, con el mismo código que el lienzo y el PNG.
    const view = renderer ? await renderer.previewRetouch(edit, result) : null;
    if (!view) throw new NoxaraError('photo-failed');
    const bitmap = view.bitmap;
    if (useRetouch.getState().phase !== 'processing') {
      bitmap.close();
      return;
    }
    useRetouch.setState({
      phase: 'preview',
      progress: 1,
      compare: false,
      preview: {
        bitmap,
        blob: result.blob,
        rect: result.rect,
        format: result.format,
        width: result.width,
        height: result.height,
        method,
        backend: result.backend,
        baseSrc,
        seconds: (performance.now() - started) / 1000,
      },
    });
  } catch (error) {
    cancelCurrent = null;
    useRetouch.setState({ phase: 'select', progress: 0, stage: null });
    if (cancelled || error instanceof ProcessCancelled || (error instanceof NoxaraError && error.code === 'retouch-cancelled')) {
      useRetouch.setState({ notice: t.errors['retouch-cancelled'] });
      return;
    }
    if (error instanceof Error && error.message === 'EmptySelection') {
      toastErrorText(t.errors['retouch-empty']);
      return;
    }
    if (error instanceof NoxaraError) toastError(error);
    else toastErrorText(method === 'ai' ? t.errors['ai-failed'] : t.errors['photo-failed']);
  }
}

/** Guarda el resultado como recurso propio de la edición y lo aplica: un paso de historial. */
export async function acceptPreview(): Promise<void> {
  const { preview } = useRetouch.getState();
  const projectId = useEditor.getState().projectId;
  if (!preview || !projectId) return;
  const current = visibleEdit();
  if ((retouchOf(current)?.src ?? null) !== preview.baseSrc) {
    // La foto cambió mientras se revisaba (por ejemplo, se deshizo algo): el resultado ya no vale.
    discardPreview();
    toastErrorText(t.retouch.stale);
    return;
  }
  const record: AssetRecord = {
    id: newId(),
    name: t.retouch.assetName,
    type: 'image/png',
    category: 'other',
    size: preview.blob.size,
    width: preview.width,
    height: preview.height,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'project',
    blob: preview.blob,
    role: 'retouch',
    ownerId: projectId,
  };
  try {
    await addAssets([record]);
  } catch (error) {
    toastError(error);
    return;
  }
  commitEdit({ ...current, retouch: { src: assetRef(record.id), rect: preview.rect, format: preview.format } });
  discardPreview();
  retouchSelection.restart();
  useRetouch.setState({ notice: t.retouch.applied });
}

/** Quita todo lo eliminado: la foto vuelve a verse como el original. Se puede deshacer. */
export function removeRetouch(): void {
  const current = visibleEdit();
  if (!retouchOf(current)) return;
  discardPreview();
  commitEdit({ ...current, retouch: null });
}
