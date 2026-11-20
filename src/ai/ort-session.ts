// Abre una sesión de onnxruntime dentro de un Worker de IA. Usa WebGPU si el navegador lo ofrece
// y WebAssembly si no, con un solo hilo (los hilos piden aislar la página con encabezados
// COOP/COEP; ver CONSTRUCCION.md). onnxruntime se descarga aquí, como trozo aparte.
import type { InferenceSession } from 'onnxruntime-web';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import type { AiBackend } from './protocol';

export interface OrtSession {
  session: InferenceSession;
  backend: AiBackend;
  ort: typeof import('onnxruntime-web');
}

export async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

/**
 * Crea la sesión. Si la tarjeta gráfica no puede con el modelo, sigue con WebAssembly. Con
 * `only: 'wasm'` ni lo intenta con la gráfica: lo usa quien ya vio fallar una inferencia con
 * WebGPU (algunas gráficas integradas aceptan el modelo pero no pueden ejecutar algún paso).
 */
export async function openSession(model: Uint8Array, only?: 'wasm'): Promise<OrtSession> {
  const ort = await import('onnxruntime-web/webgpu');
  ort.env.wasm.wasmPaths = { wasm: wasmUrl };
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.logLevel = 'error';
  const tryCreate = async (backend: AiBackend): Promise<OrtSession> => ({
    // Nivel 3: solo errores (los avisos de reparto de nodos llenarían la consola).
    session: await ort.InferenceSession.create(model, { executionProviders: [backend], graphOptimizationLevel: 'all', logSeverityLevel: 3 }),
    backend,
    ort: ort as unknown as typeof import('onnxruntime-web'),
  });
  if (only !== 'wasm' && (await hasWebGpu())) {
    try {
      return await tryCreate('webgpu');
    } catch {
      // Se sigue con WebAssembly.
    }
  }
  return tryCreate('wasm');
}
