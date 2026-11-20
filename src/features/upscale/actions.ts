// Verbos de «Mejorar y ampliar»: abrir una imagen, ampliar (tradicional en el Worker de imagen o
// con IA en su propio Worker) con avance y cancelación, aplicar el resultado y descargarlo.
import { storedModel } from '../../ai/model-store';
import { SWIN2SR_MODEL } from '../../ai/models';
import { AiUpscaleClient } from '../../ai/upscale-client';
import { MAX_ASSET_BYTES, sniffImage } from '../../core/assets/types';
import { NoxaraError } from '../../core/errors';
import { ProcessCancelled } from '../../core/photo/pipeline';
import type { CropRect, RetouchFormat } from '../../core/photo/types';
import { estimateMemory, memoryRisk, upscaleIssues, AI_TILES, UPSCALE_LIMITS } from '../../core/upscale/limits';
import { resultFileName } from '../../core/upscale/file-name';
import { croppedSize, normalizeCrop, type PixelCrop } from '../../core/upscale/crop';
import { heightForWidth, planFor, settingsKey } from '../../core/upscale/plan';
import { ImagingClient } from '../../imaging/client';
import { t } from '../../i18n/es-MX';
import { askConfirm } from '../../state/dialogs';
import { INITIAL_UPSCALE_STATE, patchSettings, useUpscale, type UpscaleOrigin, type UpscaleResult } from '../../state/upscale/store';
import { toastError, toastErrorText } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { downloadBlob } from '../../ui/download';
import { formatBytes } from '../../ui/format';

let imaging: ImagingClient | null = null;
let ai: AiUpscaleClient | null = null;
let cancelCurrent: (() => void) | null = null;
/** Solo cuenta la última imagen pedida (abrir otra mientras se lee la anterior). */
let openTicket = 0;

const imagingClient = () => (imaging ??= new ImagingClient());

interface Loaded {
  original: Blob;
  patch: { blob: Blob; rect: CropRect; format: RetouchFormat } | null;
}

async function measure(blob: Blob): Promise<{ width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new NoxaraError('asset-damaged');
  }
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

async function openSource(origin: UpscaleOrigin, fallbackName: string, load: () => Promise<Loaded & { name?: string }>): Promise<void> {
  const ticket = ++openTicket;
  cancelUpscale();
  // El aviso se conserva: tras aplicar, la foto nueva se vuelve a abrir y el «aplicado» sigue visible.
  // El recorte es de cada imagen: una imagen nueva empieza sin él.
  useUpscale.setState((state) => ({
    status: 'loading',
    source: null,
    error: null,
    result: null,
    phase: 'idle',
    progress: 0,
    cropEditing: false,
    settings: { ...state.settings, crop: null },
  }));
  try {
    const { original, patch, name = fallbackName } = await load();
    if (original.type === 'image/svg+xml') throw new NoxaraError('upscale-svg');
    const size = await measure(original);
    if (size.width * size.height > UPSCALE_LIMITS.maxSourcePixels) throw new NoxaraError('upscale-source-too-large');
    // Con objetos eliminados se amplía lo que se ve: el original con ellos ya quitados.
    const blob = patch ? (await imagingClient().compose({ source: original, patch }).promise).blob : original;
    if (ticket !== openTicket) return;
    useUpscale.setState({ status: 'ready', source: { origin, name, blob, width: size.width, height: size.height } });
  } catch (error) {
    if (ticket !== openTicket) return;
    const message = error instanceof NoxaraError ? t.errors[error.code] : t.errors['upscale-failed'];
    useUpscale.setState({ status: 'error', error: message });
  }
}

async function assetBlob(id: string): Promise<{ blob: Blob; name: string }> {
  const asset = await getAsset(id);
  if (!asset) throw new NoxaraError('noxara-missing-asset');
  return { blob: asset.blob, name: asset.name };
}

/** Una foto del diseño, con su parche de objetos eliminados si lo tiene. Toma el nombre de su recurso. */
export function openPhotoSource(assetId: string, patch: { assetId: string; rect: CropRect; format: RetouchFormat } | null): Promise<void> {
  return openSource({ kind: 'photo', assetId, patch }, t.library.importedAssetName, async () => {
    const original = await assetBlob(assetId);
    const patchBlob = patch ? await assetBlob(patch.assetId) : null;
    return { original: original.blob, patch: patch && patchBlob ? { blob: patchBlob.blob, rect: patch.rect, format: patch.format } : null, name: original.name };
  });
}

export function openAssetSource(assetId: string, name: string): Promise<void> {
  return openSource({ kind: 'asset', assetId }, name, async () => ({ original: (await assetBlob(assetId)).blob, patch: null }));
}

/** Un archivo de la computadora: se reconoce por su contenido, igual que al importar. */
export function openFileSource(file: File): Promise<void> {
  const name = file.name.replace(/\.[^.]+$/, '') || t.library.importedAssetName;
  return openSource({ kind: 'file' }, name, async () => {
    if (file.size > MAX_ASSET_BYTES) throw new NoxaraError('asset-too-large');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw new NoxaraError('asset-unsupported');
    return { original: new Blob([bytes], { type }), patch: null };
  });
}

export function cancelUpscale(): void {
  const cancel = cancelCurrent;
  cancelCurrent = null;
  cancel?.();
}

export function discardResult(): void {
  useUpscale.setState({ result: null });
}

/** Al salir de la pantalla: se para todo y se cierran los Workers (y su memoria). */
export function closeUpscale(): void {
  openTicket += 1;
  cancelUpscale();
  imaging?.dispose();
  imaging = null;
  ai?.dispose();
  ai = null;
  useUpscale.setState({ ...INITIAL_UPSCALE_STATE, settings: { ...useUpscale.getState().settings, crop: null }, zoom: useUpscale.getState().zoom, cropAspect: useUpscale.getState().cropAspect });
}

/** Cambia el recorte. Con «Conservar la proporción» en medidas propias, el alto sigue a la zona nueva. */
export function setUpscaleCrop(crop: PixelCrop | null): void {
  const { source, settings } = useUpscale.getState();
  if (!source) return;
  const next = normalizeCrop(crop, source);
  const base = croppedSize(source, next);
  const size = settings.size.kind === 'custom' && settings.size.keepRatio ? { ...settings.size, height: heightForWidth(base, settings.size.width) } : settings.size;
  patchSettings({ crop: next, size });
}

function deviceMemory(): number | undefined {
  return (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
}

const AI_PROGRESS = { model: 0.02, prepare: 0.05, infer: 0.06, finish: 0.92, encode: 0.96 } as const;

/** Amplía con lo elegido. Devuelve `true` si hay resultado nuevo. */
export async function runUpscale(): Promise<boolean> {
  const state = useUpscale.getState();
  const { source, settings } = state;
  if (!source || state.phase !== 'idle') return false;
  const issues = upscaleIssues(source, settings);
  const plan = planFor(source, settings);
  if (issues.length > 0 || !plan) {
    toastErrorText(t.upscale.issues[issues[0] ?? 'fit'] ?? t.errors['upscale-failed']);
    return false;
  }
  const memory = estimateMemory(source, plan, settings);
  if (memoryRisk(memory, deviceMemory())) {
    const accepted = await askConfirm({ title: t.upscale.memoryWarnTitle, body: t.upscale.memoryWarnBody(formatBytes(memory)), confirmLabel: t.upscale.memoryConfirm });
    if (!accepted) return false;
  }
  if (settings.method === 'ai' && !(await storedModel(SWIN2SR_MODEL))) {
    toastError(new NoxaraError('ai-no-model'));
    return false;
  }
  const key = settingsKey(source, settings);
  const started = performance.now();
  useUpscale.setState({ phase: 'processing', progress: 0, stage: null, backend: null, tiles: null, startedAt: Date.now(), notice: null });
  let cancelled = false;
  try {
    let result: UpscaleResult;
    if (settings.method === 'ai') {
      ai ??= new AiUpscaleClient();
      const client = ai;
      cancelCurrent = () => {
        cancelled = true;
        client.cancel();
      };
      const { tile, overlap } = AI_TILES[settings.aiQuality];
      const output = await client.run({ source: source.blob, plan, tile, overlap }, (progress) => {
        const value = progress.stage === 'infer' && progress.total > 0 ? AI_PROGRESS.infer + (0.85 * progress.done) / progress.total : AI_PROGRESS[progress.stage];
        useUpscale.setState({
          stage: progress.stage,
          backend: progress.backend,
          progress: value,
          tiles: progress.total > 0 ? { done: progress.done, total: progress.total, inferMs: progress.inferMs } : null,
        });
      });
      result = { blob: output.blob, width: output.width, height: output.height, method: 'ai', plan, key, seconds: 0, backend: output.backend, modelScale: output.scale, tiles: output.tiles, inferMs: output.inferMs };
    } else {
      const job = imagingClient().upscale({ source: source.blob, plan, method: settings.method }, (value) => useUpscale.setState({ progress: value }));
      cancelCurrent = () => {
        cancelled = true;
        imaging?.cancel(job.id);
      };
      const output = await job.promise;
      result = { blob: output.blob, width: output.width, height: output.height, method: settings.method, plan, key, seconds: 0, backend: null, modelScale: null, tiles: null, inferMs: null };
    }
    cancelCurrent = null;
    if (useUpscale.getState().source !== source) return false;
    useUpscale.setState({ phase: 'idle', progress: 1, stage: null, result: { ...result, seconds: (performance.now() - started) / 1000 } });
    return true;
  } catch (error) {
    cancelCurrent = null;
    useUpscale.setState({ phase: 'idle', progress: 0, stage: null, tiles: null });
    if (cancelled || error instanceof ProcessCancelled || (error instanceof NoxaraError && error.code === 'upscale-cancelled')) {
      useUpscale.setState({ notice: t.errors['upscale-cancelled'] });
      return false;
    }
    if (error instanceof NoxaraError) toastError(error);
    else toastErrorText(error instanceof Error && /RangeError|memory|allocation/i.test(error.message) ? t.errors['upscale-memory'] : t.errors['upscale-failed']);
    return false;
  }
}

export function downloadResult(): void {
  const { result, source } = useUpscale.getState();
  if (!result || !source) return;
  downloadBlob(result.blob, resultFileName(source.name, result.width, result.height));
  useUpscale.setState({ notice: t.upscale.result.downloaded });
}

/** El PNG puede guardarse como recurso: no pasa del máximo de la biblioteca y del .noxara. */
export function checkResultSize(result: UpscaleResult): void {
  if (result.blob.size > MAX_ASSET_BYTES) throw new NoxaraError('upscale-asset-too-large');
}
