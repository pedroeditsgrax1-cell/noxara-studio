// Mensajes entre la app y el Worker de «Quitar fondo».
import type { AiBackend } from './protocol';

export type MatteStage = 'model' | 'prepare' | 'infer' | 'finish';

export interface MatteRunRequest {
  type: 'run';
  id: number;
  /** La foto tal como se ve antes de su edición (el original, o con lo eliminado ya quitado). */
  source: Blob;
  /** Máscara del modo foto de este tamaño (blanco = fondo). */
  mask: { width: number; height: number } | null;
  /** PNG recortado al tamaño de la foto. */
  cutout: boolean;
  /** Refinar el borde con los colores de la foto. */
  refine: boolean;
}

export type MatteErrorCode = 'ai-no-model' | 'ai-bad-matte-model' | 'ai-failed' | 'matte-empty' | 'upscale-memory';

export interface MatteDone {
  type: 'done';
  id: number;
  mask: Blob | null;
  cutout: Blob | null;
  width: number;
  height: number;
  backend: AiBackend;
  /** Parte de la foto que quedó como sujeto (0–1). */
  coverage: number;
  /** Tiempo dentro del modelo, en ms. */
  inferMs: number;
  /** Con WebGPU falló la inferencia y se repitió con WebAssembly. */
  fellBack: boolean;
}

export type MatteResponse =
  | { type: 'stage'; id: number; stage: MatteStage; backend: AiBackend | null }
  | MatteDone
  | { type: 'error'; id: number; code: MatteErrorCode; detail: string };
