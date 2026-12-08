// Mensajes entre la app y el Worker de voz automática (versión 1.2.2).
export interface TtsRunRequest {
  type: 'run';
  id: number;
  /** Frases ya pasadas a fonemas. */
  sentences: string[];
  /** `length_scale` de Piper (menos, más rápido). */
  lengthScale: number;
  /** Mapa de fonemas del .onnx.json de la voz, si se pudo leer. */
  map: [string, number][] | null;
}

export type TtsErrorCode = 'ai-no-model' | 'ai-failed';

export type TtsResponse =
  | { type: 'progress'; id: number; done: number; total: number }
  | { type: 'done'; id: number; samples: Float32Array; sampleRate: number }
  | { type: 'error'; id: number; code: TtsErrorCode; detail: string };
