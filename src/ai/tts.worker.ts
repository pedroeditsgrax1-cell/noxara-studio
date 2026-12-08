// Worker de voz automática (versión 1.2.2) con Piper en ONNX: lee frase por frase y las junta con
// una pausa corta. Siempre con WebAssembly (el modelo es chico y así corre en cualquier equipo).
import { PIPER_NOISE_SCALE, PIPER_NOISE_W, PIPER_PHONEME_IDS, PIPER_SAMPLE_RATE, phonemesToIds } from '../core/speech/piper';
import { PIPER_ES_MODEL, readStoredModel } from './models';
import { openSession, type OrtSession } from './ort-session';
import type { TtsResponse, TtsRunRequest } from './tts-protocol';

interface WorkerScope {
  postMessage: (message: TtsResponse, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<TtsRunRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
let session: Promise<OrtSession> | null = null;

/** Silencio entre frases. */
const PAUSE_SECONDS = 0.28;

async function load(): Promise<OrtSession> {
  const stored = await readStoredModel(PIPER_ES_MODEL.id);
  if (!stored) throw Object.assign(new Error('ai-no-model'), { code: 'ai-no-model' as const });
  return openSession(new Uint8Array(await stored.file.arrayBuffer()), 'wasm');
}

scope.onmessage = async (event) => {
  const request = event.data;
  try {
    session ??= load();
    const { session: model, ort } = await session;
    const map = request.map ? new Map(request.map) : PIPER_PHONEME_IDS;
    const pieces: Float32Array[] = [];
    const pause = new Float32Array(Math.round(PAUSE_SECONDS * PIPER_SAMPLE_RATE));
    for (const [index, phonemes] of request.sentences.entries()) {
      const ids = phonemesToIds(phonemes, map);
      if (ids.length <= 3) continue;
      const input = new ort.Tensor('int64', BigInt64Array.from(ids.map((id) => BigInt(id))), [1, ids.length]);
      const lengths = new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]);
      const scales = new ort.Tensor('float32', Float32Array.from([PIPER_NOISE_SCALE, request.lengthScale, PIPER_NOISE_W]), [3]);
      const feeds: Record<string, unknown> = { input, input_lengths: lengths, scales };
      const output = await model.run(feeds as never);
      const audio = (output.output ?? Object.values(output)[0]) as { data: Float32Array };
      if (pieces.length > 0) pieces.push(pause);
      pieces.push(Float32Array.from(audio.data));
      scope.postMessage({ type: 'progress', id: request.id, done: index + 1, total: request.sentences.length });
    }
    const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
    const samples = new Float32Array(total);
    let at = 0;
    for (const piece of pieces) {
      samples.set(piece, at);
      at += piece.length;
    }
    scope.postMessage({ type: 'done', id: request.id, samples, sampleRate: PIPER_SAMPLE_RATE }, [samples.buffer]);
  } catch (error) {
    const code = (error as { code?: string }).code === 'ai-no-model' ? 'ai-no-model' : 'ai-failed';
    if (code === 'ai-no-model') session = null;
    scope.postMessage({ type: 'error', id: request.id, code, detail: String(error) });
  }
};
