// Verbos de «Expandir imagen»: abrir la imagen, elegir cuánto lienzo nuevo añadir, reconstruirlo
// (con IA o con el relleno clásico) con avance y cancelación, y aplicar, guardar o descargar.
import { ExpandClient } from '../../ai/expand-client';
import { storedModel } from '../../ai/model-store';
import { LAMA_MODEL } from '../../ai/models';
import { MAX_ASSET_BYTES } from '../../core/assets/types';
import { assetIdFromRef, assetRef } from '../../core/document/model';
import { findObject } from '../../core/document/tree';
import { NoxaraError } from '../../core/errors';
import { cleanMargins, expandIssues, expandedSize, type ExpandMargins, type ExpandMethod } from '../../core/expand/plan';
import { newId } from '../../core/ids';
import { fitName } from '../../core/names';
import { retouchOf } from '../../core/photo/types';
import { boxAfterCrop, carryEdit } from '../../core/upscale/carry';
import { t } from '../../i18n/es-MX';
import { mutate } from '../../state/data';
import { patchObject, setBackground } from '../../state/editor/actions';
import { currentPage, useEditor } from '../../state/editor/store';
import { INITIAL_EXPAND_STATE, useExpand, type ExpandResult } from '../../state/expand/store';
import { currentTarget } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { toastError, toastErrorText } from '../../state/toasts';
import { addAssets } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { downloadBlob } from '../../ui/download';
import { formatSize } from '../../ui/format';
import { errorText, loadImageSource, type ImageOrigin, type ImageSource } from '../ai/source';

let client: ExpandClient | null = null;
let cancelled = false;
let openTicket = 0;

async function open(origin: ImageOrigin, file?: File): Promise<void> {
  const ticket = ++openTicket;
  cancelExpand();
  useExpand.setState({ status: 'loading', source: null, error: null, result: null, margins: { ...INITIAL_EXPAND_STATE.margins }, preset: null });
  try {
    const source = await loadImageSource(origin, 'expand-svg', file);
    if (ticket !== openTicket) return;
    useExpand.setState({ status: 'ready', source });
  } catch (error) {
    if (ticket !== openTicket) return;
    useExpand.setState({ status: 'error', error: errorText(error, 'expand-failed') });
  }
}

export const openExpandAsset = (assetId: string) => open({ kind: 'asset', assetId });
export const openExpandFile = (file: File) => open({ kind: 'file' }, file);

/** La foto del diseño que se edita, con lo eliminado ya quitado. */
export function openExpandPhoto(assetId: string, patch: { assetId: string; rect: { x: number; y: number; width: number; height: number }; format: 1 | 2 } | null): Promise<void> {
  // El aviso se conserva: tras aplicar, la foto nueva se vuelve a abrir y el «aplicado» sigue visible.
  const notice = useExpand.getState().notice;
  return open({ kind: 'photo', assetId, patch }).then(() => useExpand.setState({ notice }));
}

export function setMargins(margins: ExpandMargins, preset: string | null = null): void {
  useExpand.setState({ margins: cleanMargins(margins), preset, notice: null });
}

export function setMethod(method: ExpandMethod): void {
  useExpand.setState({ method, notice: null });
}

export function cancelExpand(): void {
  if (useExpand.getState().phase !== 'processing') return;
  cancelled = true;
  client?.cancel();
}

export function closeExpand(): void {
  openTicket += 1;
  cancelExpand();
  client?.dispose();
  client = null;
  const { method, showFrame } = useExpand.getState();
  useExpand.setState({ ...INITIAL_EXPAND_STATE, method, showFrame });
}

/** Clave de lo pedido: si cambia después de expandir, el resultado ya no corresponde. */
export function expandKey(margins: ExpandMargins, method: ExpandMethod): string {
  const m = cleanMargins(margins);
  return `${m.left},${m.top},${m.right},${m.bottom}:${method}`;
}

export async function runExpand(): Promise<boolean> {
  const { source, margins, method, phase } = useExpand.getState();
  if (!source || phase !== 'idle') return false;
  const issues = expandIssues(source, margins);
  if (issues.length > 0) {
    toastErrorText(t.expand.issues[issues[0] as string] ?? t.errors['expand-failed']);
    return false;
  }
  client ??= new ExpandClient();
  cancelled = false;
  const started = performance.now();
  // «Procesando» desde el primer momento: el botón no admite un segundo clic.
  useExpand.setState({ phase: 'processing', progress: 0, stage: method === 'ai' ? 'model' : 'prepare', backend: null, tiles: null, startedAt: Date.now(), notice: null });
  try {
    if (method === 'ai' && !(await storedModel(LAMA_MODEL).catch(() => null))) throw new NoxaraError('ai-no-model');
    const clean = cleanMargins(margins);
    const output = await client.run({ source: source.blob, margins: clean, method }, (progress) =>
      useExpand.setState({ stage: progress.stage, backend: progress.backend, progress: progress.value, tiles: progress.tiles }),
    );
    if (useExpand.getState().source !== source) return false;
    const result: ExpandResult = {
      blob: output.blob,
      width: output.width,
      height: output.height,
      margins: clean,
      method,
      seconds: (performance.now() - started) / 1000,
      backend: output.backend,
      tiles: output.tiles,
      scale: output.scale,
    };
    useExpand.setState({ phase: 'idle', progress: 1, stage: null, result });
    return true;
  } catch (error) {
    useExpand.setState({ phase: 'idle', progress: 0, stage: null, tiles: null });
    if (cancelled || (error instanceof NoxaraError && error.code === 'expand-cancelled')) {
      useExpand.setState({ notice: t.errors['expand-cancelled'] });
      return false;
    }
    toastError(error instanceof NoxaraError ? error : new NoxaraError('expand-failed'));
    return false;
  }
}

function resultName(source: ImageSource, result: ExpandResult): string {
  return fitName(t.expand.assetName(source.name, formatSize(result.width, result.height)), t.library.importedAssetName);
}

export function downloadExpanded(): void {
  const { result, source } = useExpand.getState();
  if (!result || !source) return;
  downloadBlob(result.blob, `${resultName(source, result).replace(/[\\/:*?"<>|·]+/g, '-').replace(/\s+/g, ' ')}.png`);
  useExpand.setState({ notice: t.expand.downloaded });
}

async function saveRecord(source: ImageSource, result: ExpandResult): Promise<AssetRecord> {
  if (result.blob.size > MAX_ASSET_BYTES) throw new NoxaraError('upscale-asset-too-large');
  const record: AssetRecord = {
    id: newId(),
    name: resultName(source, result),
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
  await mutate(() => addAssets([record]));
  return record;
}

/** Herramienta propia: guarda el resultado en la biblioteca una sola vez. */
export async function saveExpanded(): Promise<AssetRecord | null> {
  const { result, source } = useExpand.getState();
  if (!result || !source || result.savedId) return null;
  const record = await saveRecord(source, result);
  useExpand.setState({ result: { ...result, savedId: record.id }, notice: t.expand.saved });
  return record;
}

/**
 * Modo foto: imagen nueva en la biblioteca y, en un solo paso de historial, la foto pasa a usarla.
 * Una imagen suelta crece hacia los lados: la foto de antes se queda donde estaba y a la misma
 * escala (como un recorte «hacia fuera»). Un marco o un fondo conservan su forma y la foto nueva
 * los llena. Se conservan la luz, el color, el filtro y los giros; el recorte, la perspectiva y la
 * máscara se quitan porque el contenido se movió dentro del cuadro.
 */
export async function applyExpandToPhoto(): Promise<void> {
  const { result, source } = useExpand.getState();
  const target = usePhoto.getState().target;
  const resolved = currentTarget();
  if (!result || !source || source.origin.kind !== 'photo' || !target || !resolved) return;
  const patchNow = retouchOf(resolved.edit);
  const same = assetIdFromRef(resolved.src) === source.origin.assetId && (patchNow ? assetIdFromRef(patchNow.src) : null) === (source.origin.patch?.assetId ?? null);
  if (!same) {
    toastErrorText(t.expand.gone);
    return;
  }
  let record: AssetRecord;
  try {
    record = await saveRecord(source, result);
  } catch (error) {
    toastError(error);
    return;
  }
  const src = assetRef(record.id);
  const edit = carryEdit(resolved.edit, { moved: true });
  if (target.kind === 'background') {
    const page = useEditor.getState().doc?.pages.find((item) => item.id === target.pageId);
    if (page?.background.type === 'image') setBackground({ ...page.background, src, edit });
  } else {
    const page = currentPage(useEditor.getState());
    const object = page ? findObject(page.objects, target.id) : undefined;
    const m = result.margins;
    const size = expandedSize(source, m);
    // La foto de antes es una «zona» del resultado que empieza fuera de él: un recorte con origen negativo.
    const box = object?.type === 'image' ? boxAfterCrop(object, source, resolved.edit ?? null, edit, { x: -m.left, y: -m.top, width: size.width, height: size.height }, size) : {};
    patchObject(target.id, { src, edit, ...box });
  }
  useExpand.setState({ result: null, notice: t.expand.applied });
}
