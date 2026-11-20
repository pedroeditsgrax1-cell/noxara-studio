// Worker de superresolución con un modelo ONNX (Swin2SR ×4, o el que cargue la persona). Solo se
// crea al pedir la primera ampliación con IA. El modelo trabaja por teselas solapadas
// (core/upscale/tiles.ts) y su salida se lleva a la medida exacta con Lanczos.
import { aiRegion, isExactOutput, planOnModelOutput } from '../core/upscale/ai-plan';
import type { RGBAImage } from '../core/photo/pipeline';
import { cropPixels } from '../core/upscale/crop';
import { renderPlan } from '../core/upscale/render';
import { resample } from '../core/upscale/resample';
import { TileModelError, upscaleTiled, type PlanarImage, type TileEngine } from '../core/upscale/tiles';
import { encodePng, readPixels } from '../imaging/pixels';
import { readStoredModel, SWIN2SR_MODEL } from './models';
import { openSession, type OrtSession } from './ort-session';
import type { SrErrorCode, SrResponse, SrRunRequest } from './upscale-protocol';

interface WorkerScope {
  postMessage: (message: SrResponse) => void;
  onmessage: ((event: MessageEvent<SrRunRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const post = (message: SrResponse) => scope.postMessage(message);

class SrError extends Error {
  readonly code: SrErrorCode;
  constructor(code: SrErrorCode, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

let session: Promise<OrtSession> | null = null;

async function createSession(): Promise<OrtSession> {
  const stored = await readStoredModel(SWIN2SR_MODEL.id);
  if (!stored) throw new SrError('ai-no-model');
  const bytes = new Uint8Array(await stored.file.arrayBuffer());
  let opened: OrtSession;
  try {
    opened = await openSession(bytes);
  } catch (error) {
    throw new SrError('ai-bad-sr-model', String(error));
  }
  // Un modelo de superresolución tiene una entrada (la imagen) y al menos una salida.
  if (opened.session.inputNames.length !== 1 || opened.session.outputNames.length < 1) {
    await opened.session.release().catch(() => undefined);
    throw new SrError('ai-bad-sr-model', 'entradas');
  }
  return opened;
}

async function getSession(): Promise<OrtSession> {
  session ??= createSession();
  try {
    return await session;
  } catch (error) {
    session = null;
    throw error;
  }
}

function hasTransparency(image: RGBAImage): boolean {
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i] !== 255) return true;
  return false;
}

async function run(request: SrRunRequest): Promise<void> {
  const { id, plan } = request;
  post({ type: 'stage', id, stage: 'model', backend: null });
  const { session: model, backend, ort } = await getSession();
  const inputName = model.inputNames[0] as string;
  const outputName = model.outputNames[0] as string;
  post({ type: 'stage', id, stage: 'prepare', backend });
  const t0 = performance.now();
  const whole = await readPixels({ blob: request.source }, Number.POSITIVE_INFINITY);
  // El modelo solo recibe la zona recortada: el límite de 2 MP se mide sobre ella.
  const source = plan.crop ? cropPixels(whole, plan.crop) : whole;
  const decode = performance.now() - t0;
  const region = aiRegion(source, plan);
  let inferMs = 0;
  // Unos modelos devuelven 0–1 y otros 0–255: se decide con la primera tesela.
  let divisor = 0;
  const engine: TileEngine = {
    tile: request.tile,
    overlap: request.overlap,
    multiple: 8,
    infer: async (input: PlanarImage): Promise<PlanarImage> => {
      const started = performance.now();
      const results = await model.run({ [inputName]: new ort.Tensor('float32', input.data, [1, 3, input.height, input.width]) });
      const output = results[outputName];
      if (!output || output.dims.length !== 4 || output.dims[1] !== 3) throw new SrError('ai-bad-sr-model', 'salida');
      const data = new Float32Array(output.data as Float32Array);
      const height = output.dims[2] as number;
      const width = output.dims[3] as number;
      output.dispose();
      inferMs += performance.now() - started;
      if (divisor === 0) {
        let peak = 0;
        for (let i = 0; i < data.length; i += 97) peak = Math.max(peak, data[i] as number);
        divisor = peak > 4 ? 255 : 1;
      }
      if (divisor !== 1) for (let i = 0; i < data.length; i += 1) data[i] = (data[i] as number) / divisor;
      return { width, height, data };
    },
  };
  post({ type: 'stage', id, stage: 'infer', backend });
  let tiles = 0;
  const { image: modelOut, scale } = await upscaleTiled(source, region, engine, {
    onTile: (done, total) => {
      tiles = total;
      post({ type: 'tile', id, done, total, inferMs: Math.round(inferMs) });
    },
  });
  post({ type: 'stage', id, stage: 'finish', backend });
  const t1 = performance.now();
  // El modelo solo ve color: la transparencia se amplía con Lanczos y se pone encima.
  if (hasTransparency(source)) {
    const alpha = await resample(source, region, modelOut.width, modelOut.height, 'lanczos');
    for (let i = 3; i < modelOut.data.length; i += 4) modelOut.data[i] = alpha.data[i] as number;
  }
  const onModel = planOnModelOutput(plan, region, scale);
  const final = isExactOutput(onModel, modelOut) ? modelOut : await renderPlan(modelOut, onModel, 'lanczos');
  const t2 = performance.now();
  post({ type: 'stage', id, stage: 'encode', backend });
  const blob = await encodePng(final);
  post({
    type: 'done',
    id,
    blob,
    width: final.width,
    height: final.height,
    backend,
    scale,
    tiles,
    inferMs: Math.round(inferMs),
    timings: { decode, resample: t2 - t1, encode: performance.now() - t2 },
  });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== 'run') return;
  run(request).catch((error: unknown) => {
    const code: SrErrorCode =
      error instanceof SrError ? error.code : error instanceof TileModelError ? 'ai-bad-sr-model' : error instanceof RangeError ? 'upscale-memory' : 'ai-failed';
    post({ type: 'error', id: request.id, code, detail: String(error) });
  });
};
