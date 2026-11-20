// Elementos propios de la app dentro de la biblioteca. Se cargan al abrir esta sección.
import { useMemo, useState } from 'react';
import { CATALOG, ELEMENT_KINDS, searchCatalog, type ElementKind } from '../../core/elements/catalog';
import { t } from '../../i18n/es-MX';
import { useSettings } from '../../state/settings';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { SearchField, SelectField } from '../../ui/Field';
import { ElementGrid } from '../editor/panels/ElementGrid';

export default function AppElements() {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<ElementKind | ''>('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const favorites = useSettings((state) => state.favoriteElements);

  const visible = useMemo(() => {
    const base = CATALOG.filter(
      (element) => (kind === '' || element.kind === kind) && (!onlyFavorites || favorites.includes(element.id)),
    );
    return searchCatalog(query, base);
  }, [query, kind, onlyFavorites, favorites]);

  return (
    <>
      <p className="mb-4 max-w-xl text-sm text-muted">{t.library.elementsLead}</p>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <SearchField
          label={t.elements.search}
          placeholder={t.elements.searchPlaceholder}
          value={query}
          className="max-w-xs"
          onChange={(event) => setQuery(event.target.value)}
        />
        <SelectField
          label={t.library.categoryLabel}
          hideLabel
          value={kind}
          className="w-52"
          onChange={(event) => setKind(event.target.value as ElementKind | '')}
        >
          <option value="">{t.library.categoryAll}</option>
          {ELEMENT_KINDS.map((value) => (
            <option key={value} value={value}>
              {t.elements.kinds[value]}
            </option>
          ))}
        </SelectField>
        <Button
          aria-pressed={onlyFavorites}
          className={cn(onlyFavorites && 'border-highlight! text-soft!')}
          onClick={() => setOnlyFavorites((value) => !value)}
        >
          {t.library.onlyFavorites}
        </Button>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted">{onlyFavorites && query === '' ? t.elements.noFavorites : t.elements.empty}</p>
      ) : (
        <ElementGrid items={visible} columns="grid-cols-[repeat(auto-fill,minmax(84px,1fr))]" />
      )}
      <p className="mt-6 text-xs text-muted">{t.elements.licenses}</p>
    </>
  );
}
