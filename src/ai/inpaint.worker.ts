// Worker de IA: relleno con el modelo LaMa en ONNX. Solo se crea si la persona usa el modo IA,
// y onnxruntime se descarga aquí dentro (es un trozo aparte del paquete). Usa WebGPU si el
// navegador lo ofrece y WebAssembly si no, con un solo hilo (ver CONSTRUCCION.md: no se
// activan los encabezados de aislamiento que exigirían los hilos).
import { runRetouch, EmptySelection, type FillEngine } from '../core/retouch/job';
import { encodePng, readPixels } from '../imaging/pixels';
import { imageTensor, maskTensor, outputToImage, prepareModelInput } from './lama';
import { LAMA_MODEL, readStoredModel } from './models';
import { openSession, type OrtSession } from './ort-session';
import type { AiErrorCode, AiRequest, AiResponse } from './protocol';

interface WorkerScope {
  postMessage: (message: AiResponse) => void;
  onmessage: ((event: MessageEvent<AiRequest>) => void) | null;
  location: Location;
}

const scope = self as unknown as WorkerScope;
const post = (message: AiResponse) => scope.postMessage(message);

class AiError extends Error {
  readonly code: AiErrorCode;
  constructor(code: AiErrorCode, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

let session: Promise<OrtSession> | null = null;

async function readModel(): Promise<ArrayBuffer> {
  const stored = await readStoredModel(LAMA_MODEL.id);
  if (!stored) throw new AiError('ai-no-model');
  return stored.file.arrayBuffer();
}

async function createSession(id: number): Promise<OrtSession> {
  post({ type: 'stage', id, stage: 'model', backend: null });
  const model = new Uint8Array(await readModel());
  try {
    return await openSession(model);
  } catch (error) {
    throw new AiError('ai-bad-model', String(error));
  }
}

async function getSession(id: number) {
  session ??= createSession(id);
  try {
    return await session;
  } catch (error) {
    session = null;
    throw error;
  }
}

async function run(request: AiRequest): Promise<void> {
  const { id } = request;
  const loaded = await getSession(id);
  const { session: model, backend, ort } = loaded;
  const side = LAMA_MODEL.inputSide;
  const names = model.inputNames;
  if (names.length !== 2 || model.outputNames.length < 1) throw new AiError('ai-bad-model', 'entradas');
  const maskName = names.find((name) => /mask/i.test(name)) ?? (names[1] as string);
  const imageName = names.find((name) => name !== maskName) as string;
  post({ type: 'stage', id, stage: 'prepare', backend });
  const original = await readPixels({ blob: request.original }, request.side);
  const previous = request.patch ? { patch: await readPixels({ blob: request.patch.blob }, 16_384), rect: request.patch.rect, format: request.patch.format } : null;
  let inferMs = 0;
  const engine: FillEngine = {
    workSize: () => ({ width: side, height: side }),
    // El modelo trabaja a 512 × 512: con poco margen se reduce menos y el relleno sale más nítido;
    // con el hueco en torno a la mitad del recorte aún ve contexto suficiente.
    context: 0.4,
    square: true,
    fill: async (crop, hole) => {
      post({ type: 'stage', id, stage: 'infer', backend });
      // Con transparencia, el modelo ve color sin negro y el alfa se reconstruye aparte.
      const input = prepareModelInput(crop, hole);
      const feeds = {
        [imageName]: new ort.Tensor('float32', imageTensor(input.image, hole), [1, 3, side, side]),
        [maskName]: new ort.Tensor('float32', maskTensor(hole), [1, 1, side, side]),
      };
      const started = performance.now();
      const results = await model.run(feeds);
      inferMs = performance.now() - started;
      const output = results[model.outputNames[0] as string];
      if (!output || output.data.length !== side * side * 3) throw new AiError('ai-bad-model', 'salida');
      const pixels = outputToImage(output.data as Float32Array, side, side, crop, input.alpha);
      output.dispose();
      post({ type: 'stage', id, stage: 'merge', backend });
      return pixels;
    },
  };
  const result = await runRetouch({ original, previous, selection: request.selection }, engine);
  const blob = await encodePng(result.patch);
  post({ type: 'done', id, blob, rect: result.rect, format: result.format, width: result.patch.width, height: result.patch.height, backend, inferMs: Math.round(inferMs) });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== 'run') return;
  run(request).catch((error: unknown) => {
    const code: AiErrorCode =
      error instanceof AiError ? error.code : error instanceof EmptySelection ? 'retouch-empty' : 'ai-failed';
    post({ type: 'error', id: request.id, code, detail: String(error) });
  });
};
