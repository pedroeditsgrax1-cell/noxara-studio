// Elegir un video, una imagen o un audio de la biblioteca para ponerlo en la línea de tiempo, en el
// cabezal y en una pista con sitio (mejora, bloque 2). También se puede importar un archivo.
import { Film, Music, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { isAudioMime, isImageMime, isVideoMime } from '../../core/assets/types';
import { formatTime } from '../../core/animation/timeline';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import { useData } from '../../state/data';
import { useEditor } from '../../state/editor/store';
import { addMediaClip } from '../../state/editor/video';
import { toastError } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SearchField } from '../../ui/Field';
import { AssetImage } from '../library/AssetImage';
import { importFiles } from '../library/actions';

export function MediaPickerDialog() {
  const open = useEditor((state) => state.mediaPicker);
  const assets = useData((state) => state.assets);
  const placeAt = useAnimation((state) => state.placeAt);
  const [query, setQuery] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  if (!open) return null;
  const close = () => useEditor.setState({ mediaPicker: false });
  const media = assets.filter((asset) => isVideoMime(asset.type) || isImageMime(asset.type) || isAudioMime(asset.type));
  const needle = query.trim().toLocaleLowerCase('es-MX');
  const visible = media.filter((asset) => asset.name.toLocaleLowerCase('es-MX').includes(needle));
  const pick = (asset: (typeof media)[number]) => {
    close();
    addMediaClip(asset, null, useAnimation.getState().placeAt);
  };

  return (
    <Dialog wide title={t.video.pickerTitle} onClose={close}>
      <p className="text-sm text-soft">{t.video.pickerHint}</p>
      {/* Mejora, bloque 4: al final de su pista (por omisión) o en el cabezal. */}
      <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" data-colocar="">
        <legend className="field-label">{t.video.placeLabel}</legend>
        {(['end', 'playhead'] as const).map((value) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" name="colocar-medio" className="accent-highlight" checked={placeAt === value} onChange={() => useAnimation.setState({ placeAt: value })} data-colocar-opcion={value} />
            {value === 'end' ? t.video.placeEnd : t.video.placePlayhead}
          </label>
        ))}
      </fieldset>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SearchField label={t.video.pickerSearch} placeholder={t.video.pickerSearch} value={query} className="min-w-0 flex-1" onChange={(event) => setQuery(event.target.value)} />
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="video/mp4,video/webm,image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-importar-medio=""
          onChange={async (event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            try {
              const imported = await importFiles(files);
              const [first] = imported;
              if (imported.length === 1 && first) pick(first);
            } catch (error) {
              toastError(error);
            }
          }}
        />
        <Button onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.video.pickerImport}
        </Button>
      </div>
      {media.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t.video.pickerEmpty}</p>
      ) : (
        <ul className="mt-4 grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4" aria-label={t.video.pickerList}>
          {visible.map((asset) => {
            const audio = isAudioMime(asset.type);
            const video = isVideoMime(asset.type);
            return (
              <li key={asset.id}>
                <button
                  type="button"
                  className="block w-full border border-line text-left hover:border-highlight"
                  aria-label={t.video.pickerAdd(asset.name)}
                  title={asset.name}
                  onClick={() => pick(asset)}
                  data-medio={asset.id}
                >
                  {audio ? (
                    <span className="flex aspect-video w-full items-center justify-center bg-tint-strong text-highlight">
                      <Music size={28} aria-hidden />
                    </span>
                  ) : (
                    <span className="checker relative block">
                      <AssetImage asset={asset} alt="" className="aspect-video w-full object-contain" />
                      {video && <Film size={16} aria-hidden className="absolute right-1 bottom-1 text-highlight" />}
                    </span>
                  )}
                  <span className="block truncate px-1.5 py-1 text-xs">
                    {asset.name}
                    {asset.duration ? <span className="text-muted"> · {formatTime(asset.duration)}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
