// Frontera del motor: esto es todo lo que el resto de la app sabe de él.
// Aquí no aparece ningún tipo de Fabric.
import type { DocumentObject, Page, TextObject } from '../core/document/model';
import type { ObjectPatch } from '../core/document/operations';
import type { StageColors } from '../theme/stage-colors';
import type { StepKey } from './history';
import type { Viewport } from './viewport';

export type { StageColors } from '../theme/stage-colors';
export type { StepKey } from './history';
export type { Viewport } from './viewport';

export interface HelperOptions {
  grid: boolean;
  gridSize: number;
  snap: boolean;
  guides: boolean;
}

export interface LiveGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface EngineCallbacks {
  /** Un gesto terminó. `key` funde cambios seguidos en un solo paso de historial. */
  onCommit: (patches: ObjectPatch[], key: StepKey | null) => void;
  onRemoveEmptyText: (id: string) => void;
  /** Se cerró la edición de un texto de grupo y nada más quedó elegido en el lienzo. */
  onChildEditClosed: () => void;
  /** Doble clic en un texto curvo: se edita en el inspector. */
  onEditCurvedText: (id: string) => void;
  /** Doble clic en una foto (también dentro de un grupo): abre la edición fotográfica. */
  onEditPhoto: (id: string) => void;
  onSelection: (ids: string[]) => void;
  onViewport: (viewport: Viewport) => void;
  /** Medidas durante el gesto, a lo sumo una vez por cuadro. `null` al terminar. */
  onLive: (geometry: LiveGeometry | null) => void;
  loadAsset: (assetId: string) => Promise<Blob | undefined>;
}

export interface PageContext {
  page: Page;
  width: number;
  height: number;
}

export interface EditorEngine {
  /** Lleva el lienzo al estado del modelo tocando solo lo que cambió. */
  sync: (context: PageContext) => void;
  select: (ids: readonly string[]) => void;
  setReadOnly: (readOnly: boolean) => void;
  setHelpers: (helpers: HelperOptions) => void;
  /** Colores de las ayudas de edición: los del tema activo. */
  setColors: (colors: StageColors) => void;
  fit: () => void;
  setZoom: (zoom: number) => void;
  zoomStep: (direction: 1 | -1) => void;
  setPanMode: (enabled: boolean) => void;
  /** Hay un gesto en curso: mientras tanto no se debe guardar. */
  isInteracting: () => boolean;
  isEditingText: () => boolean;
  /** Termina la edición de texto y deja lo escrito en el modelo. */
  finishTextEditing: () => void;
  /** Vuelca al modelo el texto en edición sin salir de ella. */
  flushText: () => void;
  /** Devuelve el foco al texto en edición, por ejemplo al cerrar un selector. */
  refocusText: () => void;
  /** Entra a escribir en un texto (mejora, bloque 4: «Editar texto» del menú y doble toque). */
  editText: (id: string) => boolean;
  /**
   * Con la línea de tiempo abierta, el lienzo solo muestra lo que está activo en ese instante (ms de
   * la página); lo elegido fuera de su tramo se ve atenuado. `null`: todo, como siempre.
   */
  setTimeFilter: (time: number | null) => void;
  /** Medidas que tendrá un texto con estas propiedades. */
  measureText: (model: TextObject) => { width: number; height: number; lineWidth: number };
  /** Deja listas las tipografías de unos objetos antes de medirlos o dibujarlos. */
  prepareFonts: (models: readonly DocumentObject[]) => Promise<void>;
  dispose: () => void;
}
