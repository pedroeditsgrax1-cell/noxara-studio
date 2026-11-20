// Cliente del Worker de IA. El Worker (y con él onnxruntime y el modelo en memoria) se crea
// solo al pedir el primer relleno con IA, se reutiliza mientras la foto está abierta y se
// cierra al salir. Cancelar lo cierra en el acto: es la única forma de parar una inferencia.
import { NoxaraError } from '../core/errors';
import type { GrayImage } from '../core/photo/pipeline';
import type { CropRect, RetouchFormat } from '../core/photo/types';
import type { AiBackend, AiResponse, AiStage } from './protocol';

export interface AiResult {
  blob: Blob;
  rect: CropRect;
  format: RetouchFormat;
  width: number;
  height: number;
  backend: AiBackend;
  inferMs: number;
}

export interface AiRunInput {
  original: Blob;
  side: number;
  patch: { blob: Blob; rect: CropRect; format: RetouchFormat } | null;
  selection: GrayImage;
}

export class AiInpaintClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending: { id: number; resolve: (result: AiResult) => void; reject: (reason: unknown) => void; onStage: (stage: AiStage, backend: AiBackend | null) => void } | null = null;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./inpaint.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<AiResponse>) => this.receive(event.data);
    worker.onerror = () => this.fail(new NoxaraError('ai-failed'));
    this.worker = worker;
    return worker;
  }

  private receive(message: AiResponse): void {
    const pending = this.pending;
    if (!pending || pending.id !== message.id) return;
    if (message.type === 'stage') {
      pending.onStage(message.stage, message.backend);
      return;
    }
    this.pending = null;
    if (message.type === 'error') pending.reject(new NoxaraError(message.code));
    else pending.resolve({ blob: message.blob, rect: message.rect, format: message.format, width: message.width, height: message.height, backend: message.backend, inferMs: message.inferMs });
  }

  private fail(reason: unknown): void {
    const pending = this.pending;
    this.pending = null;
    pending?.reject(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  run(input: AiRunInput, onStage: (stage: AiStage, backend: AiBackend | null) => void): Promise<AiResult> {
    if (this.pending) this.cancel();
    const id = this.nextId++;
    return new Promise<AiResult>((resolve, reject) => {
      this.pending = { id, resolve, reject, onStage };
      this.ensureWorker().postMessage({ type: 'run', id, ...input }, [input.selection.data.buffer]);
    });
  }

  /** Para lo que esté en marcha cerrando el Worker. El siguiente relleno vuelve a cargar el modelo. */
  cancel(): void {
    if (!this.pending) return;
    this.fail(new NoxaraError('retouch-cancelled'));
  }

  get busy(): boolean {
    return this.pending !== null;
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}
