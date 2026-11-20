// Recorte libre de «Recortar, mejorar y ampliar»: el panel (proporciones, medidas exactas en
// píxeles, quitar) y la vista con el recuadro sobre la foto entera. El recuadro es el mismo
// componente que el recorte del modo foto (ratón, dedo y teclado).
import { Crop, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  cropAspectRatio,
  cropForAspect,
  cropFromFractions,
  cropToFractions,
  resizeCropField,
  UPSCALE_CROP_ASPECTS,
  type PixelCrop,
} from '../../core/upscale/crop';
import { t } from '../../i18n/es-MX';
import { useUpscale } from '../../state/upscale/store';
import { cn } from '../../ui/cn';
import { useObjectUrl } from '../../ui/hooks';
import { formatSize } from '../../ui/format';
import { NumberField, PanelSection } from '../editor/panels/fields';
import { CropOverlay } from '../photo/CropOverlay';
import { fitRect } from '../photo/view-math';
import { setUpscaleCrop } from './actions';

const LABELS = { area: t.upscale.crop.area, handles: t.upscale.crop.handles };

export function UpscaleCropFields({ locked }: { locked: boolean }) {
  const source = useUpscale((state) => state.source);
  const crop = useUpscale((state) => state.settings.crop);
  const editing = useUpscale((state) => state.cropEditing);
  const aspect = useUpscale((state) => state.cropAspect);
  if (!source) return null;
  const ratio = cropAspectRatio(aspect, source);
  const current: PixelCrop = crop ?? { x: 0, y: 0, width: source.width, height: source.height };
  const setField = (field: 'x' | 'y' | 'width' | 'height', value: number) => {
    setUpscaleCrop(resizeCropField(current, source, field, Math.round(value), ratio));
    useUpscale.setState({ cropEditing: true });
  };
  const chooseAspect = (next: (typeof UPSCALE_CROP_ASPECTS)[number]) => {
    useUpscale.setState({ cropAspect: next, cropEditing: true });
    const value = cropAspectRatio(next, source);
    if (value !== null) setUpscaleCrop(cropForAspect(source, value, crop));
  };
  return (
    <PanelSection title={t.upscale.crop.title}>
      <div className="grid gap-2" data-upscale="recorte">
        <p className="text-xs text-soft">{t.upscale.crop.hint}</p>
        <button
          type="button"
          aria-pressed={editing}
          disabled={locked}
          className={cn('panel-action', editing && 'chip-active')}
          data-upscale="recortar"
          onClick={() => useUpscale.setState({ cropEditing: !editing })}
        >
          <Crop size={15} aria-hidden />
          {editing ? t.upscale.crop.done : t.upscale.crop.edit}
        </button>
        {editing && <p className="text-xs text-muted">{t.upscale.crop.editing}</p>}
        <div role="group" aria-label={t.upscale.crop.aspect} className="grid grid-cols-4 gap-1">
          {UPSCALE_CROP_ASPECTS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={aspect === id}
              disabled={locked}
              className={cn('panel-action', aspect === id && 'chip-active')}
              data-upscale-aspect={id}
              onClick={() => chooseAspect(id)}
            >
              {t.upscale.crop.aspects[id]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2" data-upscale="recorte-medidas">
          <NumberField label={t.upscale.crop.x} value={current.x} min={0} max={source.width - 1} digits={0} disabled={locked} onCommit={(value) => setField('x', value)} />
          <NumberField label={t.upscale.crop.y} value={current.y} min={0} max={source.height - 1} digits={0} disabled={locked} onCommit={(value) => setField('y', value)} />
          <NumberField label={t.upscale.crop.width} value={current.width} min={1} max={source.width} digits={0} disabled={locked} onCommit={(value) => setField('width', value)} />
          <NumberField label={t.upscale.crop.height} value={current.height} min={1} max={source.height} digits={0} disabled={locked} onCommit={(value) => setField('height', value)} />
        </div>
        <p className="text-xs tabular-nums" data-upscale="zona" role="status">
          {crop ? t.upscale.crop.zone(formatSize(crop.width, crop.height), crop.x, crop.y) : t.upscale.crop.none}
        </p>
        <button type="button" className="panel-action" disabled={locked || !crop} data-upscale="quitar-recorte" onClick={() => setUpscaleCrop(null)}>
          <X size={15} aria-hidden />
          {t.upscale.crop.clear}
        </button>
      </div>
    </PanelSection>
  );
}

function useArea(ref: RefObject<HTMLDivElement | null>) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setArea({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [ref]);
  return area;
}

/** La foto entera con el recuadro de recorte encima. */
export function UpscaleCropStage({ disabled }: { disabled: boolean }) {
  const source = useUpscale((state) => state.source);
  const crop = useUpscale((state) => state.settings.crop);
  const aspect = useUpscale((state) => state.cropAspect);
  const url = useObjectUrl(source?.blob);
  const host = useRef<HTMLDivElement>(null);
  const area = useArea(host);
  const [live, setLive] = useState<ReturnType<typeof cropToFractions> | null>(null);
  if (!source) return null;
  const inner = { width: Math.max(0, area.width - 32), height: Math.max(0, area.height - 32) };
  const placed = inner.width > 0 && inner.height > 0 ? fitRect(source.width / source.height, inner) : null;
  const rect = placed ? { ...placed, x: placed.x + 16, y: placed.y + 16 } : null;
  const ratio = cropAspectRatio(aspect, source);
  const fractions = live ?? cropToFractions(crop, source);
  return (
    <div ref={host} className="photo-stage absolute inset-0" data-upscale="vista-recorte">
      {rect && url && (
        <>
          <div aria-hidden className="checker absolute" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />
          <img src={url} alt="" draggable={false} decoding="async" className="absolute block max-w-none select-none" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />
          <CropOverlay
            rect={rect}
            crop={fractions}
            // En fracciones de la foto: ancho/alto en fracciones = proporción / proporción de la foto.
            ratio={ratio === null ? null : ratio / (source.width / source.height)}
            disabled={disabled}
            labels={LABELS}
            onLive={setLive}
            onCommit={(next) => {
              setLive(null);
              setUpscaleCrop(cropFromFractions(next, source));
            }}
          />
        </>
      )}
    </div>
  );
}
