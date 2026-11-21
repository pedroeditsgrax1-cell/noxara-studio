// Cliente del Worker de subtítulos automáticos (mejora, bloque 7). Cancelar cierra el Worker en el
// acto: es la única forma de parar una inferencia en curso.
import { NoxaraError } from '../core/errors';
import type { SpeechSegment } from '../core/speech/whisper';
import type { SpeechQuality } from './models';
import type { AiBackend } from './protocol';
import type { WhisperResponse, WhisperRunRequest } from './whisper-protocol';

export interface WhisperProgress {
  stage: 'model' | 'listen';
  backend: AiBackend | null;
  /** Ms del audio ya leídos y en total. */
  done: number;
  total: number;
  segments: number;
}

export interface WhisperResult {
  segments: SpeechSegment[];
  backend: AiBackend;
  ms: number;
  fellBack: boolean;
}

export class WhisperClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending: { id: number; resolve: (result: WhisperResult) => void; reject: (reason: unknown) => void; progress: WhisperProgress; onProgress: (progress: WhisperProgress) => void } | null = null;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WhisperResponse>) => this.receive(event.data);
    worker.onerror = () => this.fail(new NoxaraError('ai-failed'));
    this.worker = worker;
    return worker;
  }

  private receive(message: WhisperResponse): void {
    const pending = this.pending;
    if (!pending || pending.id !== message.id) return;
    if (message.type === 'stage') {
      pending.progress = { ...pending.progress, stage: message.stage, backend: message.backend };
      pending.onProgress(pending.progress);
      return;
    }
    if (message.type === 'progress') {
      pending.progress = { ...pending.progress, done: message.done, total: message.total, segments: message.segments };
      pending.onProgress(pending.progress);
      return;
    }
    this.pending = null;
    if (message.type === 'error') pending.reject(new NoxaraError(message.code));
    else pending.resolve({ segments: message.segments, backend: message.backend, ms: message.ms, fellBack: message.fellBack });
  }

  private fail(reason: unknown): void {
    const pending = this.pending;
    this.pending = null;
    pending?.reject(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  run(audio: Float32Array, quality: SpeechQuality, language: string, onProgress: (progress: WhisperProgress) => void): Promise<WhisperResult> {
    if (this.pending) this.cancel();
    const id = this.nextId++;
    const total = (audio.length / 16000) * 1000;
    return new Promise<WhisperResult>((resolve, reject) => {
      this.pending = { id, resolve, reject, onProgress, progress: { stage: 'model', backend: null, done: 0, total, segments: 0 } };
      this.ensureWorker().postMessage({ type: 'run', id, audio, quality, language } satisfies WhisperRunRequest, [audio.buffer]);
    });
  }

  cancel(): void {
    if (!this.pending) return;
    this.fail(new NoxaraError('speech-cancelled'));
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}
