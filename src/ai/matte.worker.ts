// Worker de «Quitar fondo» con el modelo de segmentación IS-Net en ONNX. Solo se crea al pedir el
// primer recorte. El modelo ve la foto a 1024 × 1024; su respuesta se lleva al tamaño de la
// máscara o de la foto y el borde se refina con los colores reales (core/matte/matte.ts).
import { coverage, backgroundMask, cutout, fitSide, grayToRgba, matteFromModel, matteInput, MIN_COVERAGE, REFINE_SIDE, resizePlane } from '../core/matte/matte';
import type { RGBAImage } from '../core/photo/pipeline';
import { cropResize } from '../core/retouch/job';
import { encodePng, readPixels } from '../imaging/pixels';
import type { MatteErrorCode, MatteResponse, MatteRunRequest } from './matte-protocol';
import { ISNET_MODEL, readStoredModel } from './models';
import { openSession, type OrtSession } from './ort-session';

interface WorkerScope {
  postMessage: (message: MatteResponse) => void;
  onmessage: ((event: MessageEvent<MatteRunRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const post = (message: MatteResponse) => scope.postMessage(message);

class MatteError extends Error {
  readonly code: MatteErrorCode;
  constructor(code: MatteErrorCode, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

let session: Promise<OrtSession> | null = null;

async function createSession(only?: 'wasm'): Promise<OrtSession> {
  const stored = await readStoredModel(ISNET_MODEL.id);
  if (!stored) throw new MatteError('ai-no-model');
  const bytes = new Uint8Array(await stored.file.arrayBuffer());
  let opened: OrtSession;
  try {
    opened = await openSession(bytes, only);
  } catch (error) {
    throw new MatteError('ai-bad-matte-model', String(error));
  }
  if (opened.session.inputNames.length !== 1 || opened.session.outputNames.length < 1) {
    await opened.session.release().catch(() => undefined);
    throw new MatteError('ai-bad-matte-model', 'entradas');
  }
  return opened;
}

async function getSession(only?: 'wasm'): Promise<OrtSession> {
  session ??= createSession(only);
  try {
    return await session;
  } catch (error) {
    session = null;
    throw error;
  }
}

/** Una pasada del modelo. Devuelve su salida (lado × lado) ya copiada. */
async function infer(loaded: OrtSession, input: Float32Array, side: number): Promise<Float32Array> {
  const { session: model, ort } = loaded;
  const inputName = model.inputNames[0] as string;
  // Solo se pide la salida principal: las demás son pasos intermedios del modelo.
  const outputName = model.outputNames.find((name) => name === 'output_image') ?? (model.outputNames[0] as string);
  const results = await model.run({ [inputName]: new ort.Tensor('float32', input, [1, 3, side, side]) }, [outputName]);
  const output = results[outputName];
  if (!output || output.data.length !== side * side) throw new MatteError('ai-bad-matte-model', 'salida');
  const data = new Float32Array(output.data as Float32Array);
  output.dispose();
  return data;
}

async function run(request: MatteRunRequest): Promise<void> {
  const { id } = request;
  const side = ISNET_MODEL.inputSide;
  post({ type: 'stage', id, stage: 'model', backend: null });
  let loaded = await getSession();
  post({ type: 'stage', id, stage: 'prepare', backend: loaded.backend });
  // Para el PNG recortado hace falta la foto entera; para la máscara basta con 2048 px.
  const photo = await readPixels({ blob: request.source }, request.cutout ? Number.POSITIVE_INFINITY : REFINE_SIDE);
  const input = matteInput(photo, side);
  post({ type: 'stage', id, stage: 'infer', backend: loaded.backend });
  let raw: Float32Array;
  let fellBack = false;
  const started = performance.now();
  try {
    raw = await infer(loaded, input, side);
  } catch (error) {
    if (loaded.backend !== 'webgpu' || error instanceof MatteError) throw error;
    // Hay gráficas que aceptan el modelo pero no pueden ejecutar algún paso: se repite con el procesador.
    await loaded.session.release().catch(() => undefined);
    session = null;
    loaded = await getSession('wasm');
    fellBack = true;
    post({ type: 'stage', id, stage: 'infer', backend: loaded.backend });
    raw = await infer(loaded, input, side);
  }
  const inferMs = Math.round(performance.now() - started);
  post({ type: 'stage', id, stage: 'finish', backend: loaded.backend });

  // El borde se refina a 2048 px como mucho y, si hace falta más, se amplía desde ahí.
  const refineSize = fitSide(photo, REFINE_SIDE);
  const guide: RGBAImage = refineSize.width === photo.width && refineSize.height === photo.height ? photo : cropResize(photo, { x: 0, y: 0, width: photo.width, height: photo.height }, refineSize);
  const { matte, range } = matteFromModel(raw, side, guide, request.refine);
  const share = coverage(matte);
  if (range === 0 || share < MIN_COVERAGE) throw new MatteError('matte-empty');

  let maskBlob: Blob | null = null;
  if (request.mask) {
    const plane = resizePlane(matte, request.mask);
    maskBlob = await encodePng(grayToRgba(backgroundMask(plane)));
  }
  let cutoutBlob: Blob | null = null;
  if (request.cutout) {
    const full = matte.width === photo.width && matte.height === photo.height ? matte : resizePlane(matte, photo);
    cutoutBlob = await encodePng(cutout(photo, full));
  }
  post({ type: 'done', id, mask: maskBlob, cutout: cutoutBlob, width: photo.width, height: photo.height, backend: loaded.backend, coverage: share, inferMs, fellBack });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== 'run') return;
  run(request).catch((error: unknown) => {
    const code: MatteErrorCode = error instanceof MatteError ? error.code : error instanceof RangeError ? 'upscale-memory' : 'ai-failed';
    post({ type: 'error', id: request.id, code, detail: String(error) });
  });
};
