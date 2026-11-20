import { RotateCcw, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { EmptyState, PageBody, PageHeader } from '../../ui/Bits';
import { Button, ButtonLink } from '../../ui/Button';
import { formatWhen } from '../../ui/format';
import { usePageTitle } from '../../ui/hooks';
import { deleteForeverWithConfirm, emptyTrashWithConfirm, restore } from '../projects/actions';
import { ProjectThumb } from '../projects/ProjectThumb';

export function TrashPage() {
  usePageTitle(t.trash.title);
  const status = useData((state) => state.status);
  const projects = useData((state) => state.projects);
  const trashed = useMemo(
    () =>
      projects
        .filter((project) => project.trashedAt !== null)
        .sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)),
    [projects],
  );

  return (
    <PageBody>
      <PageHeader
        title={t.trash.title}
        lead={t.trash.lead}
        actions={
          trashed.length > 0 && (
            <Button onClick={() => void emptyTrashWithConfirm(trashed.length)}>
              <Trash2 size={15} aria-hidden />
              {t.trash.empty}
            </Button>
          )
        }
      />
      {status === 'loading' && (
        <p role="status" className="text-sm text-muted">
          {t.common.loading}
        </p>
      )}
      {status === 'ready' && trashed.length === 0 && (
        <EmptyState title={t.trash.emptyStateTitle} body={t.trash.emptyStateBody}>
          <ButtonLink to={paths.projects}>{t.trash.backToProjects}</ButtonLink>
        </EmptyState>
      )}
      <ul className="divide-y divide-line border-y border-line empty:hidden">
        {trashed.map((project) => (
          <li key={project.id} className="flex flex-wrap items-center gap-4 py-3">
            <span className="flex size-16 flex-none items-center justify-center bg-raised">
              <ProjectThumb project={project} className="size-full object-contain opacity-70" />
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium">{project.name}</p>
              <p className="text-xs text-muted">
                {t.trash.trashedAt(formatWhen(project.trashedAt ?? project.updatedAt))}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void restore(project.id)}>
                <RotateCcw size={15} aria-hidden />
                {t.trash.restore}
              </Button>
              <Button variant="ghost" onClick={() => void deleteForeverWithConfirm(project)}>
                {t.trash.deleteForever}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </PageBody>
  );
}
