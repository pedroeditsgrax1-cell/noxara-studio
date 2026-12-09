// Buscador global con el patrón de combobox: flechas, Intro y Esc.
import { Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEMPLATES } from '../features/templates/catalog';
import { t } from '../i18n/es-MX';
import { useData } from '../state/data';
import { cn } from '../ui/cn';
import { matches } from '../ui/format';
import { paths } from './paths';

interface Result {
  key: string;
  label: string;
  group: string;
  to: string;
}

const MAX_PER_GROUP = 5;

function searchUrl(base: string, query: string): string {
  return `${base}?q=${encodeURIComponent(query)}`;
}

/** `large`: el buscador grande al centro del inicio (versión 1.2.3, como Canva). */
export function GlobalSearch({ large = false }: { large?: boolean } = {}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const listId = useId();
  const projects = useData((state) => state.projects);
  const assets = useData((state) => state.assets);

  const trimmed = query.trim();

  const results = useMemo<Result[]>(() => {
    if (trimmed === '') return [];
    const fromProjects = projects
      .filter((project) => project.trashedAt === null && matches(project.name, trimmed))
      .slice(0, MAX_PER_GROUP)
      .map((project) => ({
        key: `p-${project.id}`,
        label: project.name,
        group: t.search.groupProjects,
        to: paths.project(project.id),
      }));
    const fromTemplates = TEMPLATES.filter((template) =>
      matches(`${template.name} ${template.keywords}`, trimmed),
    )
      .slice(0, MAX_PER_GROUP)
      .map((template) => ({
        key: `t-${template.id}`,
        label: template.name,
        group: t.search.groupTemplates,
        to: searchUrl(paths.templates, template.name),
      }));
    const fromAssets = assets
      .filter((asset) => matches(asset.name, trimmed))
      .slice(0, MAX_PER_GROUP)
      .map((asset) => ({
        key: `a-${asset.id}`,
        label: asset.name,
        group: t.search.groupAssets,
        to: searchUrl(paths.library, asset.name),
      }));
    return [...fromProjects, ...fromTemplates, ...fromAssets];
  }, [assets, projects, trimmed]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (result: Result) => {
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
    navigate(result.to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setQuery('');
      return;
    }
    if (results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const result = results[active];
      if (result) go(result);
    }
  };

  const showPanel = open && trimmed !== '';
  const activeResult = showPanel ? results[active] : undefined;
  const optionId = (key: string) => `${listId}-${key}`;
  const groups = [...new Set(results.map((result) => result.group))];

  return (
    <div className={cn('relative w-full min-w-0', large ? 'max-w-2xl' : 'max-w-lg')}>
      <Search size={large ? 20 : 16} aria-hidden className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted', large ? 'left-5' : 'left-3')} />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t.search.label}
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeResult ? optionId(activeResult.key) : undefined}
        placeholder={t.search.placeholder}
        autoComplete="off"
        value={query}
        className={cn(
          'w-full border border-control bg-tint text-content placeholder:text-muted hover:border-content',
          large ? 'search-large h-14 pr-5 pl-13 text-base' : 'h-9 pr-3 pl-9 text-sm',
        )}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 text-[11px] text-muted lg:block"
      >
        {query === '' ? t.search.shortcut : ''}
      </span>
      <span role="status" className="sr-only">
        {showPanel ? t.search.resultsCount(results.length) : ''}
      </span>
      <div
        hidden={!showPanel}
        className="animate-pop absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto border border-accent bg-tint-strong py-1"
      >
        {results.length === 0 && <p className="px-3 py-3 text-sm text-muted">{t.search.noResults(trimmed)}</p>}
        <div id={listId} role="listbox" aria-label={t.search.label}>
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden className="px-3 pt-2 pb-1 text-[11px] font-medium text-highlight">
              {group}
            </p>
            {results
              .filter((result) => result.group === group)
              .map((result) => (
                <div
                  key={result.key}
                  id={optionId(result.key)}
                  role="option"
                  aria-selected={result === activeResult}
                  className={cn('cursor-pointer truncate px-3 py-2 text-sm', result === activeResult && 'bg-accent text-on-accent')}
                  onMouseEnter={() => setActive(results.indexOf(result))}
                  // Evita que el campo pierda el foco antes del clic.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => go(result)}
                >
                  {result.label}
                </div>
              ))}
          </div>
        ))}
        </div>
      </div>
    </div>
  );
}
