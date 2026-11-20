// Mensajes entre la app y el Worker de imagen.
import type { GrayImage, PhotoView } from '../core/photo/pipeline';
import type { CropRect, PhotoEdit, RetouchFormat } from '../core/photo/types';
import type { ResampleMethod } from '../core/upscale/kernels';
import type { UpscalePlan } from '../core/upscale/plan';

/** Cómo se elimina: rellenar con el algoritmo clásico o dejar transparente. */
export type RetouchMode = 'fill' | 'erase';

export interface LoadRequest {
  type: 'load';
  id: number;
  key: string;
  /** Un mapa de bits ya decodificado (los SVG se rasterizan antes) o el archivo tal cual. */
  bitmap?: ImageBitmap;
  blob?: Blob;
  maxSide: number;
  /** Máscara: solo se guarda un canal. */
  gray: boolean;
}

/** Parche de objetos eliminados ya cargado con `load` y su sitio en el original. */
export interface PatchRef {
  key: string;
  rect: CropRect;
  format: RetouchFormat;
}

export interface ProcessRequest {
  type: 'process';
  id: number;
  source: string;
  mask: string | null;
  /** Capa de lo borrado (Borrador), cargada como gris con `load`. */
  erase: string | null;
  patch: PatchRef | null;
  edit: PhotoEdit;
  maxSide: number;
  view: PhotoView;
  tones: boolean;
  overlay: [number, number, number] | null;
}

/** Eliminar lo seleccionado con el relleno clásico o dejarlo transparente. */
export interface RetouchRequest {
  type: 'retouch';
  id: number;
  /** Original cargado al tamaño de trabajo. */
  source: string;
  patch: PatchRef | null;
  selection: GrayImage;
  mode: RetouchMode;
}

/** Ampliación tradicional (Etapa 6): lee el archivo entero, aplica el plan y devuelve el PNG. */
export interface UpscaleRequest {
  type: 'upscale';
  id: number;
  source: Blob;
  plan: UpscalePlan;
  method: ResampleMethod;
}

/** El original con lo eliminado (Etapa 5) puesto, a tamaño completo, como PNG. */
export interface ComposeRequest {
  type: 'compose';
  id: number;
  source: Blob;
  patch: { blob: Blob; rect: CropRect; format: RetouchFormat };
}

export type WorkerRequest =
  | LoadRequest
  | ProcessRequest
  | RetouchRequest
  | UpscaleRequest
  | ComposeRequest
  | { type: 'cancel'; id: number }
  | { type: 'release'; keys: string[] };

export interface RetouchReply {
  type: 'retouched';
  id: number;
  /** PNG del parche nuevo. */
  blob: Blob;
  rect: CropRect;
  format: RetouchFormat;
  width: number;
  height: number;
}

/** PNG de la ampliación o de la composición, y cuánto tardó cada parte (ms). */
export interface ImageReply {
  type: 'image';
  id: number;
  blob: Blob;
  width: number;
  height: number;
  timings: { decode: number; resample: number; encode: number };
}

export type WorkerResponse =
  | { type: 'loaded'; id: number; width: number; height: number }
  | { type: 'progress'; id: number; value: number }
  | { type: 'done'; id: number; bitmap: ImageBitmap; width: number; height: number }
  | RetouchReply
  | ImageReply
  | { type: 'error'; id: number; cancelled: boolean; message: string };
