// Elegir la imagen con la que trabaja una herramienta de IA: una de la biblioteca o un archivo de
// la computadora (que no se guarda hasta que se guarde el resultado).
import { FolderOpen } from 'lucide-react';
import { useRef } from 'react';
import { ASSET_MIME_BY_EXT, isImageMime } from '../../core/assets/types';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { formatSize } from '../../ui/format';
import { AssetImage } from '../library/AssetImage';

const ACCEPT = Object.values(ASSET_MIME_BY_EXT)
  .filter((mime) => mime !== 'image/svg+xml')
  .join(',');

interface ImagePickerProps {
  /** Prefijo de los atributos de prueba. */
  scope: 'matte' | 'expand';
  hint: string;
  chooseLabel: (name: string) => string;
  onAsset: (id: string) => void;
  onFile: (file: File) => void;
}

export function ImagePicker({ scope, hint, chooseLabel, onAsset, onFile }: ImagePickerProps) {
  const assets = useData((state) => state.assets);
  const images = assets.filter((asset) => isImageMime(asset.type) && asset.type !== 'image/svg+xml');
  const fileRef = useRef<HTMLInputElement>(null);
  const mark = (name: string) => ({ [`data-${scope}`]: name });
  return (
    <section className="grid gap-4" {...mark('elegir')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionLabel>{t.upscale.pick.title}</SectionLabel>
        <Button variant="primary" onClick={() => fileRef.current?.click()} {...mark('archivo')}>
          <FolderOpen size={16} aria-hidden />
          {t.upscale.pick.file}
        </Button>
      </div>
      <p className="text-sm text-muted">{hint}</p>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        {...mark('entrada-archivo')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = '';
        }}
      />
      <h2 className="text-base font-semibold">{t.upscale.pick.library}</h2>
      {images.length === 0 ? (
        <p className="text-sm text-muted">{t.upscale.pick.empty}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                className="group grid w-full gap-1 text-left"
                aria-label={chooseLabel(asset.name)}
                {...{ [`data-${scope}-asset`]: asset.id }}
                onClick={() => onAsset(asset.id)}
              >
                <span className="checker block aspect-square overflow-hidden border border-line group-hover:border-highlight">
                  <AssetImage asset={asset} alt="" className="size-full object-contain" />
                </span>
                <span className="truncate text-sm group-hover:text-soft">{asset.name}</span>
                {asset.width && asset.height && <span className="text-xs text-muted tabular-nums">{formatSize(asset.width, asset.height)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
