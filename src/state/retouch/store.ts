// Estado de «Eliminar objetos» en el modo foto. La selección es trabajo en curso: vive en
// memoria con su propio deshacer por trazo y no entra en el documento. Lo único que llega al
// documento es el resultado aceptado (un paso de historial).
import { create } from 'zustand';
import type { AiBackend, AiStage } from '../../ai/protocol';
import type { CropRect, RetouchFormat } from '../../core/photo/types';
import type { SelectionOp } from '../../core/retouch/selection';

export type SelectTool = 'brush' | 'polygon' | 'rect';
/** Rellenar (clásico o con IA) o dejar transparente lo seleccionado. */
export type RetouchMethod = 'classic' | 'ai' | 'erase';

export interface RetouchBrush {
  /** Diámetro en % del lado mayor de la foto. */
  size: number;
  /** De 0 (borde muy suave) a 100 (borde duro). */
  hardness: number;
  /** Suavizado del pulso: 0, el trazo sigue al puntero; 100, muy estable. */
  precision: number;
}

/** Resultado listo para revisar: aún no está en el documento. */
export interface RetouchPreview {
  /** La foto ya compuesta con el parche (vista «Eliminar objetos»), para mostrarla. */
  bitmap: ImageBitmap;
  /** PNG del parche, lo que se guarda al aceptar. */
  blob: Blob;
  rect: CropRect;
  format: RetouchFormat;
  width: number;
  height: number;
  method: RetouchMethod;
  backend: AiBackend | null;
  /** Parche sobre el que se calculó: si el documento cambia, la vista previa ya no vale. */
  baseSrc: string | null;
  seconds: number;
}

export interface RetouchState {
  selectTool: SelectTool;
  op: SelectionOp;
  brush: RetouchBrush;
  /** Píxeles de la foto para expandir, contraer o suavizar. */
  edge: number;
  showSelection: boolean;
  method: RetouchMethod;
  /** Sube con cada cambio de la selección: repinta la capa. */
  version: number;
  canUndo: boolean;
  canRedo: boolean;
  empty: boolean;
  /** Hay un polígono a medias (Esc lo cancela, Intro lo cierra). */
  polygonOpen: boolean;
  phase: 'select' | 'processing' | 'preview';
  progress: number;
  stage: AiStage | null;
  backend: AiBackend | null;
  startedAt: number;
  preview: RetouchPreview | null;
  /** Vista dividida antes / después de la vista previa. */
  compare: boolean;
  /** Aviso en el propio panel (aplicado, cancelado): un aviso flotante taparía sus botones. */
  notice: string | null;
}

export const INITIAL_RETOUCH_STATE: RetouchState = {
  selectTool: 'brush',
  op: 'add',
  brush: { size: 6, hardness: 80, precision: 30 },
  edge: 4,
  showSelection: true,
  method: 'classic',
  version: 0,
  canUndo: false,
  canRedo: false,
  empty: true,
  polygonOpen: false,
  phase: 'select',
  progress: 0,
  stage: null,
  backend: null,
  startedAt: 0,
  preview: null,
  compare: false,
  notice: null,
};

export const useRetouch = create<RetouchState>(() => INITIAL_RETOUCH_STATE);

/** Lo que la persona eligió (herramienta, pincel, método) se conserva entre fotos. */
export function resetRetouchWork(): void {
  const { preview, selectTool, op, brush, edge, showSelection, method } = useRetouch.getState();
  preview?.bitmap.close();
  useRetouch.setState({ ...INITIAL_RETOUCH_STATE, selectTool, op, brush, edge, showSelection, method });
}
