// Estado de «Expandir imagen». Lo comparten el modo foto del editor y la herramienta propia. El
// resultado vive aquí hasta que se aplica, se guarda, se descarga o se descarta.
import { create } from 'zustand';
import type { ExpandStage } from '../../ai/expand-protocol';
import type { AiBackend } from '../../ai/protocol';
import { NO_MARGINS, type ExpandMargins, type ExpandMethod } from '../../core/expand/plan';
import type { ImageSource } from '../../features/ai/source';

export interface ExpandResult {
  blob: Blob;
  width: number;
  height: number;
  margins: ExpandMargins;
  method: ExpandMethod;
  seconds: number;
  backend: AiBackend | null;
  tiles: number;
  /** Escala del lienzo de trabajo (1 = a tamaño real). */
  scale: number;
  /** Ya se guardó en la biblioteca (herramienta propia). */
  savedId?: string;
}

export interface ExpandState {
  status: 'empty' | 'loading' | 'ready' | 'error';
  source: ImageSource | null;
  error: string | null;
  margins: ExpandMargins;
  method: ExpandMethod;
  /** Botón de proporción o porcentaje que dio los márgenes actuales (para marcarlo). */
  preset: string | null;
  phase: 'idle' | 'processing';
  progress: number;
  stage: ExpandStage | null;
  backend: AiBackend | null;
  tiles: { done: number; total: number; fillMs: number } | null;
  startedAt: number;
  result: ExpandResult | null;
  /** Marca en la vista dónde estaba la foto. */
  showFrame: boolean;
  notice: string | null;
}

export const INITIAL_EXPAND_STATE: ExpandState = {
  status: 'empty',
  source: null,
  error: null,
  margins: { ...NO_MARGINS },
  method: 'ai',
  preset: null,
  phase: 'idle',
  progress: 0,
  stage: null,
  backend: null,
  tiles: null,
  startedAt: 0,
  result: null,
  showFrame: true,
  notice: null,
};

export const useExpand = create<ExpandState>(() => INITIAL_EXPAND_STATE);
