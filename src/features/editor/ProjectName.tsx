// Nombre editable: guarda al salir del campo o con Intro; Esc lo deshace.
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/es-MX';
import { cn } from '../../ui/cn';
import { saveName } from '../projects/actions';

interface ProjectNameProps {
  id: string;
  name: string;
  compact?: boolean;
  readOnly?: boolean;
}

export function ProjectName({ id, name, compact, readOnly }: ProjectNameProps) {
  const [draft, setDraft] = useState(name);
  // Mejora, bloque 4: en el celular el nombre se lee entero (hasta dos líneas) y se toca para cambiarlo.
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setDraft(name), [name]);
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = async () => {
    setEditing(false);
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(name);
      return;
    }
    if (draft.trim() === name) return;
    const saved = await saveName(id, draft);
    if (!saved) setDraft(name);
  };

  const input = (
    <input
      ref={inputRef}
      aria-label={t.editor.nameLabel}
      value={draft}
      maxLength={120}
      readOnly={readOnly}
      className={
        compact
          ? cn('font-display w-full truncate border-b border-transparent bg-transparent px-1 py-1 text-sm font-semibold hover:border-rail-soft focus:border-on-rail', !editing && 'max-sm:hidden')
          : 'font-display w-full border-b border-transparent bg-transparent py-1 text-2xl font-semibold tracking-tight hover:border-line focus:border-highlight md:text-3xl'
      }
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );

  if (!compact) return input;
  return (
    <>
      {input}
      {!editing && (
        <button
          type="button"
          className="project-name-narrow font-display sm:hidden"
          aria-label={t.editor.renameNarrow(name)}
          disabled={readOnly}
          onClick={() => setEditing(true)}
          data-nombre-celular=""
        >
          {name}
        </button>
      )}
    </>
  );
}
