// Cliente del Worker de «Quitar fondo». El Worker (con onnxruntime y el modelo en memoria) se crea
// con el primer recorte y se reutiliza mientras la pantalla está abierta. Cancelar lo cierra en el
// acto: es la única forma de parar una inferencia en curso.
import { NoxaraError } from '../core/errors';
import type { MatteDone, MatteResponse, MatteRunRequest, MatteStage } from './matte-protocol';
import type { AiBackend } from './protocol';

export type MatteResult = Omit<MatteDone, 'type' | 'id'>;

export interface MatteProgress {
  stage: MatteStage;
  backend: AiBackend | null;
}

export class MatteClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending: { id: number; resolve: (result: MatteResult) => void; reject: (reason: unknown) => void; onProgress: (progress: MatteProgress) => void } | null = null;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./matte.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<MatteResponse>) => this.receive(event.data);
    worker.onerror = () => this.fail(new NoxaraError('ai-failed'));
    this.worker = worker;
    return worker;
  }

  private receive(message: MatteResponse): void {
    const pending = this.pending;
    if (!pending || pending.id !== message.id) return;
    if (message.type === 'stage') {
      pending.onProgress({ stage: message.stage, backend: message.backend });
      return;
    }
    this.pending = null;
    if (message.type === 'error') pending.reject(new NoxaraError(message.code));
    else {
      const { type: _type, id: _id, ...result } = message;
      pending.resolve(result);
    }
  }

  private fail(reason: unknown): void {
    const pending = this.pending;
    this.pending = null;
    pending?.reject(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  run(input: Omit<MatteRunRequest, 'type' | 'id'>, onProgress: (progress: MatteProgress) => void): Promise<MatteResult> {
    if (this.pending) this.cancel();
    const id = this.nextId++;
    return new Promise<MatteResult>((resolve, reject) => {
      this.pending = { id, resolve, reject, onProgress };
      this.ensureWorker().postMessage({ type: 'run', id, ...input } satisfies MatteRunRequest);
    });
  }

  /** Para lo que esté en marcha cerrando el Worker. El siguiente recorte vuelve a cargar el modelo. */
  cancel(): void {
    if (!this.pending) return;
    this.fail(new NoxaraError('matte-cancelled'));
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}
