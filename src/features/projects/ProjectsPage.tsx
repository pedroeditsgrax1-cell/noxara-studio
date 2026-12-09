import { Star, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { paths } from '../../app/paths';
import type { DesignKind } from '../../core/document/model';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { EmptyState, PageBody, PageHeader } from '../../ui/Bits';
import { Button, ButtonLink } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { SearchField, SelectField } from '../../ui/Field';
import { usePageTitle } from '../../ui/hooks';
import { activeProjects, ALL_FOLDERS, applyFilter, inMode, SORTS, type ProjectFilter, type Sort } from './filtering';
import { useAppMode } from '../../state/mode';
import { FolderList } from './FolderList';
import { OpenProjectButton } from './OpenProjectButton';
import { ProjectSheet } from './ProjectTile';

const SORT_LABELS: Record<Sort, string> = {
  updated: t.projects.sortUpdated,
  opened: t.projects.sortOpened,
  created: t.projects.sortCreated,
  name: t.projects.sortName,
};

export function ProjectsPage() {
  usePageTitle(t.projects.title);
  const status = useData((state) => state.status);
  const allProjects = useData((state) => state.projects);
  const mode = useAppMode((state) => state.mode);
  const projects = useMemo(() => inMode(allProjects, mode), [allProjects, mode]);
  const folders = useData((state) => state.folders);
  const [params, setParams] = useSearchParams();

  // Los filtros viven en la dirección: sobreviven a recargar y a volver atrás.
  const filter = useMemo<ProjectFilter>(() => {
    const sort = params.get('orden') as Sort | null;
    return {
      folder: params.get('carpeta') ?? ALL_FOLDERS,
      kind: params.get('tipo') ?? '',
      favorites: params.get('favoritos') === '1',
      query: params.get('q') ?? '',
      sort: sort && SORTS.includes(sort) ? sort : 'updated',
    };
  }, [params]);

  const setParam = (key: string, value: string) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === '') next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  };

  const active = useMemo(() => activeProjects(projects), [projects]);
  const visible = useMemo(() => applyFilter(active, filter), [active, filter]);
  const kinds = useMemo(() => [...new Set(active.map((project) => project.kind))], [active]);
  const hasRefinements = filter.query !== '' || filter.kind !== '' || filter.favorites;

  return (
    <PageBody>
      <PageHeader
        title={t.projects.title}
        actions={
          <>
            <OpenProjectButton className="sm:hidden" />
            <ButtonLink variant="ghost" to={paths.trash}>
              <Trash2 size={15} aria-hidden />
              {t.projects.trashLink}
            </ButtonLink>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <FolderList
          folders={folders}
          projects={active}
          selected={filter.folder}
          onSelect={(folder) => setParam('carpeta', folder)}
        />
        <div className="min-w-0">
          <div className="mb-6 flex flex-wrap items-end gap-3" role="group" aria-label={t.projects.filterLabel}>
            <SearchField
              label={t.projects.searchLabel}
              placeholder={t.projects.searchPlaceholder}
              value={filter.query}
              className="min-w-0 flex-1 basis-56"
              onChange={(event) => setParam('q', event.target.value)}
            />
            <SelectField
              label={t.projects.typeLabel}
              hideLabel
              value={filter.kind}
              className="w-44"
              onChange={(event) => setParam('tipo', event.target.value)}
            >
              <option value="">{t.projects.typeAll}</option>
              {kinds.map((kind: DesignKind) => (
                <option key={kind} value={kind}>
                  {t.kinds[kind]}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t.projects.sortLabel}
              hideLabel
              value={filter.sort}
              className="w-48"
              onChange={(event) => setParam('orden', event.target.value)}
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {SORT_LABELS[sort]}
                </option>
              ))}
            </SelectField>
            <Button
              aria-pressed={filter.favorites}
              className={cn(filter.favorites && 'border-highlight! text-soft!')}
              onClick={() => setParam('favoritos', filter.favorites ? '' : '1')}
            >
              <Star size={15} aria-hidden fill={filter.favorites ? 'currentColor' : 'none'} />
              {t.projects.onlyFavorites}
            </Button>
          </div>

          {status === 'loading' && (
            <p role="status" className="text-sm text-muted">
              {t.common.loading}
            </p>
          )}
          {status !== 'loading' && visible.length > 0 && <ProjectSheet projects={visible} />}
          {status !== 'loading' && visible.length === 0 && (
            <>
              {active.length === 0 && (
                <EmptyState title={t.projects.emptyTitle} body={t.projects.emptyBody}>
                  <ButtonLink variant="primary" to={paths.create}>
                    {t.top.create}
                  </ButtonLink>
                  <OpenProjectButton />
                </EmptyState>
              )}
              {active.length > 0 && hasRefinements && (
                <EmptyState title={t.projects.emptyFilteredTitle} body={t.projects.emptyFilteredBody}>
                  <Button
                    onClick={() =>
                      setParams(
                        (current) => {
                          const next = new URLSearchParams(current);
                          ['q', 'tipo', 'favoritos'].forEach((key) => next.delete(key));
                          return next;
                        },
                        { replace: true },
                      )
                    }
                  >
                    {t.projects.clearFilters}
                  </Button>
                </EmptyState>
              )}
              {active.length > 0 && !hasRefinements && (
                <EmptyState title={t.projects.emptyFolderTitle} body={t.projects.emptyFolderBody} />
              )}
            </>
          )}
        </div>
      </div>
    </PageBody>
  );
}
