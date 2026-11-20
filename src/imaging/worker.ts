// Worker de imagen: el procesado de fotos no bloquea la interfaz ni el lienzo.
import { ImagingCore } from './core';
import type { WorkerRequest, WorkerResponse } from './protocol';

interface WorkerScope {
  postMessage: (message: WorkerResponse, transfer: Transferable[]) => void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const core = new ImagingCore((message, transfer) => scope.postMessage(message, transfer ?? []));

scope.onmessage = (event) => {
  const request = event.data;
  switch (request.type) {
    case 'load':
      void core.load(request);
      break;
    case 'process':
      core.process(request);
      break;
    case 'retouch':
      core.retouch(request);
      break;
    case 'upscale':
    case 'compose':
      core.upscale(request);
      break;
    case 'cancel':
      core.cancel(request.id);
      break;
    case 'release':
      core.release(request.keys);
      break;
  }
};
