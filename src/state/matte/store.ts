// Estado de «Quitar fondo». Lo comparten el modo foto del editor (el resultado es la máscara de
// la foto, editable con el pincel) y la herramienta propia (el resultado es un PNG sin fondo que
// solo se guarda en la biblioteca si se pulsa «Guardar»).
import { create } from 'zustand';
import type { MatteStage } from '../../ai/matte-protocol';
import type { AiBackend } from '../../ai/protocol';
import type { ImageSource } from '../../features/ai/source';

export interface MatteResult {
  blob: Blob;
  width: number;
  height: number;
  seconds: number;
  backend: AiBackend;
  coverage: number;
  refine: boolean;
  /** Ya se guardó en la biblioteca: no se guarda dos veces. */
  savedId?: string;
}

export interface MatteState {
  /** Herramienta propia: la imagen elegida. */
  status: 'empty' | 'loading' | 'ready' | 'error';
  source: ImageSource | null;
  error: string | null;
  phase: 'idle' | 'processing';
  stage: MatteStage | null;
  backend: AiBackend | null;
  startedAt: number;
  /** Refinar el borde con los colores de la foto (pelo, contornos finos). */
  refine: boolean;
  result: MatteResult | null;
  /** «Antes» muestra la foto original; «después», el recorte sobre cuadros. */
  showBefore: boolean;
  /** Línea de estado del panel (hecho, cancelado…). */
  notice: string | null;
}

export const INITIAL_MATTE_STATE: MatteState = {
  status: 'empty',
  source: null,
  error: null,
  phase: 'idle',
  stage: null,
  backend: null,
  startedAt: 0,
  refine: true,
  result: null,
  showBefore: false,
  notice: null,
};

export const useMatte = create<MatteState>(() => INITIAL_MATTE_STATE);
