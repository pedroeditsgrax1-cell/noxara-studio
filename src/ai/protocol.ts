// Mensajes entre la app y el Worker de IA.
import type { GrayImage } from '../core/photo/pipeline';
import type { CropRect, RetouchFormat } from '../core/photo/types';

export type AiBackend = 'webgpu' | 'wasm';

export type AiStage = 'model' | 'prepare' | 'infer' | 'merge';

export interface AiRunRequest {
  type: 'run';
  id: number;
  /** Archivo original y lado al que se lee. */
  original: Blob;
  side: number;
  /** Parche anterior, si ya se eliminó algo. */
  patch: { blob: Blob; rect: CropRect; format: RetouchFormat } | null;
  selection: GrayImage;
}

export type AiRequest = AiRunRequest;

export type AiErrorCode = 'ai-no-model' | 'ai-bad-model' | 'ai-failed' | 'retouch-empty';

export type AiResponse =
  | { type: 'stage'; id: number; stage: AiStage; backend: AiBackend | null }
  | { type: 'done'; id: number; blob: Blob; rect: CropRect; format: RetouchFormat; width: number; height: number; backend: AiBackend; inferMs: number }
  | { type: 'error'; id: number; code: AiErrorCode; detail: string };
