// Voz automática en español (versión 1.2.2): convierte texto en audio con la voz Piper guardada en
// el navegador. Todo pasa en esta computadora; el texto no sale a internet.
import { NoxaraError } from '../core/errors';
import { lengthScale } from '../core/speech/piper';
import { splitSentences, textToPhonemes } from '../core/speech/spanish-g2p';
import { storedModel } from './model-store';
import { PIPER_ES_CONFIG_URL, PIPER_ES_MODEL } from './models';
import type { TtsResponse, TtsRunRequest } from './tts-protocol';

export const MAX_TTS_CHARS = 5000;

let worker: Worker | null = null;
let nextId = 1;
let mapPromise: Promise<[string, number][] | null> | null = null;

/** El mapa de fonemas del .onnx.json de la voz. Si no se puede leer, se usa el de la app. */
function voiceMap(): Promise<[string, number][] | null> {
  mapPromise ??= fetch(PIPER_ES_CONFIG_URL)
    .then((response) => (response.ok ? response.json() : null))
    .then((config: { phoneme_id_map?: Record<string, unknown> } | null) => {
      const raw = config?.phoneme_id_map;
      if (!raw || typeof raw !== 'object') return null;
      const entries: [string, number][] = [];
      for (const [symbol, ids] of Object.entries(raw)) {
        if (Array.isArray(ids) && typeof ids[0] === 'number') entries.push([symbol, ids[0]]);
      }
      return entries.length > 100 ? entries : null;
    })
    .catch(() => null);
  return mapPromise;
}

export async function voiceReady(): Promise<boolean> {
  return (await storedModel(PIPER_ES_MODEL).catch(() => null)) !== null;
}

export interface SpokenAudio {
  samples: Float32Array;
  sampleRate: number;
}

/** Lee el texto en voz alta. `speed`: 1 normal, 0.8 más lento, 1.3 más rápido. */
export async function speak(text: string, speed = 1, onProgress?: (done: number, total: number) => void): Promise<SpokenAudio> {
  const clean = text.trim().slice(0, MAX_TTS_CHARS);
  const sentences = splitSentences(clean).map(textToPhonemes).filter(Boolean);
  if (sentences.length === 0) throw new NoxaraError('tts-empty');
  const map = await voiceMap();
  worker ??= new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
  const active = worker;
  const id = nextId++;
  return new Promise<SpokenAudio>((resolve, reject) => {
    const listener = (event: MessageEvent<TtsResponse>) => {
      const message = event.data;
      if (message.id !== id) return;
      if (message.type === 'progress') {
        onProgress?.(message.done, message.total);
        return;
      }
      active.removeEventListener('message', listener);
      if (message.type === 'done') resolve({ samples: message.samples, sampleRate: message.sampleRate });
      else reject(new NoxaraError(message.code === 'ai-no-model' ? 'tts-no-voice' : 'ai-failed'));
    };
    active.addEventListener('message', listener);
    const request: TtsRunRequest = { type: 'run', id, sentences, lengthScale: lengthScale(speed), map };
    active.postMessage(request);
  });
}
