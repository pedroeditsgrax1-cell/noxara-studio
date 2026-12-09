// Filtrado y orden de la galería, separados de la pantalla.
import { modeOfProject, type AppMode } from '../../core/modes';
import type { ProjectMeta } from '../../storage/types';
import { matches } from '../../ui/format';

export const ALL_FOLDERS = '';
export const NO_FOLDER_FILTER = 'ninguna';

export const SORTS = ['updated', 'opened', 'created', 'name'] as const;
export type Sort = (typeof SORTS)[number];

export interface ProjectFilter {
  folder: string;
  kind: string;
  favorites: boolean;
  query: string;
  sort: Sort;
}

const COMPARE: Record<Sort, (a: ProjectMeta, b: ProjectMeta) => number> = {
  updated: (a, b) => b.updatedAt - a.updatedAt,
  opened: (a, b) => b.openedAt - a.openedAt,
  created: (a, b) => b.createdAt - a.createdAt,
  name: (a, b) => a.name.localeCompare(b.name, 'es-MX', { sensitivity: 'base', numeric: true }),
};

export function applyFilter(projects: readonly ProjectMeta[], filter: ProjectFilter): ProjectMeta[] {
  return projects
    .filter((project) => {
      if (filter.folder === NO_FOLDER_FILTER && project.folderId !== null) return false;
      if (filter.folder !== ALL_FOLDERS && filter.folder !== NO_FOLDER_FILTER && project.folderId !== filter.folder) {
        return false;
      }
      if (filter.kind !== '' && project.kind !== filter.kind) return false;
      if (filter.favorites && !project.favorite) return false;
      return filter.query.trim() === '' || matches(project.name, filter.query);
    })
    .sort(COMPARE[filter.sort]);
}

export function activeProjects(projects: readonly ProjectMeta[]): ProjectMeta[] {
  return projects.filter((project) => project.trashedAt === null);
}

export function recentProjects(projects: readonly ProjectMeta[], limit: number): ProjectMeta[] {
  return activeProjects(projects)
    .sort((a, b) => Math.max(b.openedAt, b.updatedAt) - Math.max(a.openedAt, a.updatedAt))
    .slice(0, limit);
}

/** Versión 1.2.3: solo los proyectos del modo en uso (sin modo, todos). */
export function inMode(projects: readonly ProjectMeta[], mode: AppMode | null): ProjectMeta[] {
  return mode ? projects.filter((project) => modeOfProject(project) === mode) : [...projects];
}
