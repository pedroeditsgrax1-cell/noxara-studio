// Estado de «Mejorar y ampliar». Lo comparten la vista (comparación con zoom) y el panel, tanto en
// el modo foto del editor como en la herramienta propia. El resultado vive aquí hasta que se
// aplica, se descarga o se descarta: nunca entra en el documento sin pulsar «Aplicar».
import { create } from 'zustand';
import type { AiBackend } from '../../ai/protocol';
import type { SrStage } from '../../ai/upscale-protocol';
import type { CropRect, RetouchFormat } from '../../core/photo/types';
import type { UpscaleCropAspect } from '../../core/upscale/crop';
import { defaultSettings, type UpscaleMethod, type UpscalePlan, type UpscaleSettings } from '../../core/upscale/plan';

/** De dónde sale la imagen: una foto del diseño (con lo eliminado), un recurso o un archivo suelto. */
export type UpscaleOrigin =
  | { kind: 'photo'; assetId: string; patch: { assetId: string; rect: CropRect; format: RetouchFormat } | null }
  | { kind: 'asset'; assetId: string }
  | { kind: 'file' };

export interface UpscaleSource {
  origin: UpscaleOrigin;
  name: string;
  /** Lo que se amplía: el archivo original o, si hay objetos eliminados, el original con ellos quitados. */
  blob: Blob;
  width: number;
  height: number;
}

export interface UpscaleResult {
  blob: Blob;
  width: number;
  height: number;
  method: UpscaleMethod;
  plan: UpscalePlan;
  /** Ajustes que lo produjeron (ver `settingsKey`). */
  key: string;
  seconds: number;
  backend: AiBackend | null;
  /** Solo IA: factor del modelo, teselas y tiempo dentro del modelo. */
  modelScale: number | null;
  tiles: number | null;
  inferMs: number | null;
  /** Ya se guardó en la biblioteca (herramienta propia): no se guarda dos veces. */
  savedId?: string;
}

export type UpscaleZoom = 'fit' | 1 | 2;

export interface UpscaleState {
  status: 'empty' | 'loading' | 'ready' | 'error';
  source: UpscaleSource | null;
  error: string | null;
  settings: UpscaleSettings;
  phase: 'idle' | 'processing';
  progress: number;
  stage: SrStage | null;
  backend: AiBackend | null;
  tiles: { done: number; total: number; inferMs: number } | null;
  startedAt: number;
  result: UpscaleResult | null;
  /** Línea de estado del panel (cancelado, aplicado…). */
  notice: string | null;
  zoom: UpscaleZoom;
  compare: boolean;
  splitAt: number;
  /** Se está dibujando el recorte: la vista enseña la foto entera con el recuadro. */
  cropEditing: boolean;
  /** Proporción fija del recuadro al arrastrar. */
  cropAspect: UpscaleCropAspect;
}

export const INITIAL_UPSCALE_STATE: UpscaleState = {
  status: 'empty',
  source: null,
  error: null,
  settings: defaultSettings(),
  phase: 'idle',
  progress: 0,
  stage: null,
  backend: null,
  tiles: null,
  startedAt: 0,
  result: null,
  notice: null,
  zoom: 'fit',
  compare: true,
  splitAt: 0.5,
  cropEditing: false,
  cropAspect: 'free',
};

export const useUpscale = create<UpscaleState>(() => INITIAL_UPSCALE_STATE);

export function patchSettings(patch: Partial<UpscaleSettings>): void {
  useUpscale.setState((state) => ({ settings: { ...state.settings, ...patch }, notice: null }));
}
