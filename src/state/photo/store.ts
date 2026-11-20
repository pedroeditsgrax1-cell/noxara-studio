// Estado del modo de edición de foto. Lo que se arrastra vive aquí (`live`) y solo llega al
// documento al soltar: así un gesto es un paso de historial y no se guarda a medias.
import { create } from 'zustand';
import type { NoxaraDocument, Page } from '../../core/document/model';
import { findObject } from '../../core/document/tree';
import type { PhotoEdit } from '../../core/photo/types';

export type PhotoTool = 'adjust' | 'crop' | 'perspective' | 'mask' | 'erase' | 'background' | 'retouch' | 'upscale' | 'expand';

/** La foto que se edita: un objeto (imagen o marco, también dentro de un grupo) o el fondo. */
export type PhotoTarget = { kind: 'object'; id: string } | { kind: 'background'; pageId: string };

export interface Brush {
  /** Diámetro en % del lado mayor de la foto que se ve. */
  size: number;
  /** De 0 (borde muy suave) a 100 (borde duro). */
  hardness: number;
  erase: boolean;
}

export interface PhotoState {
  target: PhotoTarget | null;
  tool: PhotoTool;
  /** Edición mientras se arrastra un control. `null`: manda la del documento. */
  live: PhotoEdit | null;
  /** Se mantiene pulsado «ver original». */
  holdOriginal: boolean;
  split: boolean;
  /** Posición de la división, de 0 a 1. */
  splitAt: number;
  showMask: boolean;
  brush: Brush;
  /** Tamaño del original tal como se leyó para editar: da la proporción a cajas y vistas. */
  source: { width: number; height: number } | null;
  /** Hay un trazo de máscara guardándose. */
  savingMask: boolean;
  /** La última esquina movida cruzaría la forma: se avisa y no se aplica. */
  perspectiveInvalid: boolean;
  /** Opacidad mientras se arrastra su control. */
  liveOpacity: number | null;
  status: 'loading' | 'ready' | 'error';
}

export const INITIAL_PHOTO_STATE: PhotoState = {
  target: null,
  tool: 'adjust',
  live: null,
  holdOriginal: false,
  split: false,
  splitAt: 0.5,
  showMask: true,
  brush: { size: 12, hardness: 60, erase: false },
  source: null,
  savingMask: false,
  liveOpacity: null,
  perspectiveInvalid: false,
  status: 'loading',
};

export const usePhoto = create<PhotoState>(() => INITIAL_PHOTO_STATE);

export interface ResolvedTarget {
  src: string;
  edit: PhotoEdit | null;
  kind: 'image' | 'frame' | 'background';
  name: string | null;
  locked: boolean;
}

/** Lo que hay ahora en el documento para ese destino, o `null` si ya no existe o no tiene foto. */
export function resolveTarget(doc: NoxaraDocument | null, page: Page | null, target: PhotoTarget | null): ResolvedTarget | null {
  if (!doc || !target) return null;
  if (target.kind === 'background') {
    const owner = doc.pages.find((item) => item.id === target.pageId);
    const background = owner?.background;
    return background?.type === 'image' ? { src: background.src, edit: background.edit ?? null, kind: 'background', name: null, locked: false } : null;
  }
  const object = page ? findObject(page.objects, target.id) : undefined;
  if (object?.type === 'image') return { src: object.src, edit: object.edit ?? null, kind: 'image', name: object.name, locked: object.locked };
  if (object?.type === 'frame' && object.src) return { src: object.src, edit: object.edit ?? null, kind: 'frame', name: object.name, locked: object.locked };
  return null;
}
