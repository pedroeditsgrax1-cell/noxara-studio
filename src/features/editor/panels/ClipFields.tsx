// Campos de un clip de video o imagen (mejora, bloque 2): velocidad, al revés, congelar y separar
// el audio; encuadre (encajar, llenar, recortar, fondo desenfocado); y en video, ajustes de luz y
// color con los mismos números que las fotos, filtros y croma.
import { Crosshair, Pause, Pipette, RotateCcw, Split } from 'lucide-react';
import { useId } from 'react';
import { FRAMINGS, SPEED_PRESETS, type ChromaKey, type ClipLook, type FramingMode, type ImageObject, type VideoObject } from '../../../core/document/model';
import { FILTER_IDS } from '../../../core/photo/filters';
import { ADJUSTMENT_RANGES, LEVELS_GAP, type AdjustmentKey } from '../../../core/photo/types';
import { isFrozen, speedOf } from '../../../core/video/clip-media';
import { zoomCrop } from '../../../core/video/format';
import { defaultChroma, neutralLook } from '../../../core/video/look';
import { t } from '../../../i18n/es-MX';
import { useAnimation } from '../../../state/animation';
import { useEditor } from '../../../state/editor/store';
import { freezeAtPlayhead, separateAudioOf, setFraming, setFramingCrop, setKeepPitch, setLook, setReverse, setSpeed } from '../../../state/editor/video';
import { toastErrorText } from '../../../state/toasts';
import { cn } from '../../../ui/cn';
import { PhotoSlider } from '../../photo/PhotoSlider';
import { ColorField, PanelIconButton, PanelSection } from './fields';

const LOOK_SECTIONS: readonly { id: 'light' | 'levels' | 'color' | 'detail'; keys: AdjustmentKey[] }[] = [
  { id: 'light', keys: ['exposure', 'brightness', 'contrast', 'highlights', 'shadows'] },
  { id: 'levels', keys: ['levelsBlack', 'levelsMid', 'levelsWhite', 'fade'] },
  { id: 'color', keys: ['temperature', 'tint', 'hue', 'saturation', 'vibrance'] },
  { id: 'detail', keys: ['blur', 'sharpen', 'vignette'] },
];

/** Velocidad, al revés, congelar y separar el audio de un video. */
export function VideoClipFields({ object, disabled }: { object: VideoObject; disabled: boolean }) {
  const time = useAnimation((state) => state.time);
  const frozen = isFrozen(object);
  const speedId = useId();
  const speed = speedOf(object);
  const start = object.animation?.start ?? 0;
  return (
    <PanelSection title={t.video.clipTiming}>
      <div className="grid gap-2" data-clip-video={object.id}>
        {frozen ? (
          <p className="text-xs text-soft">{t.video.frozenInfo((object.freezeAt ?? 0) / 1000)}</p>
        ) : (
          <>
            <div className="min-w-0">
              <label htmlFor={speedId} className="field-label">
                {t.video.speed}
              </label>
              <select id={speedId} className="panel-input" value={String(speed)} disabled={disabled} onChange={(event) => setSpeed(object.id, Number(event.target.value))} data-velocidad-panel="">
                {!SPEED_PRESETS.some((value) => value === speed) && <option value={String(speed)}>{t.video.speedValue(speed)}</option>}
                {SPEED_PRESETS.map((value) => (
                  <option key={value} value={String(value)}>
                    {t.video.speedValue(value)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" className="size-4 accent-accent" checked={Boolean(object.reverse)} disabled={disabled} onChange={(event) => setReverse(object.id, event.target.checked)} data-invertir="" />
              {t.video.reverse}
            </label>
            {object.reverse && <p className="text-xs text-soft">{t.video.reverseNote}</p>}
            <label className="flex items-center gap-2 text-xs" title={t.video.keepPitchNote}>
              <input type="checkbox" className="size-4 accent-accent" checked={object.keepPitch !== false} disabled={disabled} onChange={(event) => setKeepPitch(object.id, event.target.checked)} data-conservar-tono="" />
              {t.video.keepPitch}
            </label>
            {speed !== 1 && <p className="text-xs text-soft">{object.keepPitch === false ? t.video.speedNote : t.video.keepPitchNote}</p>}
          </>
        )}
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="panel-action" disabled={disabled || frozen || time < start} onClick={() => freezeAtPlayhead(object.id)} data-congelar="">
            <Pause size={15} aria-hidden />
            {t.video.freeze}
          </button>
          <button type="button" className="panel-action" disabled={disabled || frozen || object.muted} onClick={() => separateAudioOf(object.id)} data-separar-audio="">
            <Split size={15} aria-hidden />
            {t.video.separateAudio}
          </button>
        </div>
      </div>
    </PanelSection>
  );
}

/** Encuadre de un clip: libre, encajar, llenar, recortar o fondo desenfocado; y el recorte. */
export function FramingFields({ object, disabled }: { object: ImageObject | VideoObject; disabled: boolean }) {
  const name = useId();
  const mode = object.framing?.mode ?? null;
  const crop = object.framing?.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const zoom = Math.round((1 / Math.max(crop.width, crop.height)) * 100);
  const centerX = Math.round((crop.x + crop.width / 2) * 100);
  const centerY = Math.round((crop.y + crop.height / 2) * 100);
  // El recorte es la misma fracción en los dos lados; al llenar la página se ajusta a su proporción.
  const setCrop = (nextZoom: number, x: number, y: number) => setFramingCrop(object.id, zoomCrop(nextZoom / 100, x / 100, y / 100, 1));
  const options: (FramingMode | null)[] = [null, ...FRAMINGS];
  return (
    <PanelSection title={t.video.framing}>
      <div role="radiogroup" aria-label={t.video.framing} className="grid grid-cols-2 gap-1" data-encuadre={object.id}>
        {options.map((value) => {
          const label = value ? t.video.framings[value] : t.video.framings.free;
          const checked = mode === value;
          return (
            <label key={value ?? 'libre'} className={cn('chip flex cursor-pointer items-center gap-1.5', checked && 'chip-active')}>
              <input type="radio" name={name} className="sr-only" checked={checked} disabled={disabled} onChange={() => setFraming(object.id, value)} data-encuadre-opcion={value ?? 'libre'} />
              <span className="truncate">{label}</span>
            </label>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-soft">{mode ? t.video.framingHints[mode] : t.video.framingFreeHint}</p>
      {mode === 'crop' && (
        <div className="mt-2 grid gap-1" data-recorte-clip="">
          <PhotoSlider label={t.video.cropZoom} value={zoom} min={100} max={800} neutral={100} suffix="%" disabled={disabled} onLive={(value) => setCrop(value, centerX, centerY)} onCommit={(value) => setCrop(value, centerX, centerY)} />
          <PhotoSlider label={t.video.cropX} value={centerX} min={0} max={100} neutral={50} suffix="%" disabled={disabled} onLive={(value) => setCrop(zoom, value, centerY)} onCommit={(value) => setCrop(zoom, value, centerY)} />
          <PhotoSlider label={t.video.cropY} value={centerY} min={0} max={100} neutral={50} suffix="%" disabled={disabled} onLive={(value) => setCrop(zoom, centerX, value)} onCommit={(value) => setCrop(zoom, centerX, value)} />
        </div>
      )}
    </PanelSection>
  );
}

/** Los niveles no dejan que el blanco baje del negro. */
function withAdjustment(look: ClipLook, key: AdjustmentKey, value: number): ClipLook {
  const adjust = { ...look.adjust, [key]: value };
  if (key === 'levelsBlack') adjust.levelsWhite = Math.max(adjust.levelsWhite, value + LEVELS_GAP);
  if (key === 'levelsWhite') adjust.levelsBlack = Math.min(adjust.levelsBlack, value - LEVELS_GAP);
  return { ...look, adjust };
}

/** Luz, color, filtros y croma de un video. */
export function LookFields({ object, disabled }: { object: VideoObject; disabled: boolean }) {
  const look = object.look ?? neutralLook();
  const set = (next: ClipLook, key?: string) => setLook(object.id, next, key);
  const chroma = look.chroma;
  const setChroma = (patch: Partial<ChromaKey>, key?: string) => chroma && set({ ...look, chroma: { ...chroma, ...patch } }, key);
  const pickColor = async () => {
    const Picker = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!Picker) {
      toastErrorText(t.video.eyedropperMissing);
      return;
    }
    try {
      const result = await new Picker().open();
      setChroma({ color: result.sRGBHex.toUpperCase() });
    } catch {
      // Cancelado: nada que hacer.
    }
  };
  return (
    <>
      <PanelSection title={t.video.chroma}>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={chroma !== null}
            disabled={disabled}
            onChange={(event) => set({ ...look, chroma: event.target.checked ? defaultChroma() : null })}
            data-croma=""
          />
          {t.video.chromaOn}
        </label>
        <p className="mt-1 text-xs text-soft">{t.video.chromaHint}</p>
        {chroma && (
          <div className="mt-2 grid gap-1" data-croma-campos="">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-1">
              <ColorField label={t.video.keyColor} value={chroma.color} disabled={disabled} onChange={(color) => setChroma({ color }, 'croma-color')} />
              <PanelIconButton label={t.video.pickColor} disabled={disabled} onClick={() => void pickColor()}>
                <Pipette size={15} aria-hidden />
              </PanelIconButton>
            </div>
            <PhotoSlider label={t.video.similarity} value={chroma.similarity} min={0} max={100} neutral={40} disabled={disabled} onLive={(value) => setChroma({ similarity: value }, 'parecido')} onCommit={(value) => setChroma({ similarity: value }, 'parecido')} />
            <PhotoSlider label={t.video.smoothness} value={chroma.smoothness} min={0} max={100} neutral={12} disabled={disabled} onLive={(value) => setChroma({ smoothness: value }, 'suavidad')} onCommit={(value) => setChroma({ smoothness: value }, 'suavidad')} />
            <PhotoSlider label={t.video.spill} value={chroma.spill} min={0} max={100} neutral={40} disabled={disabled} onLive={(value) => setChroma({ spill: value }, 'reflejo')} onCommit={(value) => setChroma({ spill: value }, 'reflejo')} />
          </div>
        )}
      </PanelSection>
      <PanelSection
        title={t.video.look}
        action={
          <PanelIconButton label={t.video.resetLook} className="layer-icon" disabled={disabled || (!object.look?.filter && JSON.stringify(look.adjust) === JSON.stringify(neutralLook().adjust))} onClick={() => set({ ...neutralLook(), chroma })}>
            <RotateCcw size={13} aria-hidden />
          </PanelIconButton>
        }
      >
        <p className="mb-2 text-xs text-soft">{t.video.lookHint}</p>
        <div role="group" aria-label={t.photo.filters.label} className="grid grid-cols-3 gap-1" data-filtros-clip="">
          {[null, ...FILTER_IDS].map((id) => {
            const label = id ? (t.photo.filters.names[id] ?? id) : t.photo.filters.none;
            const active = (look.filter?.id ?? null) === id;
            return (
              <button
                key={id ?? 'ninguno'}
                type="button"
                aria-pressed={active}
                aria-label={id ? t.photo.filters.choose(label) : label}
                disabled={disabled}
                className={cn('chip truncate', active && 'chip-active')}
                onClick={() => set({ ...look, filter: id ? { id, amount: look.filter?.amount || 100 } : null })}
              >
                {label}
              </button>
            );
          })}
        </div>
        {look.filter && (
          <div className="mt-2">
            <PhotoSlider
              label={t.photo.filters.amount}
              value={look.filter.amount}
              min={0}
              max={100}
              neutral={100}
              suffix="%"
              disabled={disabled}
              onLive={(amount) => look.filter && set({ ...look, filter: { ...look.filter, amount } }, 'filtro')}
              onCommit={(amount) => look.filter && set({ ...look, filter: { ...look.filter, amount } }, 'filtro')}
            />
          </div>
        )}
        {LOOK_SECTIONS.map((section) => (
          <details key={section.id} className="mt-2 border-t border-tint-strong pt-1" data-ajustes-clip={section.id}>
            <summary className="cursor-pointer py-1 text-xs font-semibold text-soft">{t.photo.sections[section.id]}</summary>
            {section.keys.map((key) => {
              const range = ADJUSTMENT_RANGES[key];
              const label = t.photo.adjust[key] ?? key;
              return (
                <PhotoSlider
                  key={key}
                  label={label}
                  value={look.adjust[key]}
                  min={range.min}
                  max={range.max}
                  neutral={range.neutral}
                  suffix={key === 'hue' ? '°' : ''}
                  disabled={disabled}
                  onLive={(value) => set(withAdjustment(look, key, value), key)}
                  onCommit={(value) => set(withAdjustment(look, key, value), key)}
                />
              );
            })}
          </details>
        ))}
      </PanelSection>
    </>
  );
}

/** Ir al panel de la pista desde el inspector (para lo de la línea de tiempo). */
export function OpenInTimeline({ id }: { id: string }) {
  return (
    <button
      type="button"
      className="panel-action w-full"
      onClick={() => {
        useAnimation.setState({ open: true });
        useEditor.setState({ selection: [id], panelTab: 'animate' });
      }}
    >
      <Crosshair size={15} aria-hidden />
      {t.video.openInTimeline}
    </button>
  );
}
