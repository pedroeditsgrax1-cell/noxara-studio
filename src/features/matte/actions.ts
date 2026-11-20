// Verbos de «Quitar fondo».
// - En el modo foto: el modelo produce la máscara de la foto (Etapa 4) en modo «ocultar», que se
//   guarda como recurso y entra en el documento en un paso de historial. Es no destructiva: el
//   original no cambia, se deshace con Ctrl + Z y se retoca con el pincel de la máscara.
// - En la herramienta propia: el resultado es un PNG con el fondo transparente, que se descarga o
//   se guarda en la biblioteca como imagen nueva.
import { MatteClient } from '../../ai/matte-client';
import { storedModel } from '../../ai/model-store';
import { ISNET_MODEL } from '../../ai/models';
import { MAX_ASSET_BYTES } from '../../core/assets/types';
import { assetIdFromRef, assetRef } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { newId } from '../../core/ids';
import { editorMaskSize } from '../../core/matte/size';
import { fitName } from '../../core/names';
import { neutralEdit, retouchFormat, retouchOf } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { mutate } from '../../state/data';
import { useEditor } from '../../state/editor/store';
import { INITIAL_MATTE_STATE, useMatte } from '../../state/matte/store';
import { commitEdit, currentTarget } from '../../state/photo/actions';
import { toastError } from '../../state/toasts';
import { addAssets } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { downloadBlob } from '../../ui/download';
import { errorText, loadImageSource, type ImageOrigin, type ImageSource } from '../ai/source';

let client: MatteClient | null = null;
let cancelled = false;
let openTicket = 0;

export function cancelMatte(): void {
  if (useMatte.getState().phase !== 'processing') return;
  cancelled = true;
  client?.cancel();
}

/** Al salir (de la herramienta o del modo foto): se para todo y se suelta el modelo de la memoria. */
export function closeMatte(): void {
  openTicket += 1;
  cancelMatte();
  client?.dispose();
  client = null;
  useMatte.setState({ ...INITIAL_MATTE_STATE, refine: useMatte.getState().refine });
}

async function hasModel(): Promise<boolean> {
  return (await storedModel(ISNET_MODEL).catch(() => null)) !== null;
}

/** Pasa el modelo. Quien llama deja `phase` en 'idle' cuando el resultado ya está guardado. */
async function runModel(source: Blob, request: { mask: { width: number; height: number } | null; cutout: boolean }) {
  client ??= new MatteClient();
  const { refine } = useMatte.getState();
  return client.run({ source, refine, ...request }, (progress) => useMatte.setState({ stage: progress.stage, backend: progress.backend }));
}

function begin(): void {
  cancelled = false;
  useMatte.setState({ phase: 'processing', stage: 'model', backend: null, startedAt: Date.now(), notice: null });
}

function end(): void {
  useMatte.setState({ phase: 'idle', stage: null });
}

function failed(error: unknown): void {
  if (cancelled || (error instanceof NoxaraError && error.code === 'matte-cancelled')) {
    useMatte.setState({ notice: t.errors['matte-cancelled'] });
    return;
  }
  if (error instanceof NoxaraError && error.code === 'matte-empty') {
    useMatte.setState({ notice: t.errors['matte-empty'] });
    return;
  }
  toastError(error instanceof NoxaraError ? error : new NoxaraError('matte-failed'));
}

// ——— Modo foto ———

/** Máscara del fondo de la foto que se edita (blanco = fondo), a la medida del pincel del modo foto. */
interface BackgroundMask {
  blob: Blob;
  width: number;
  height: number;
  backend: Awaited<ReturnType<typeof runModel>>['backend'];
  seconds: number;
}

/**
 * Pasa el modelo por la foto que se edita y devuelve la máscara de su fondo. La usan «Quitar
 * fondo» (que la guarda como máscara) y el Borrador (que la suma a lo borrado). Quien llama
 * comprueba que la foto no cambió mientras tanto con `sameSubject`.
 */
async function photoBackgroundMask(): Promise<{ mask: BackgroundMask; src: string; patchSrc: string | null } | null> {
  const resolved = currentTarget();
  const assetId = resolved ? assetIdFromRef(resolved.src) : null;
  if (!resolved || !assetId || useMatte.getState().phase !== 'idle') return null;
  const patch = retouchOf(resolved.edit);
  const patchId = patch ? assetIdFromRef(patch.src) : null;
  const started = performance.now();
  // «Procesando» desde el primer momento: el botón no admite un segundo clic.
  begin();
  try {
    if (!(await hasModel())) throw new NoxaraError('ai-no-model');
    // El modelo ve la foto como se ve antes de editarla: el original con lo eliminado ya quitado.
    const origin: ImageOrigin = { kind: 'photo', assetId, patch: patch && patchId ? { assetId: patchId, rect: patch.rect, format: retouchFormat(patch) } : null };
    const source = await loadImageSource(origin, 'matte-svg');
    const output = await runModel(source.blob, { mask: editorMaskSize(source.width / source.height), cutout: false });
    if (!output.mask) throw new NoxaraError('matte-failed');
    return {
      mask: { blob: output.mask, width: output.width, height: output.height, backend: output.backend, seconds: (performance.now() - started) / 1000 },
      src: resolved.src,
      patchSrc: patch?.src ?? null,
    };
  } catch (error) {
    failed(error);
    return null;
  } finally {
    end();
  }
}

/** Si la foto cambió mientras se procesaba (deshacer, otra pestaña), el resultado ya no vale. */
function sameSubject(result: { src: string; patchSrc: string | null }): boolean {
  const now = currentTarget();
  const same = now !== null && now.src === result.src && (retouchOf(now.edit)?.src ?? null) === result.patchSrc;
  if (!same) useMatte.setState({ notice: t.matte.stale });
  return same;
}

/** Para el Borrador: la máscara del fondo (blanco = fondo) si la foto sigue siendo la misma. */
export async function backgroundMaskForEraser(): Promise<BackgroundMask | null> {
  const result = await photoBackgroundMask();
  return result && sameSubject(result) ? result.mask : null;
}

/** Quita el fondo de la foto que se edita: su máscara pasa a ser la del fondo. */
export async function runPhotoMatte(): Promise<boolean> {
  const projectId = useEditor.getState().projectId;
  if (!projectId) return false;
  const result = await photoBackgroundMask();
  if (!result || !sameSubject(result)) return false;
  const output = result.mask;
  const now = currentTarget();
  if (!now) return false;
  try {
    const record: AssetRecord = {
      id: newId(),
      name: t.matte.maskName,
      type: 'image/png',
      category: 'other',
      size: output.blob.size,
      width: output.width,
      height: output.height,
      favorite: false,
      folderId: null,
      createdAt: Date.now(),
      origin: 'project',
      blob: output.blob,
      role: 'mask',
      ownerId: projectId,
    };
    await addAssets([record]);
    const edit = now.edit ?? neutralEdit();
    // Un solo paso de historial; el modo «ocultar» deja ver el sujeto y oculta el fondo.
    commitEdit({ ...edit, mask: { src: assetRef(record.id), inverted: false, mode: 'hide' } });
    useMatte.setState({ notice: t.matte.applied(output.seconds.toFixed(1), output.backend), backend: output.backend });
    return true;
  } catch (error) {
    failed(error);
    return false;
  }
}

// ——— Herramienta propia ———

async function open(origin: ImageOrigin, file?: File): Promise<void> {
  const ticket = ++openTicket;
  cancelMatte();
  useMatte.setState({ status: 'loading', source: null, error: null, result: null, notice: null, showBefore: false });
  try {
    const source = await loadImageSource(origin, 'matte-svg', file);
    if (ticket !== openTicket) return;
    useMatte.setState({ status: 'ready', source });
  } catch (error) {
    if (ticket !== openTicket) return;
    useMatte.setState({ status: 'error', error: errorText(error, 'matte-failed') });
  }
}

export const openMatteAsset = (assetId: string) => open({ kind: 'asset', assetId });
export const openMatteFile = (file: File) => open({ kind: 'file' }, file);

export async function runPageMatte(): Promise<boolean> {
  const { source, phase } = useMatte.getState();
  if (!source || phase !== 'idle') return false;
  const started = performance.now();
  begin();
  try {
    if (!(await hasModel())) throw new NoxaraError('ai-no-model');
    const output = await runModel(source.blob, { mask: null, cutout: true });
    if (!output.cutout || useMatte.getState().source !== source) return false;
    useMatte.setState({
      result: { blob: output.cutout, width: output.width, height: output.height, seconds: (performance.now() - started) / 1000, backend: output.backend, coverage: output.coverage, refine: useMatte.getState().refine },
      showBefore: false,
    });
    return true;
  } catch (error) {
    failed(error);
    return false;
  } finally {
    end();
  }
}

function resultName(source: ImageSource): string {
  return fitName(t.matte.assetName(source.name), t.library.importedAssetName);
}

export function downloadCutout(): void {
  const { result, source } = useMatte.getState();
  if (!result || !source) return;
  downloadBlob(result.blob, `${resultName(source).replace(/[\\/:*?"<>|]+/g, '-')}.png`);
  useMatte.setState({ notice: t.matte.downloaded });
}

/** Guarda el PNG sin fondo en la biblioteca como imagen nueva. El original no se toca. */
export async function saveCutout(): Promise<AssetRecord | null> {
  const { result, source } = useMatte.getState();
  if (!result || !source || result.savedId) return null;
  const record: AssetRecord = {
    id: newId(),
    name: resultName(source),
    type: 'image/png',
    category: 'photo',
    size: result.blob.size,
    width: result.width,
    height: result.height,
    favorite: false,
    folderId: null,
    createdAt: Date.now(),
    origin: 'library',
    blob: result.blob,
  };
  if (record.size > MAX_ASSET_BYTES) throw new NoxaraError('upscale-asset-too-large');
  await mutate(() => addAssets([record]));
  useMatte.setState({ result: { ...result, savedId: record.id }, notice: t.matte.saved });
  return record;
}
