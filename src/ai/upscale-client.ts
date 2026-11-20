// Cliente del Worker de superresolución. El Worker (con onnxruntime y el modelo en memoria) se
// crea al pedir la primera ampliación con IA y se reutiliza mientras la pantalla está abierta.
// Cancelar lo cierra en el acto: es la única forma de parar una inferencia en curso.
import { NoxaraError } from '../core/errors';
import type { UpscalePlan } from '../core/upscale/plan';
import type { AiBackend } from './protocol';
import type { SrDone, SrResponse, SrStage } from './upscale-protocol';

export type SrResult = Omit<SrDone, 'type' | 'id'>;

export interface SrProgress {
  stage: SrStage;
  backend: AiBackend | null;
  done: number;
  total: number;
  /** Tiempo acumulado dentro del modelo, en ms. */
  inferMs: number;
}

export class AiUpscaleClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending: { id: number; resolve: (result: SrResult) => void; reject: (reason: unknown) => void; progress: SrProgress; onProgress: (progress: SrProgress) => void } | null = null;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./upscale.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<SrResponse>) => this.receive(event.data);
    worker.onerror = () => this.fail(new NoxaraError('ai-failed'));
    this.worker = worker;
    return worker;
  }

  private receive(message: SrResponse): void {
    const pending = this.pending;
    if (!pending || pending.id !== message.id) return;
    if (message.type === 'stage') {
      pending.progress = { ...pending.progress, stage: message.stage, backend: message.backend ?? pending.progress.backend };
      pending.onProgress(pending.progress);
      return;
    }
    if (message.type === 'tile') {
      pending.progress = { ...pending.progress, done: message.done, total: message.total, inferMs: message.inferMs };
      pending.onProgress(pending.progress);
      return;
    }
    this.pending = null;
    if (message.type === 'error') pending.reject(new NoxaraError(message.code));
    else {
      const { blob, width, height, backend, scale, tiles, inferMs, timings } = message;
      pending.resolve({ blob, width, height, backend, scale, tiles, inferMs, timings });
    }
  }

  private fail(reason: unknown): void {
    const pending = this.pending;
    this.pending = null;
    pending?.reject(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  run(input: { source: Blob; plan: UpscalePlan; tile: number; overlap: number }, onProgress: (progress: SrProgress) => void): Promise<SrResult> {
    if (this.pending) this.cancel();
    const id = this.nextId++;
    return new Promise<SrResult>((resolve, reject) => {
      this.pending = { id, resolve, reject, onProgress, progress: { stage: 'model', backend: null, done: 0, total: 0, inferMs: 0 } };
      this.ensureWorker().postMessage({ type: 'run', id, ...input });
    });
  }

  /** Para lo que esté en marcha cerrando el Worker. La siguiente ampliación vuelve a cargar el modelo. */
  cancel(): void {
    if (!this.pending) return;
    this.fail(new NoxaraError('upscale-cancelled'));
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}
