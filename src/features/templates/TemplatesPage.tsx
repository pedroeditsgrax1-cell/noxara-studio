import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { t } from '../../i18n/es-MX';
import { TEMPLATE_CATEGORIES, type TemplateCategory } from '../../i18n/redes.es-MX';
import { EmptyState, PageBody, PageHeader, SectionLabel } from '../../ui/Bits';
import { MyTemplatesSection } from './MyTemplates';
import { cn } from '../../ui/cn';
import { SearchField } from '../../ui/Field';
import { matches } from '../../ui/format';
import { usePageTitle } from '../../ui/hooks';
import { TEMPLATES, type TemplateEntry } from './catalog';
import { MODE_TEMPLATE_CATEGORIES } from '../../core/modes';
import { useAppMode } from '../../state/mode';
import { TemplateDialog, TemplateTile } from './TemplateTile';

/** Mejora, bloque 5: se filtra por categoría de redes (cuadrada, historia, carrusel…). */
const CATEGORIES = TEMPLATE_CATEGORIES.filter((category) => TEMPLATES.some((template) => template.category === category));

export function TemplatesPage() {
  usePageTitle(t.templates.title);
  const [params, setParams] = useSearchParams();
  const [category, setCategory] = useState<TemplateCategory | null>(null);
  const [selected, setSelected] = useState<TemplateEntry | null>(null);
  const query = params.get('q') ?? '';
  // Versión 1.2.3: solo las plantillas del modo en uso.
  const mode = useAppMode((state) => state.mode);
  const categories = useMemo(() => (mode ? CATEGORIES.filter((value) => MODE_TEMPLATE_CATEGORIES[mode].includes(value)) : CATEGORIES), [mode]);

  const visible = useMemo(
    () =>
      TEMPLATES.filter(
        (template) =>
          categories.includes(template.category) &&
          (category === null || template.category === category) &&
          (query.trim() === '' || matches(`${template.name} ${template.keywords} ${t.kinds[template.kind]} ${t.redes.categories[template.category]}`, query)),
      ),
    [categories, category, query],
  );

  const filterButton = (value: TemplateCategory | null, label: string) => (
    <li key={value ?? 'todas'}>
      <button
        type="button"
        aria-pressed={category === value}
        onClick={() => setCategory(value)}
        data-categoria={value ?? 'todas'}
        className={cn(
          'min-h-9 px-3 text-sm whitespace-nowrap transition-colors duration-150',
          category === value ? 'bg-accent text-on-accent' : 'text-muted hover:text-content',
        )}
      >
        {label}
      </button>
    </li>
  );

  return (
    <PageBody>
      <PageHeader title={t.templates.title} lead={t.templates.lead} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SearchField
          label={t.templates.searchLabel}
          placeholder={t.templates.searchPlaceholder}
          value={query}
          className="max-w-xs"
          onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
        />
        {categories.length > 1 && (
          <ul aria-label={t.redes.categoryFilter} className="flex flex-wrap gap-1" data-guia="categorias-plantillas">
            {filterButton(null, t.common.all)}
            {categories.map((value) => filterButton(value, t.redes.categories[value]))}
          </ul>
        )}
      </div>
      <MyTemplatesSection query={query} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <SectionLabel>{t.templates.included}</SectionLabel>
        <p className="text-xs text-muted" aria-live="polite" data-cuenta-plantillas={visible.length}>
          {t.redes.templateCount(visible.length)}
        </p>
      </div>
      <div className="mt-4" />
      {visible.length === 0 ? (
        <EmptyState title={t.templates.emptyTitle} body={t.templates.emptyBody} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] items-end gap-x-4 gap-y-8 md:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
          {visible.map((template) => (
            <li key={template.id}>
              <TemplateTile template={template} onOpen={() => setSelected(template)} />
            </li>
          ))}
        </ul>
      )}
      {selected && <TemplateDialog template={selected} onClose={() => setSelected(null)} />}
    </PageBody>
  );
}
