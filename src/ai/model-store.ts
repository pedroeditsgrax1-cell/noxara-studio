// Guarda, lee y borra el modelo de IA en el sistema de archivos privado del navegador (OPFS).
// Descargar es siempre una decisión de la persona: este módulo nunca descarga nada por su cuenta.
// Se probó antes con la Cache API, pero Chromium rechazó a veces guardar un archivo de 198 MB
// («Entry already exists» en una caché vacía); OPFS está pensado para archivos grandes.
import { NoxaraError } from '../core/errors';
import { LAMA_MODEL, MODEL_DIR, modelFiles, readStoredModel, type ModelInfo, type ModelMeta, type ModelSource } from './models';

export interface StoredModel {
  source: ModelSource;
  size: number;
  /** Coincide con la huella publicada del modelo conocido. */
  verified: boolean;
  fileName: string;
  savedAt: number;
}

export function cacheAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';
}

async function modelDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(MODEL_DIR, { create: true });
}

async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Lo que hay guardado, o `null` si no hay modelo completo. */
export async function storedModel(model: ModelInfo = LAMA_MODEL): Promise<StoredModel | null> {
  const found = await readStoredModel(model.id);
  if (!found) return null;
  const { meta } = found;
  return { source: meta.source, size: meta.size, verified: meta.sha256 === model.sha256, fileName: meta.fileName, savedAt: meta.savedAt };
}

async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Blob | string): Promise<void> {
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(data);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
}

/** Escribe el modelo y, al final, su ficha: un guardado a medias no cuenta como modelo. */
async function put(model: ModelInfo, blob: Blob, source: ModelSource, sha256: string, fileName: string): Promise<void> {
  const dir = await modelDir();
  const names = modelFiles(model.id);
  await dir.removeEntry(names.meta).catch(() => undefined);
  try {
    await writeFile(dir, names.data, blob);
    const meta: ModelMeta = { source, size: blob.size, sha256, fileName, savedAt: Date.now() };
    await writeFile(dir, names.meta, JSON.stringify(meta));
  } catch (error) {
    await dir.removeEntry(names.data).catch(() => undefined);
    if (error instanceof DOMException && error.name === 'QuotaExceededError') throw new NoxaraError('storage-full');
    throw new NoxaraError('ai-download-failed');
  }
}
/**
 * Descarga el modelo con avance y cancelación, comprueba tamaño y huella y lo guarda. Solo se
 * llama tras el consentimiento explícito de la persona.
 */
export async function downloadModel(model: ModelInfo, onProgress: (received: number, total: number) => void, signal: AbortSignal): Promise<void> {
  if (!cacheAvailable()) throw new NoxaraError('ai-no-cache');
  // Si la conexión deja de mandar datos un buen rato, se corta y se avisa: nunca se queda colgada.
  const inner = new AbortController();
  const stop = () => inner.abort();
  signal.addEventListener('abort', stop);
  let watchdog = 0;
  const arm = () => {
    window.clearTimeout(watchdog);
    watchdog = window.setTimeout(stop, STALL_MS);
  };
  arm();
  try {
    await fetchModel(model, onProgress, inner.signal, arm, signal);
  } finally {
    window.clearTimeout(watchdog);
    signal.removeEventListener('abort', stop);
  }
}

/** Sin recibir nada durante este tiempo, la descarga se da por fallida. */
const STALL_MS = 45_000;

async function fetchModel(
  model: ModelInfo,
  onProgress: (received: number, total: number) => void,
  signal: AbortSignal,
  alive: () => void,
  userSignal: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(model.url, { signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    if (userSignal.aborted) throw new NoxaraError('ai-download-cancelled');
    throw new NoxaraError('ai-download-failed');
  }
  alive();
  if (!response.ok || !response.body) throw new NoxaraError('ai-download-failed');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  onProgress(0, model.size);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      alive();
      received += value.byteLength;
      if (received > model.size) throw new NoxaraError('ai-model-mismatch');
      onProgress(received, model.size);
    }
  } catch (error) {
    // Cortada por la persona: cancelada. Cortada por falta de datos: fallida.
    if (userSignal.aborted) throw new NoxaraError('ai-download-cancelled');
    throw error instanceof NoxaraError ? error : new NoxaraError('ai-download-failed');
  }
  if (received !== model.size) throw new NoxaraError('ai-model-mismatch');
  const blob = new Blob(chunks as BlobPart[], { type: 'application/octet-stream' });
  chunks.length = 0;
  const hash = await sha256Hex(await blob.arrayBuffer());
  if (hash !== model.sha256) throw new NoxaraError('ai-model-mismatch');
  if (userSignal.aborted) throw new NoxaraError('ai-download-cancelled');
  await put(model, blob, 'download', hash, model.fileName);
}

/** Tamaño máximo de un modelo cargado desde el disco. */
const MAX_FILE_MODEL = 1024 * 1024 * 1024;

/**
 * Guarda un archivo .onnx que aporta la persona. Si es el mismo que el publicado, cuenta como
 * verificado; si no, se usa bajo su responsabilidad y la app lo dice.
 */
export async function importModelFile(model: ModelInfo, file: File): Promise<StoredModel> {
  if (!cacheAvailable()) throw new NoxaraError('ai-no-cache');
  // Mejora, bloque 7: los archivos de texto del reconocimiento de voz son JSON.
  const json = /\.json$/i.test(model.fileName);
  if (!(json ? /\.json$/i : /\.onnx$/i).test(file.name) || file.size < 1024 || file.size > MAX_FILE_MODEL) throw new NoxaraError('ai-bad-model');
  // Un ONNX es un protobuf que empieza por el campo 1 (versión): el byte 0x08. Un JSON, por «{».
  const head = new Uint8Array(await file.slice(0, 1).arrayBuffer());
  if (head[0] !== (json ? 0x7b : 0x08)) throw new NoxaraError('ai-bad-model');
  const hash = await sha256Hex(await file.arrayBuffer());
  await put(model, file, 'file', hash, file.name);
  return (await storedModel(model)) as StoredModel;
}

export async function deleteModel(model: ModelInfo = LAMA_MODEL): Promise<boolean> {
  if (!cacheAvailable()) return false;
  const dir = await modelDir();
  const names = modelFiles(model.id);
  const had = (await readStoredModel(model.id)) !== null;
  await dir.removeEntry(names.meta).catch(() => undefined);
  await dir.removeEntry(names.data).catch(() => undefined);
  return had;
}
