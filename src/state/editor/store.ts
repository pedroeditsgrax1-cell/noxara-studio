// Estado del editor. El documento es inmutable: cada cambio crea uno nuevo y comparte lo
// demás. Vista y medidas en vivo van aparte porque cambian en cada cuadro.
import { create } from 'zustand';
import type { NoxaraDocument, Page } from '../../core/document/model';
import type { LiveGeometry, Viewport } from '../../editor-engine';
import type { SaveStatus } from './autosave';

export type PanelTab = 'design' | 'animate' | 'versions';
/** Mejora, bloque 5: textos listos (títulos animados y estilos de subtítulo) y kit de marca. */
export type LeftPanel = 'elements' | 'library' | 'texts' | 'brand' | 'audio' | 'orders';

/** Para qué se abre el selector de imágenes. */
export type ImagePicker =
  | { mode: 'insert' }
  /** Imagen o marco que recibe otra imagen. */
  | { mode: 'replace'; id: string }
  | { mode: 'background'; fit: 'cover' | 'tile' };

export interface EditorState {
  projectId: string | null;
  doc: NoxaraDocument | null;
  pageId: string | null;
  selection: string[];
  readOnly: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  saveError: unknown;
  /** En pantallas angostas los paneles son cajones que se abren y cierran. */
  panelOpen: boolean;
  panelTab: PanelTab;
  shortcutsOpen: boolean;
  imagePicker: ImagePicker | null;
  leftPanel: LeftPanel | null;
  /** Diálogo para añadir páginas desde una plantilla (Etapa 8). */
  insertPagesOpen: boolean;
  /** Diálogo de exportar (Etapa 8). */
  exportOpen: boolean;
  /** Mejora, bloque 2: elegir un video, una imagen o un audio para ponerlo en la línea de tiempo. */
  mediaPicker: boolean;
  /** Mejora, bloque 5: cambiar de formato creando una copia adaptada. */
  formatOpen: boolean;
}

export const INITIAL_EDITOR_STATE: EditorState = {
  projectId: null,
  doc: null,
  pageId: null,
  selection: [],
  readOnly: false,
  canUndo: false,
  canRedo: false,
  saveStatus: 'saved',
  saveError: null,
  panelOpen: false,
  panelTab: 'design',
  shortcutsOpen: false,
  imagePicker: null,
  leftPanel: null,
  insertPagesOpen: false,
  exportOpen: false,
  mediaPicker: false,
  formatOpen: false,
};

export const useEditor = create<EditorState>(() => INITIAL_EDITOR_STATE);

export const useViewport = create<Viewport>(() => ({ zoom: 1, panX: 0, panY: 0, width: 1, height: 1 }));

/** Medidas del objeto durante un gesto, sin esperar a que termine. */
export const useLiveGeometry = create<{ geometry: LiveGeometry | null }>(() => ({ geometry: null }));

export function currentPage(state: Pick<EditorState, 'doc' | 'pageId'>): Page | null {
  return state.doc?.pages.find((page) => page.id === state.pageId) ?? null;
}
