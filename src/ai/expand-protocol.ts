// Mensajes entre la app y el Worker de «Expandir imagen».
import type { ExpandMargins, ExpandMethod } from '../core/expand/plan';
import type { AiBackend } from './protocol';

export type ExpandStage = 'model' | 'prepare' | 'fill' | 'encode';

export interface ExpandRunRequest {
  type: 'run';
  id: number;
  /** La foto tal como se ve antes de su edición (el original, o con lo eliminado ya quitado). */
  source: Blob;
  margins: ExpandMargins;
  method: ExpandMethod;
}

export type ExpandErrorCode = 'ai-no-model' | 'ai-bad-model' | 'ai-failed' | 'expand-failed' | 'upscale-memory';

export interface ExpandDone {
  type: 'done';
  id: number;
  blob: Blob;
  width: number;
  height: number;
  /** Solo con IA. */
  backend: AiBackend | null;
  tiles: number;
  /** Escala del lienzo de trabajo (1 = a tamaño real). */
  scale: number;
  /** Tiempo dentro del motor de relleno, en ms. */
  fillMs: number;
}

export type ExpandResponse =
  | { type: 'stage'; id: number; stage: ExpandStage; backend: AiBackend | null }
  | { type: 'tile'; id: number; done: number; total: number; fillMs: number }
  | { type: 'progress'; id: number; value: number }
  | ExpandDone
  | { type: 'error'; id: number; code: ExpandErrorCode; detail: string };
