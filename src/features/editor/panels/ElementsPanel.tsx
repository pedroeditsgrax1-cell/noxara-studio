// Panel de elementos: busca en todo el catálogo. Va en su propio trozo: lo pesado solo se
// descarga la primera vez que se abre.
import { ChartColumn, QrCode, Table2, Upload } from 'lucide-react';
import { openQr } from '../../qr/state';
import { openDataDialog } from '../../data/state';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MoreIcon } from '../../../core/elements/more-icons';
import { CATALOG, ELEMENT_KINDS, searchCatalog, type CatalogElement, type ElementKind } from '../../../core/elements/catalog';
import { t } from '../../../i18n/es-MX';
import { insertElement } from '../../../state/editor/actions';
import { useEditor } from '../../../state/editor/store';
import { useSettings } from '../../../state/settings';
import { cn } from '../../../ui/cn';
import { importSvgFile } from '../importing';
import { ElementGrid } from './ElementGrid';

type Filter = 'all' | 'favorites' | ElementKind;

const PREVIEW_PER_KIND = 9;

const insert = (element: CatalogElement) => insertElement(element.seed, element.name);

function KindSection({ kind, items, onMore }: { kind: ElementKind; items: readonly CatalogElement[]; onMore: () => void }) {
  if (items.length === 0) return null;
  const hidden = items.length - PREVIEW_PER_KIND;
  return (
    <section className="px-3 py-2">
      <h3 className="panel-heading mb-2">{t.elements.kinds[kind]}</h3>
      <ElementGrid items={items.slice(0, PREVIEW_PER_KIND)} onInsert={insert} />
      {hidden > 0 && (
        <button type="button" className="panel-link mt-1" onClick={onMore}>
          {t.elements.showMore(hidden)}
        </button>
      )}
    </section>
  );
}

/** Versión 1.2.2: casi 2 000 iconos más de Lucide. Se descargan solo al usarlos. */
function MoreIconsSection({ query }: { query: string }) {
  const [module, setModule] = useState<typeof import('../../../core/elements/more-icons') | null>(null);
  const [limit, setLimit] = useState(60);
  useEffect(() => {
    void import('../../../core/elements/more-icons').then(setModule);
  }, []);
  useEffect(() => setLimit(60), [query]);
  const items = useMemo(() => {
    if (!module) return [];
    return module.searchMoreIcons(query, module.MORE_ICONS, limit + 1).map(
      (icon: MoreIcon): CatalogElement => ({
        id: `icons:lucide:${icon.id}`,
        kind: 'icons',
        name: icon.name,
        search: icon.search,
        seed: { type: 'vector', viewWidth: icon.viewWidth, viewHeight: icon.viewHeight, parts: icon.parts },
      }),
    );
  }, [module, query, limit]);
  if (!module) return <p className="px-3 py-2 text-xs text-muted">Cargando más iconos…</p>;
  if (items.length === 0) return null;
  return (
    <section className="px-3 py-2" data-mas-iconos="">
      <h3 className="panel-heading mb-2">Más iconos (Lucide)</h3>
      <ElementGrid items={items.slice(0, limit)} onInsert={insert} />
      {items.length > limit && (
        <button type="button" className="panel-link mt-1" onClick={() => setLimit((value) => value + 120)}>
          Mostrar más
        </button>
      )}
    </section>
  );
}

export default function ElementsPanel() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const readOnly = useEditor((state) => state.readOnly);
  const favorites = useSettings((state) => state.favoriteElements);
  const fileRef = useRef<HTMLInputElement>(null);

  const found = useMemo(() => {
    const base =
      filter === 'all'
        ? CATALOG
        : filter === 'favorites'
          ? CATALOG.filter((element) => favorites.includes(element.id))
          : CATALOG.filter((element) => element.kind === filter);
    return searchCatalog(query, base);
  }, [query, filter, favorites]);

  const inKind = (kind: ElementKind) => found.filter((element) => element.kind === kind);
  const grouped = filter === 'all' || filter === 'favorites';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-2 border-b border-tint-strong px-3 py-2">
        <input
          type="search"
          aria-label={t.elements.search}
          placeholder={t.elements.searchPlaceholder}
          value={query}
          className="panel-input"
          onChange={(event) => setQuery(event.target.value)}
        />
        <div role="group" aria-label={t.elements.title} className="flex flex-wrap gap-1">
          {(['all', 'favorites', ...ELEMENT_KINDS] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              className={cn('chip', filter === value && 'chip-active')}
              onClick={() => setFilter(value)}
            >
              {value === 'all' ? t.elements.all : value === 'favorites' ? t.elements.favorites : t.elements.kinds[value]}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {found.length === 0 && (
          <p className="px-3 py-3 text-xs text-soft">{filter === 'favorites' && query === '' ? t.elements.noFavorites : t.elements.empty}</p>
        )}
        {grouped
          ? ELEMENT_KINDS.map((kind) => (
              <KindSection key={kind} kind={kind} items={inKind(kind)} onMore={() => setFilter(kind)} />
            ))
          : found.length > 0 && (
              <div className="px-3 py-2">
                <ElementGrid items={found} onInsert={insert} />
              </div>
            )}
        {(filter === 'icons' || (filter === 'all' && query.trim() !== '')) && <MoreIconsSection query={query} />}
      </div>
      <div className="grid gap-1 border-t border-tint-strong px-3 py-2">
        <input
          ref={fileRef}
          data-testid="importar-svg"
          type="file"
          accept=".svg,image/svg+xml"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = '';
            if (file) void importSvgFile(file);
          }}
        />
        {/* Versión 1.2.2: código QR propio (enlace, WhatsApp, WiFi…) con logo al centro. */}
        {/* Versión 1.2.2, etapa 3: tablas y gráficas desde datos escritos o pegados de Excel. */}
        <button type="button" className="panel-action" disabled={readOnly} onClick={() => openDataDialog('tabla')} data-tabla="">
          <Table2 size={15} aria-hidden />
          Tabla
        </button>
        <button type="button" className="panel-action" disabled={readOnly} onClick={() => openDataDialog('grafica')} data-grafica="">
          <ChartColumn size={15} aria-hidden />
          Gráfica
        </button>
        <button type="button" className="panel-action" disabled={readOnly} onClick={openQr} data-codigo-qr="">
          <QrCode size={15} aria-hidden />
          Código QR
        </button>
        <button type="button" className="panel-action" disabled={readOnly} onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.elements.importSvg}
        </button>
        <p className="text-xs text-muted">{t.elements.licenses}</p>
      </div>
    </div>
  );
}
