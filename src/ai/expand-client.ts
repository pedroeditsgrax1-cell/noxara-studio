// Cliente del Worker de «Expandir imagen». El Worker se crea con la primera expansión y se
// reutiliza mientras la pantalla está abierta (con IA, el modelo queda en memoria). Cancelar lo
// cierra en el acto: es la única forma de parar una inferencia o un relleno en curso.
import { NoxaraError } from '../core/errors';
import type { ExpandDone, ExpandResponse, ExpandRunRequest, ExpandStage } from './expand-protocol';
import type { AiBackend } from './protocol';

export type ExpandResult = Omit<ExpandDone, 'type' | 'id'>;

export interface ExpandProgress {
  stage: ExpandStage;
  backend: AiBackend | null;
  value: number;
  tiles: { done: number; total: number; fillMs: number } | null;
}

export class ExpandClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending: { id: number; resolve: (result: ExpandResult) => void; reject: (reason: unknown) => void; progress: ExpandProgress; onProgress: (progress: ExpandProgress) => void } | null = null;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./expand.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<ExpandResponse>) => this.receive(event.data);
    worker.onerror = () => this.fail(new NoxaraError('expand-failed'));
    this.worker = worker;
    return worker;
  }

  private receive(message: ExpandResponse): void {
    const pending = this.pending;
    if (!pending || pending.id !== message.id) return;
    if (message.type === 'stage') pending.progress = { ...pending.progress, stage: message.stage, backend: message.backend ?? pending.progress.backend };
    else if (message.type === 'tile') pending.progress = { ...pending.progress, tiles: { done: message.done, total: message.total, fillMs: message.fillMs } };
    else if (message.type === 'progress') pending.progress = { ...pending.progress, value: message.value };
    else {
      this.pending = null;
      if (message.type === 'error') pending.reject(new NoxaraError(message.code));
      else {
        const { type: _type, id: _id, ...result } = message;
        pending.resolve(result);
      }
      return;
    }
    pending.onProgress(pending.progress);
  }

  private fail(reason: unknown): void {
    const pending = this.pending;
    this.pending = null;
    pending?.reject(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  run(input: Omit<ExpandRunRequest, 'type' | 'id'>, onProgress: (progress: ExpandProgress) => void): Promise<ExpandResult> {
    if (this.pending) this.cancel();
    const id = this.nextId++;
    return new Promise<ExpandResult>((resolve, reject) => {
      this.pending = { id, resolve, reject, onProgress, progress: { stage: 'prepare', backend: null, value: 0, tiles: null } };
      this.ensureWorker().postMessage({ type: 'run', id, ...input } satisfies ExpandRunRequest);
    });
  }

  cancel(): void {
    if (!this.pending) return;
    this.fail(new NoxaraError('expand-cancelled'));
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}
