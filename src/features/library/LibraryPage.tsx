import { Star, Upload } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DROP_BLOCKED_MESSAGE, readDrop, resolveDrop } from '../editor/dropped-images';
import { toastErrorText } from '../../state/toasts';
import { ASSET_CATEGORIES, type AssetCategory } from '../../core/assets/types';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { EmptyState, PageBody, PageHeader } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { SearchField, SelectField } from '../../ui/Field';
import { matches } from '../../ui/format';
import { useBusy, usePageTitle } from '../../ui/hooks';
import { importFiles } from './actions';
import { ALL_ASSETS, AssetFolders, NO_ASSET_FOLDER } from './AssetFolders';
import { ACCEPT_ASSETS } from './assetMenu';
import { AssetTile } from './AssetTile';

const AppElements = lazy(() => import('./AppElements'));

type Section = 'mine' | 'elements';

function SectionTabs({ section, onChange }: { section: Section; onChange: (section: Section) => void }) {
  return (
    <div role="tablist" aria-label={t.library.tabs.label} className="mb-6 flex gap-1 border-b border-line">
      {(['mine', 'elements'] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={section === value}
          className={cn('library-tab', section === value && 'library-tab-active')}
          onClick={() => onChange(value)}
        >
          {t.library.tabs[value]}
        </button>
      ))}
    </div>
  );
}

export function LibraryPage() {
  usePageTitle(t.library.title);
  const status = useData((state) => state.status);
  const assets = useData((state) => state.assets);
  const folders = useData((state) => state.assetFolders);
  const [section, setSection] = useState<Section>('mine');
  const [folder, setFolder] = useState(ALL_ASSETS);
  const [params, setParams] = useSearchParams();
  const [category, setCategory] = useState<AssetCategory | ''>('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, run] = useBusy();
  const inputRef = useRef<HTMLInputElement>(null);
  const query = params.get('q') ?? '';

  const visible = useMemo(
    () =>
      assets.filter(
        (asset) =>
          (category === '' || asset.category === category) &&
          (!onlyFavorites || asset.favorite) &&
          (folder === ALL_ASSETS || (folder === NO_ASSET_FOLDER ? asset.folderId === null : asset.folderId === folder)) &&
          (query.trim() === '' || matches(asset.name, query)),
      ),
    [assets, category, folder, onlyFavorites, query],
  );

  const addFiles = (files: File[]) => {
    if (files.length > 0) void run(() => importFiles(files));
  };

  const onInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    addFiles(files);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    // Versión 1.2.2: también imágenes arrastradas desde otra página web.
    void resolveDrop(readDrop(event.dataTransfer)).then(({ files, failed }) => {
      if (failed > 0) toastErrorText(DROP_BLOCKED_MESSAGE);
      addFiles(files);
    });
  };

  const clearFilters = () => {
    setCategory('');
    setOnlyFavorites(false);
    setFolder(ALL_ASSETS);
    setParams({}, { replace: true });
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      className="min-h-full"
    >
      <PageBody>
        <PageHeader
          title={t.library.title}
          lead={t.library.lead}
          actions={
            <>
              <input ref={inputRef} type="file" accept={ACCEPT_ASSETS} multiple hidden aria-hidden tabIndex={-1} onChange={onInput} />
              <Button variant="primary" disabled={busy} onClick={() => inputRef.current?.click()}>
                <Upload size={15} aria-hidden />
                {busy ? t.library.importing : t.library.import}
              </Button>
            </>
          }
        />

        <SectionTabs section={section} onChange={setSection} />

        {section === 'elements' && (
          <Suspense fallback={<p role="status" className="text-sm text-muted">{t.elements.loading}</p>}>
            <AppElements />
          </Suspense>
        )}

        {section === 'mine' && (
          <>
        <p
          aria-live="polite"
          className={cn(
            'mb-6 border border-dashed px-4 py-3 text-sm transition-colors duration-150',
            dragging ? 'border-highlight text-soft' : 'border-line text-muted',
          )}
        >
          {dragging ? t.library.dropActive : `${t.library.dropHint}. ${t.library.formats}.`}
        </p>
        <p className="-mt-4 mb-6 text-xs text-muted">{t.fonts.rights}</p>

        <AssetFolders folders={folders} assets={assets} selected={folder} onSelect={setFolder} />

        <div className="mb-6 flex flex-wrap items-end gap-3">
          <SearchField
            label={t.library.searchLabel}
            placeholder={t.library.searchPlaceholder}
            value={query}
            className="max-w-xs"
            onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
          />
          <SelectField
            label={t.library.categoryLabel}
            hideLabel
            value={category}
            className="w-52"
            onChange={(event) => setCategory(event.target.value as AssetCategory | '')}
          >
            <option value="">{t.library.categoryAll}</option>
            {ASSET_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t.library.categories[value]}
              </option>
            ))}
          </SelectField>
          <Button
            aria-pressed={onlyFavorites}
            className={cn(onlyFavorites && 'border-highlight! text-soft!')}
            onClick={() => setOnlyFavorites((value) => !value)}
          >
            <Star size={15} aria-hidden fill={onlyFavorites ? 'currentColor' : 'none'} />
            {t.library.onlyFavorites}
          </Button>
        </div>

        {status === 'loading' && (
          <p role="status" className="text-sm text-muted">
            {t.common.loading}
          </p>
        )}
        {status === 'ready' && assets.length === 0 && (
          <EmptyState title={t.library.emptyTitle} body={t.library.emptyBody}>
            <Button variant="primary" onClick={() => inputRef.current?.click()}>
              {t.library.import}
            </Button>
          </EmptyState>
        )}
        {status === 'ready' && assets.length > 0 && visible.length === 0 && (
          <EmptyState title={t.library.emptyFilteredTitle} body={t.library.emptyFilteredBody}>
            <Button onClick={clearFilters}>{t.library.clearFilters}</Button>
          </EmptyState>
        )}
        {visible.length > 0 && (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
            {visible.map((asset) => (
              <li key={asset.id}>
                <AssetTile asset={asset} />
              </li>
            ))}
          </ul>
        )}
          </>
        )}
      </PageBody>
    </div>
  );
}
