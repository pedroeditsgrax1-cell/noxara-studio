// Elegir diseños de varios proyectos (los de Diseño y venta) para un pedido, el stock o el catálogo.
import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { useData } from '../../state/data';
import type { ProjectMeta } from '../../storage/types';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SearchField } from '../../ui/Field';
import { cn } from '../../ui/cn';
import { matches } from '../../ui/format';
import { inMode } from '../projects/filtering';
import { ProjectThumb } from '../projects/ProjectThumb';

export function useSaleProjects(): ProjectMeta[] {
  const projects = useData((state) => state.projects);
  return useMemo(() => inMode(projects.filter((project) => project.trashedAt === null), 'venta').sort((a, b) => b.updatedAt - a.updatedAt), [projects]);
}

interface DesignPickerProps {
  onPick: (projects: ProjectMeta[]) => void;
  onClose: () => void;
  /** Ya elegidos (para el stock y el catálogo). */
  initial?: readonly string[];
}

export function DesignPicker({ onPick, onClose, initial = [] }: DesignPickerProps) {
  const projects = useSaleProjects();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([...initial]);
  const shown = projects.filter((project) => matches(project.name, query));
  const toggle = (id: string) => setChosen((list) => (list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id]));

  return (
    <Dialog
      title={tx.picker.title}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tx.picker.cancel}
          </Button>
          <Button variant="primary" onClick={() => onPick(chosen.flatMap((id) => projects.filter((project) => project.id === id)))}>
            {tx.picker.add(chosen.length)}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">{tx.picker.lead}</p>
      <SearchField label={tx.picker.search} value={query} onChange={(event) => setQuery(event.target.value)} />
      {projects.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{tx.picker.none}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3" data-elegir-disenos="">
          {shown.map((project) => {
            const on = chosen.includes(project.id);
            return (
              <li key={project.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(project.id)}
                  className={cn('relative flex w-full flex-col gap-1.5 border p-1.5 text-left', on ? 'border-accent' : 'border-line hover:border-highlight')}
                >
                  <span className="flex aspect-square w-full items-center justify-center bg-raised">
                    <ProjectThumb project={project} className="size-full object-contain" />
                  </span>
                  <span className="truncate text-xs font-medium">{project.name}</span>
                  {project.pageCount > 1 && <span className="text-[0.6875rem] text-muted">{tx.picker.pages(project.pageCount)}</span>}
                  {on && (
                    <span className="absolute right-1 top-1 grid size-6 place-items-center bg-accent text-on-accent" aria-hidden>
                      <Check size={14} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
