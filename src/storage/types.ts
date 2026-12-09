// Registros de IndexedDB.
import type { AppMode } from '../core/modes';
import type { AssetCategory, AssetMime } from '../core/assets/types';
import type { DesignKind, NoxaraDocument } from '../core/document/model';
import type { Unit } from '../core/document/units';

/** Metadatos ligeros: es lo único que lee la galería. */
export interface ProjectMeta {
  id: string;
  /** Versión 1.2.3: modo en que se creó. Los de antes no lo tienen: se deduce (`modeOfProject`). */
  mode?: AppMode;
  name: string;
  kind: DesignKind;
  width: number;
  height: number;
  unit: Unit;
  dpi: number;
  pageCount: number;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  favorite: boolean;
  trashedAt: number | null;
  folderId: string | null;
  /** SVG de la primera página, con las imágenes reducidas e incrustadas. */
  thumbnail: string;
  /** Recursos usados; el índice permite saber qué proyectos usan cada recurso. */
  assetIds: string[];
  /**
   * Sube con cada guardado del contenido. Permite detectar que otra pestaña escribió.
   * Los proyectos de la Etapa 1 no lo tienen: cuentan como 0.
   */
  revision?: number;
}

export type VersionReason = 'auto' | 'manual' | 'before-restore' | 'conflict' | 'recovery';

/** Foto del documento en un momento dado. No viaja en el .noxara. */
export interface DocumentVersion {
  id: string;
  projectId: string;
  createdAt: number;
  reason: VersionReason;
  doc: NoxaraDocument;
  thumbnail: string;
  /** Recursos que la versión necesita: se conservan mientras ella exista. */
  assetIds: string[];
}

/** Cambios aún sin guardar, para recuperarlos si la app se cierra de golpe. */
export interface DraftRecord {
  projectId: string;
  sessionId: string;
  /** Crece con cada cambio de la sesión. */
  seq: number;
  /** Revisión sobre la que se hicieron los cambios. */
  baseRevision: number;
  savedAt: number;
  doc: NoxaraDocument;
}

/** Recursos que crea la edición de foto, fuera de la biblioteca. */
export type EditAssetRole = 'mask' | 'retouch';

export interface AssetRecord {
  id: string;
  name: string;
  type: AssetMime;
  category: AssetCategory;
  size: number;
  width: number | null;
  height: number | null;
  favorite: boolean;
  folderId: string | null;
  createdAt: number;
  /**
   * `library`: lo importó la persona y se ve en la biblioteca.
   * `project`: solo existe para los proyectos que lo usan; se borra con el último.
   */
  origin: 'library' | 'project';
  blob: Blob;
  /** Solo fuentes: huella del archivo, para no guardarla dos veces. */
  hash?: string;
  /** Solo fuentes: `false` si su licencia técnica prohíbe incrustarla en un archivo. */
  embeddable?: boolean;
  /** Solo vídeo y audio (Etapa 9): duración en milisegundos. */
  duration?: number;
  /**
   * `mask`: máscara pintada de una foto. Cada trazo crea una nueva (así se deshace por trazo);
   * las que ya nadie usa se borran al cerrar el proyecto que las creó (`ownerId`).
   * `retouch`: parche de objetos eliminados (Etapa 5). Mismo ciclo de vida que la máscara.
   */
  role?: EditAssetRole;
  ownerId?: string;
}

export interface Folder {
  id: string;
  name: string;
  kind: 'projects' | 'assets';
  createdAt: number;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export type StoredDocument = NoxaraDocument;

/**
 * Plantilla propia (Etapa 8): una página o un diseño entero guardado para reutilizarlo. Sus
 * recursos cuentan como usados mientras exista, igual que los de un proyecto o una versión.
 */
export interface TemplateRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Documento con ids propios; al usarlo se copia con ids nuevos. */
  doc: NoxaraDocument;
  /** SVG de la primera página, con las imágenes reducidas. */
  thumbnail: string;
  assetIds: string[];
}

/** Versión 1.2.3: tipos de archivo de Oficina que se guardan con sus propios bytes. */
export type OfficeKind = 'xlsx' | 'docx';

/** Un archivo de Excel o de Word: se guarda en su formato real, listo para descargarse. */
export interface OfficeFile {
  id: string;
  name: string;
  kind: OfficeKind;
  /** El archivo tal cual (.xlsx o .docx). */
  bytes: ArrayBuffer;
  size: number;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  trashedAt: number | null;
}
