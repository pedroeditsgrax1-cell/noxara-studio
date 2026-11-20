// Diálogos del editor: atajos, insertar imagen y conflicto entre pestañas.
import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { isImageMime } from '../../core/assets/types';
import { assetRef } from '../../core/document/model';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { insertImage, setBackground, setObjectImage } from '../../state/editor/actions';
import { resolveKeepMine, resolveUseTheirs } from '../../state/editor/session';
import { toastSuccess } from '../../state/toasts';
import { useEditor, type ImagePicker } from '../../state/editor/store';
import type { AssetRecord } from '../../storage/types';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SearchField } from '../../ui/Field';
import { AssetImage } from '../library/AssetImage';
import { importFiles } from '../library/actions';

/** Ancho inicial de la baldosa de un fondo en mosaico, como fracción de la página. */
const TILE_FRACTION = 0.25;

export function ShortcutsDialog() {
  const open = useEditor((state) => state.shortcutsOpen);
  if (!open) return null;
  return (
    <Dialog wide title={t.editor.shortcuts.title} onClose={() => useEditor.setState({ shortcutsOpen: false })}>
      <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {t.editor.shortcuts.items.map(([keys, label]) => (
          <div key={keys} className="flex items-center justify-between gap-3 border-b border-line py-1.5 text-sm">
            <dt className="text-soft">{label}</dt>
            <dd>
              <kbd className="bg-accent px-1.5 py-0.5 text-xs whitespace-nowrap text-on-accent">{keys}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-muted">{t.editor.shortcuts.note}</p>
    </Dialog>
  );
}

function pickAsset(asset: AssetRecord, picker: ImagePicker): void {
  if (picker.mode === 'insert') insertImage(asset);
  if (picker.mode === 'replace') setObjectImage(picker.id, asset);
  if (picker.mode === 'background') {
    setBackground({ type: 'image', src: assetRef(asset.id), fit: picker.fit, scale: picker.fit === 'tile' ? TILE_FRACTION : 1 });
  }
}

/**
 * Mejora, bloque 4: importar desde el editor ya usa la imagen (un solo paso). Al insertar entran
 * todas las importadas (desplazadas); al sustituir o elegir fondo, la primera. Quedan además en la
 * biblioteca.
 */
async function importAndUse(files: readonly File[], picker: ImagePicker, close: () => void): Promise<void> {
  const imported = (await importFiles(files)).filter((asset) => isImageMime(asset.type));
  const [first] = imported;
  if (!first) return;
  close();
  // Cada imagen insertada cae en un sitio libre (no una encima de otra).
  if (picker.mode === 'insert') for (const asset of imported) insertImage(asset);
  else pickAsset(first, picker);
  toastSuccess(t.editor.images.importedAndUsed(imported.length, picker.mode));
}

const TITLES: Record<ImagePicker['mode'], string> = {
  insert: t.editor.images.title,
  replace: t.editor.images.replaceTitle,
  background: t.editor.images.backgroundTitle,
};

export function ImagePickerDialog() {
  const picker = useEditor((state) => state.imagePicker);
  const assets = useData((state) => state.assets);
  const [query, setQuery] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  if (!picker) return null;
  const close = () => useEditor.setState({ imagePicker: null });
  const images = assets.filter((asset) => isImageMime(asset.type));
  const needle = query.trim().toLocaleLowerCase('es-MX');
  const visible = images.filter((asset) => asset.name.toLocaleLowerCase('es-MX').includes(needle));

  return (
    <Dialog wide title={TITLES[picker.mode]} onClose={close}>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label={t.editor.images.search}
          placeholder={t.editor.images.search}
          value={query}
          className="min-w-0 flex-1"
          onChange={(event) => setQuery(event.target.value)}
        />
        <input
          ref={fileRef}
          data-testid="importar-imagen"
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void importAndUse(files, picker, close);
          }}
        />
        <Button onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.editor.images.import}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">{t.editor.images.importHint}</p>
      {images.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          {t.editor.images.empty}{' '}
          <Link to={paths.library} className="text-highlight underline">
            {t.editor.images.openLibrary}
          </Link>
        </p>
      ) : (
        <ul className="mt-4 grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
          {visible.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                className="checker block w-full border border-line hover:border-highlight"
                aria-label={t.editor.images.insert(asset.name)}
                title={asset.name}
                onClick={() => {
                  pickAsset(asset, picker);
                  close();
                }}
              >
                <AssetImage asset={asset} alt="" className="aspect-square w-full object-contain" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function ConflictDialog({ onHide }: { onHide: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={t.editor.conflict.title} onClose={onHide}>
      <p className="text-sm text-soft">{t.editor.conflict.body}</p>
      <div className="mt-5 flex flex-col gap-2">
        <Button variant="primary" disabled={busy} onClick={resolveKeepMine}>
          {t.editor.conflict.keepMine}
        </Button>
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void resolveUseTheirs().finally(() => setBusy(false));
          }}
        >
          {t.editor.conflict.useTheirs}
        </Button>
      </div>
    </Dialog>
  );
}
