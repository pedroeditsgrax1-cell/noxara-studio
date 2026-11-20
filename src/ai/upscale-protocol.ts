// Mensajes entre la app y el Worker de superresolución.
import type { UpscalePlan } from '../core/upscale/plan';
import type { AiBackend } from './protocol';

export type SrStage = 'model' | 'prepare' | 'infer' | 'finish' | 'encode';

export interface SrRunRequest {
  type: 'run';
  id: number;
  /** Imagen de partida (el original, o el original con lo eliminado). */
  source: Blob;
  plan: UpscalePlan;
  tile: number;
  overlap: number;
}

export type SrErrorCode = 'ai-no-model' | 'ai-bad-sr-model' | 'ai-failed' | 'upscale-memory';

export interface SrDone {
  type: 'done';
  id: number;
  blob: Blob;
  width: number;
  height: number;
  backend: AiBackend;
  /** Factor del modelo, leído de su salida. */
  scale: number;
  tiles: number;
  /** Tiempo dentro del modelo, en ms. */
  inferMs: number;
  /** Lectura, remuestreo final y PNG, en ms. */
  timings: { decode: number; resample: number; encode: number };
}

export type SrResponse =
  | { type: 'stage'; id: number; stage: SrStage; backend: AiBackend | null }
  | { type: 'tile'; id: number; done: number; total: number; inferMs: number }
  | SrDone
  | { type: 'error'; id: number; code: SrErrorCode; detail: string };
