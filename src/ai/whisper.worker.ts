// Worker de subtítulos automáticos (mejora, bloque 7) con Whisper en ONNX. Solo se crea al pedir
// unos subtítulos. El codificador va con WebGPU si hay (y WebAssembly si no o si falla); el
// decodificador, cuantizado a 8 bits, siempre con WebAssembly (sus operaciones de 8 bits no las
// tiene la vía de la gráfica). El audio se lee en tramos de 30 s; cada tramo empieza donde terminó
// la última frase completa del anterior. Los tramos en silencio se saltan.
import { CHUNK_SAMPLES, logMelSpectrogram, rms, WHISPER_RATE } from '../core/speech/mel';
import { applyRules, argmax, cleanSegments, parseWhisperConfig, promptTokens, segmentsFromTokens, WhisperVocab, type SpeechSegment, type WhisperConfig } from '../core/speech/whisper';
import { readStoredModel, SPEECH_MODELS, SPEECH_PARTS, type SpeechPart, type SpeechQuality } from './models';
import { openSession, type OrtSession } from './ort-session';
import type { WhisperErrorCode, WhisperResponse, WhisperRunRequest } from './whisper-protocol';

interface WorkerScope {
  postMessage: (message: WhisperResponse) => void;
  onmessage: ((event: MessageEvent<WhisperRunRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const post = (message: WhisperResponse) => scope.postMessage(message);

class WhisperError extends Error {
  readonly code: WhisperErrorCode;
  constructor(code: WhisperErrorCode, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

interface Loaded {
  quality: SpeechQuality;
  encoder: OrtSession;
  decoder: OrtSession;
  config: WhisperConfig;
  vocab: WhisperVocab;
}

let loaded: Promise<Loaded> | null = null;
let loadedQuality: SpeechQuality | null = null;

/** Un tramo en silencio (por debajo de unos −50 dBFS) no se lee. */
const SILENCE_RMS = 0.003;

async function readPart(quality: SpeechQuality, part: SpeechPart): Promise<File> {
  const stored = await readStoredModel(SPEECH_MODELS[quality].files[part].id);
  if (!stored) throw new WhisperError('ai-no-model', part);
  return stored.file;
}

async function load(quality: SpeechQuality, onlyWasm = false): Promise<Loaded> {
  const files = await Promise.all(SPEECH_PARTS.map((part) => readPart(quality, part)));
  const [encoderFile, decoderFile, vocabFile, configFile, generationFile] = files as [File, File, File, File, File];
  let config: WhisperConfig;
  let vocab: WhisperVocab;
  try {
    config = parseWhisperConfig(JSON.parse(await generationFile.text()), JSON.parse(await configFile.text()));
    vocab = new WhisperVocab(JSON.parse(await vocabFile.text()) as Record<string, number>);
  } catch (error) {
    throw new WhisperError('ai-bad-speech-model', String(error));
  }
  let encoder: OrtSession;
  let decoder: OrtSession;
  try {
    encoder = await openSession(new Uint8Array(await encoderFile.arrayBuffer()), onlyWasm ? 'wasm' : undefined);
    decoder = await openSession(new Uint8Array(await decoderFile.arrayBuffer()), 'wasm');
  } catch (error) {
    throw new WhisperError('ai-bad-speech-model', String(error));
  }
  if (!decoder.session.inputNames.includes('input_ids') || !decoder.session.inputNames.includes('encoder_hidden_states')) {
    throw new WhisperError('ai-bad-speech-model', 'entradas');
  }
  return { quality, encoder, decoder, config, vocab };
}

async function release(model: Loaded): Promise<void> {
  await model.encoder.session.release().catch(() => undefined);
  await model.decoder.session.release().catch(() => undefined);
}

async function getModel(quality: SpeechQuality, onlyWasm = false): Promise<Loaded> {
  if (loaded && loadedQuality !== quality) {
    const old = await loaded.catch(() => null);
    if (old) await release(old);
    loaded = null;
  }
  loadedQuality = quality;
  loaded ??= load(quality, onlyWasm);
  try {
    return await loaded;
  } catch (error) {
    loaded = null;
    throw error;
  }
}

type Tensor = import('onnxruntime-web').Tensor;

async function encode(model: Loaded, samples: Float32Array): Promise<Tensor> {
  const { session, ort } = model.encoder;
  const features = logMelSpectrogram(samples, model.config.mels);
  const input = session.inputNames[0] as string;
  const results = await session.run({ [input]: new ort.Tensor('float32', features, [1, model.config.mels, features.length / model.config.mels]) });
  const output = results[session.outputNames[0] as string];
  if (!output) throw new WhisperError('ai-bad-speech-model', 'codificador');
  return output;
}

/** Decodificación voraz con caché de claves y valores, con las reglas de las marcas de tiempo. */
async function decode(model: Loaded, hidden: Tensor, language: string): Promise<number[]> {
  const { session, ort } = model.decoder;
  const { config } = model;
  const prompt = promptTokens(config, language);
  const pastNames = session.inputNames.filter((name) => name.startsWith('past_key_values.'));
  const empty = () => new ort.Tensor('float32', new Float32Array(0), [1, config.heads, 0, config.headDim]);
  const past = new Map<string, Tensor>(pastNames.map((name) => [name, empty()]));
  const hasBranch = session.inputNames.includes('use_cache_branch');
  const seq: number[] = [];
  let ids = prompt;
  const limit = Math.min(224, config.maxTarget - prompt.length - 1);
  for (let step = 0; step < limit; step += 1) {
    const feeds: Record<string, Tensor> = {
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map((id) => BigInt(id))), [1, ids.length]),
      encoder_hidden_states: hidden,
    };
    for (const [name, tensor] of past) feeds[name] = tensor;
    if (hasBranch) feeds.use_cache_branch = new ort.Tensor('bool', new Uint8Array([step > 0 ? 1 : 0]), [1]);
    const results = await session.run(feeds);
    const logitsTensor = results.logits;
    if (!logitsTensor) throw new WhisperError('ai-bad-speech-model', 'logits');
    const dims = logitsTensor.dims;
    const vocab = dims[dims.length - 1] as number;
    const all = logitsTensor.data as Float32Array;
    const logits = new Float32Array(all.subarray(all.length - vocab));
    // La caché nueva sustituye a la anterior; la del codificador solo llega en el primer paso.
    for (const name of session.outputNames) {
      if (!name.startsWith('present.')) continue;
      const tensor = results[name];
      if (!tensor) continue;
      const target = name.replace('present.', 'past_key_values.');
      const size = tensor.dims.reduce((a, b) => a * b, 1);
      if (size === 0 && target.includes('.encoder.')) continue;
      past.get(target)?.dispose?.();
      past.set(target, tensor);
    }
    logitsTensor.dispose();
    applyRules(logits, seq, config);
    const next = argmax(logits);
    if (next === config.eos) break;
    seq.push(next);
    ids = [next];
  }
  for (const tensor of past.values()) tensor.dispose?.();
  return seq;
}

async function run(request: WhisperRunRequest): Promise<void> {
  const { id, audio, quality, language } = request;
  post({ type: 'stage', id, stage: 'model', backend: null });
  let model = await getModel(quality);
  post({ type: 'stage', id, stage: 'listen', backend: model.encoder.backend });
  const started = performance.now();
  const totalMs = (audio.length / WHISPER_RATE) * 1000;
  const segments: SpeechSegment[] = [];
  let fellBack = false;
  let seek = 0;
  while (seek < audio.length) {
    const end = Math.min(audio.length, seek + CHUNK_SAMPLES);
    const chunk = audio.subarray(seek, end);
    const offsetMs = (seek / WHISPER_RATE) * 1000;
    const limitMs = (end / WHISPER_RATE) * 1000;
    if (chunk.length < WHISPER_RATE * 0.3 || rms(chunk) < SILENCE_RMS) {
      seek = end;
      post({ type: 'progress', id, done: limitMs, total: totalMs, segments: segments.length });
      continue;
    }
    let hidden: Tensor;
    try {
      hidden = await encode(model, chunk);
    } catch (error) {
      if (model.encoder.backend !== 'webgpu' || error instanceof WhisperError) throw error;
      // Hay gráficas que aceptan el modelo pero no pueden ejecutar algún paso: se repite con el procesador.
      await release(model);
      loaded = null;
      model = await getModel(quality, true);
      fellBack = true;
      post({ type: 'stage', id, stage: 'listen', backend: model.encoder.backend });
      hidden = await encode(model, chunk);
    }
    const tokens = await decode(model, hidden, language);
    hidden.dispose();
    const result = segmentsFromTokens(tokens, model.config, model.vocab, offsetMs, limitMs);
    segments.push(...result.segments);
    const advance = Math.max(1000, Math.min(result.consumed, limitMs - offsetMs));
    seek = end >= audio.length && advance >= limitMs - offsetMs ? audio.length : seek + Math.round((advance / 1000) * WHISPER_RATE);
    post({ type: 'progress', id, done: Math.min(totalMs, (seek / WHISPER_RATE) * 1000), total: totalMs, segments: segments.length });
  }
  post({ type: 'done', id, segments: cleanSegments(segments), backend: model.encoder.backend, ms: Math.round(performance.now() - started), fellBack });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== 'run') return;
  run(request).catch((error: unknown) => {
    const code: WhisperErrorCode = error instanceof WhisperError ? error.code : error instanceof RangeError ? 'upscale-memory' : 'ai-failed';
    post({ type: 'error', id: request.id, code, detail: String(error) });
  });
};
