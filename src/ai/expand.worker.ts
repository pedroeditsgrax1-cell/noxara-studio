// Worker de «Expandir imagen». Reconstruye el lienzo nuevo por teselas (core/expand/job.ts) con
// uno de dos motores: el relleno inteligente LaMa (IA, el modelo de la Etapa 5) o el relleno
// clásico por parches (sin IA). onnxruntime solo se descarga si se usa la IA.
import { runExpand, type ExpandEngine } from '../core/expand/job';
import { EXPAND_LIMITS } from '../core/expand/plan';
import type { RGBAImage } from '../core/photo/pipeline';
import { classicFill, cropResize, RetouchCancelled } from '../core/retouch/job';
import { patchMatchFill } from '../core/retouch/patchmatch';
import { encodePng, readPixels } from '../imaging/pixels';
import type { ExpandErrorCode, ExpandResponse, ExpandRunRequest } from './expand-protocol';
import { imageTensor, maskTensor, outputToImage, prepareModelInput } from './lama';
import { LAMA_MODEL, readStoredModel } from './models';
import { openSession, type OrtSession } from './ort-session';
import type { AiBackend } from './protocol';

interface WorkerScope {
  postMessage: (message: ExpandResponse) => void;
  onmessage: ((event: MessageEvent<ExpandRunRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const post = (message: ExpandResponse) => scope.postMessage(message);

class ExpandError extends Error {
  readonly code: ExpandErrorCode;
  constructor(code: ExpandErrorCode, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

let session: Promise<OrtSession> | null = null;

async function getSession(): Promise<OrtSession> {
  session ??= (async () => {
    const stored = await readStoredModel(LAMA_MODEL.id);
    if (!stored) throw new ExpandError('ai-no-model');
    try {
      return await openSession(new Uint8Array(await stored.file.arrayBuffer()));
    } catch (error) {
      throw new ExpandError('ai-bad-model', String(error));
    }
  })();
  try {
    return await session;
  } catch (error) {
    session = null;
    throw error;
  }
}

/** Hueco a otro tamaño (vecino más cercano: sigue siendo 0 o 1). */
function resizeHole(hole: Uint8Array, from: number, to: number): Uint8Array {
  if (from === to) return hole;
  const out = new Uint8Array(to * to);
  for (let y = 0; y < to; y += 1) {
    const sy = Math.min(from - 1, Math.floor(((y + 0.5) * from) / to));
    for (let x = 0; x < to; x += 1) out[y * to + x] = hole[sy * from + Math.min(from - 1, Math.floor(((x + 0.5) * from) / to))] as number;
  }
  return out;
}

/** Motor con LaMa: cada tesela se lleva a 512 × 512 (si es más pequeña) y vuelve a su tamaño. */
function lamaEngine(loaded: OrtSession, onFill: (ms: number) => void): ExpandEngine {
  const { session: model, ort } = loaded;
  const side = LAMA_MODEL.inputSide;
  const names = model.inputNames;
  if (names.length !== 2 || model.outputNames.length < 1) throw new ExpandError('ai-bad-model', 'entradas');
  const maskName = names.find((name) => /mask/i.test(name)) ?? (names[1] as string);
  const imageName = names.find((name) => name !== maskName) as string;
  return {
    tile: EXPAND_LIMITS.tile,
    fill: async (crop, hole) => {
      const full = { x: 0, y: 0, width: crop.width, height: crop.height };
      const sized = crop.width === side && crop.height === side ? crop : cropResize(crop, full, { width: side, height: side });
      const sizedHole = resizeHole(hole, crop.width, side);
      const input = prepareModelInput(sized, sizedHole);
      const started = performance.now();
      const results = await model.run({
        [imageName]: new ort.Tensor('float32', imageTensor(input.image, sizedHole), [1, 3, side, side]),
        [maskName]: new ort.Tensor('float32', maskTensor(sizedHole), [1, 1, side, side]),
      });
      onFill(performance.now() - started);
      const output = results[model.outputNames[0] as string];
      if (!output || output.data.length !== side * side * 3) throw new ExpandError('ai-bad-model', 'salida');
      const pixels: RGBAImage = outputToImage(output.data as Float32Array, side, side, sized, input.alpha);
      output.dispose();
      return pixels.width === crop.width ? pixels : cropResize(pixels, { x: 0, y: 0, width: side, height: side }, { width: crop.width, height: crop.height });
    },
  };
}

/** Motor clásico (sin IA): síntesis por parches de la Etapa 5, en cada tesela. */
function classicEngine(onFill: (ms: number) => void): ExpandEngine {
  return {
    tile: EXPAND_LIMITS.tile,
    fill: async (crop, hole, hooks) => {
      const started = performance.now();
      const out = await classicFill(crop, hole, hooks, (working, mask, alpha) => patchMatchFill(working, mask, { seed: 1, alpha }));
      onFill(performance.now() - started);
      return out;
    },
  };
}

async function run(request: ExpandRunRequest): Promise<void> {
  const { id } = request;
  let backend: AiBackend | null = null;
  let fillMs = 0;
  const onFill = (ms: number) => {
    fillMs += ms;
  };
  let engine: ExpandEngine;
  if (request.method === 'ai') {
    post({ type: 'stage', id, stage: 'model', backend: null });
    const loaded = await getSession();
    backend = loaded.backend;
    engine = lamaEngine(loaded, onFill);
  } else engine = classicEngine(onFill);
  post({ type: 'stage', id, stage: 'prepare', backend });
  const original = await readPixels({ blob: request.source }, Number.POSITIVE_INFINITY);
  post({ type: 'stage', id, stage: 'fill', backend });
  let lastPost = 0;
  const output = await runExpand(original, request.margins, engine, {
    onTile: (done, total) => post({ type: 'tile', id, done, total, fillMs: Math.round(fillMs) }),
    onProgress: (value) => {
      const now = performance.now();
      if (now - lastPost < 120 && value < 1) return;
      lastPost = now;
      post({ type: 'progress', id, value });
    },
    // El relleno clásico cede el turno entre pasos: así el mensaje de cancelar llega a tiempo.
    pause: () => new Promise((resolve) => setTimeout(resolve, 0)),
  });
  post({ type: 'stage', id, stage: 'encode', backend });
  const blob = await encodePng(output.image);
  post({ type: 'done', id, blob, width: output.image.width, height: output.image.height, backend, tiles: output.tiles, scale: output.work.scale, fillMs: Math.round(fillMs) });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== 'run') return;
  run(request).catch((error: unknown) => {
    const code: ExpandErrorCode =
      error instanceof ExpandError ? error.code : error instanceof RangeError ? 'upscale-memory' : error instanceof RetouchCancelled ? 'expand-failed' : request.method === 'ai' ? 'ai-failed' : 'expand-failed';
    post({ type: 'error', id: request.id, code, detail: String(error) });
  });
};
