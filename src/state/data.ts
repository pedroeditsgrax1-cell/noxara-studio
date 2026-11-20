// Copia en memoria de proyectos, carpetas, recursos y plantillas propias para las pantallas.
// La fuente de verdad es siempre IndexedDB.
import { create } from 'zustand';
import { listLibraryAssets } from '../storage/assets';
import { listFolders } from '../storage/folders';
import { listProjects } from '../storage/projects';
import { listTemplates } from '../storage/templates';
import type { AssetRecord, Folder, ProjectMeta, TemplateRecord } from '../storage/types';
import { announceChange, onExternalChange } from './sync';

interface DataState {
  status: 'loading' | 'ready' | 'error';
  error: unknown;
  projects: ProjectMeta[];
  folders: Folder[];
  assetFolders: Folder[];
  assets: AssetRecord[];
  /** Plantillas propias (Etapa 8), de la más reciente a la más antigua. */
  templates: TemplateRecord[];
}

export const useData = create<DataState>(() => ({
  status: 'loading',
  error: null,
  projects: [],
  folders: [],
  assetFolders: [],
  assets: [],
  templates: [],
}));

// Evita que una lectura lenta sobrescriba a otra más reciente.
let latestRefresh = 0;

export async function refreshData(): Promise<void> {
  const ticket = ++latestRefresh;
  try {
    const [projects, folders, assetFolders, assets, templates] = await Promise.all([
      listProjects(),
      listFolders('projects'),
      listFolders('assets'),
      listLibraryAssets(),
      listTemplates(),
    ]);
    if (ticket === latestRefresh) useData.setState({ status: 'ready', error: null, projects, folders, assetFolders, assets, templates });
  } catch (error) {
    if (ticket === latestRefresh) useData.setState({ status: 'error', error });
  }
}

/** Ejecuta un cambio, recarga la copia en memoria y avisa a otras pestañas. */
export async function mutate<Result>(change: () => Promise<Result>): Promise<Result> {
  const result = await change();
  await refreshData();
  announceChange();
  return result;
}

/**
 * Actualiza un proyecto en memoria sin releer todo. El autoguardado corre muy seguido
 * y no debe recargar la galería cada vez.
 */
export function applyProjectMeta(meta: ProjectMeta): void {
  useData.setState((state) => ({
    projects: state.projects.map((project) => (project.id === meta.id ? meta : project)),
  }));
}

export function startDataSync(): () => void {
  void refreshData();
  return onExternalChange(() => void refreshData());
}
