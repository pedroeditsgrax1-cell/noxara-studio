// Una hoja de la galería: conserva la proporción real del diseño.
import {
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  MoreHorizontal,
  Pencil,
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import type { ProjectMeta } from '../../storage/types';
import { IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { formatWhen } from '../../ui/format';
import { Menu } from '../../ui/Menu';
import {
  duplicate,
  exportFirstPagePng,
  moveWithPrompt,
  renameWithPrompt,
  saveEditableFile,
  sendToTrash,
  toggleFavorite,
} from './actions';
import { ProjectThumb } from './ProjectThumb';

/** Proporción limitada para que una hoja extrema no rompa la composición. */
export function tileRatio(width: number, height: number): number {
  return Math.min(2.2, Math.max(0.6, width / height));
}

interface ProjectTileProps {
  project: ProjectMeta;
  className?: string;
  style?: CSSProperties;
}

export function ProjectTile({ project, className, style }: ProjectTileProps) {
  const navigate = useNavigate();
  const projectPath = paths.project(project.id);
  const favoriteLabel = project.favorite ? t.projects.actions.unfavorite : t.projects.actions.favorite;

  const menuItems = [
    { label: t.projects.actions.open, icon: <ExternalLink size={15} />, onSelect: () => navigate(projectPath) },
    { label: t.projects.actions.rename, icon: <Pencil size={15} />, onSelect: () => void renameWithPrompt(project) },
    { label: t.projects.actions.duplicate, icon: <Copy size={15} />, onSelect: () => void duplicate(project) },
    { label: favoriteLabel, icon: <Star size={15} />, onSelect: () => void toggleFavorite(project) },
    { label: t.projects.actions.move, icon: <FolderInput size={15} />, onSelect: () => void moveWithPrompt(project) },
    { label: t.projects.actions.export, icon: <Download size={15} />, onSelect: () => void exportFirstPagePng(project) },
    { label: t.projects.actions.saveEditable, icon: <Save size={15} />, onSelect: () => void saveEditableFile(project) },
    { label: t.projects.actions.trash, icon: <Trash2 size={15} />, onSelect: () => void sendToTrash(project) },
  ];

  return (
    <div className={cn('tile relative min-w-0', className)} style={style}>
      <Link to={projectPath} className="group block">
        <span
          className="flex items-center justify-center overflow-hidden border border-line bg-raised transition-colors duration-150 group-hover:border-highlight"
          style={{ aspectRatio: tileRatio(project.width, project.height) }}
        >
          <ProjectThumb project={project} className="size-full object-contain" />
        </span>
        <span className="mt-2 block truncate text-sm font-medium">{project.name}</span>
        <span className="block text-xs text-muted">
          {t.kinds[project.kind]} · {formatWhen(project.updatedAt)}
        </span>
      </Link>
      <div className="absolute top-1 right-1 flex">
        <IconButton
          label={favoriteLabel}
          aria-pressed={project.favorite}
          className={cn('size-8! bg-accent text-on-accent!', !project.favorite && 'tile-actions')}
          data-idle="true"
          onClick={() => void toggleFavorite(project)}
        >
          <Star size={15} aria-hidden fill={project.favorite ? 'currentColor' : 'none'} />
        </IconButton>
        <Menu
          label={t.common.moreActions(project.name)}
          items={menuItems}
          trigger={<MoreHorizontal size={16} aria-hidden />}
          triggerClassName="size-8 bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent-hover"
        />
      </div>
    </div>
  );
}

/** Galería tipo hoja de contactos: cada fila se ajusta al ancho disponible. */
export function ProjectSheet({ projects }: { projects: ProjectMeta[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-6">
      {projects.map((project) => {
        const ratio = tileRatio(project.width, project.height);
        return (
          <li key={project.id} className="max-w-[440px] min-w-0" style={{ flexGrow: ratio, flexBasis: ratio * 170 }}>
            <ProjectTile project={project} />
          </li>
        );
      })}
      {/* Ocupa el resto de la última fila para que sus hojas no se estiren. */}
      <li aria-hidden className="grow-[6]" />
    </ul>
  );
}

/** Tira horizontal para inicio. */
export function ProjectStrip({ projects }: { projects: ProjectMeta[] }) {
  return (
    <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pt-1 pb-3 md:mx-0 md:px-0">
      {projects.map((project) => (
        <li key={project.id} className="flex-none" style={{ width: tileRatio(project.width, project.height) * 170 }}>
          <ProjectTile project={project} />
        </li>
      ))}
    </ul>
  );
}
