// Campos de un vídeo del lienzo (Etapa 9): recorte en el tiempo, sonido, repetición y encaje.
// Mejora, bloque 2: velocidad, al revés, congelar, separar el audio, encuadre, ajustes y croma.
import { formatTime } from '../../../core/animation/timeline';
import type { VideoObject } from '../../../core/document/model';
import { isFrozen } from '../../../core/video/clip-media';
import { t } from '../../../i18n/es-MX';
import { patchObject } from '../../../state/editor/actions';
import { FramingFields, LookFields, VideoClipFields } from './ClipFields';
import { NumberField, PanelSection, RangeField, SmallSelect } from './fields';

/** Lo más corto que puede quedar un recorte. */
const MIN_TRIM_MS = 100;

export function VideoFields({ object, disabled, nested = false }: { object: VideoObject; disabled: boolean; nested?: boolean }) {
  const set = (patch: Partial<VideoObject>, key?: string) => patchObject(object.id, patch, key ? { id: `video:${key}:${object.id}` } : undefined);
  const total = object.sourceDuration;
  const frozen = isFrozen(object);
  return (
    <>
      <PanelSection title={t.animation.video}>
        <p className="mb-2 text-xs text-soft">{t.animation.videoSource(formatTime(total))}</p>
        <div className="grid grid-cols-2 gap-2" data-video-campos={object.id}>
          <NumberField
            label={t.animation.videoTrimStart}
            value={object.trimStart / 1000}
            min={0}
            max={(total - MIN_TRIM_MS) / 1000}
            digits={2}
            suffix={t.animation.seconds}
            disabled={disabled || frozen}
            onCommit={(value) => set({ trimStart: Math.round(Math.min(value * 1000, object.trimEnd - MIN_TRIM_MS)) })}
          />
          <NumberField
            label={t.animation.videoTrimEnd}
            value={object.trimEnd / 1000}
            min={MIN_TRIM_MS / 1000}
            max={total / 1000}
            digits={2}
            suffix={t.animation.seconds}
            disabled={disabled || frozen}
            onCommit={(value) => set({ trimEnd: Math.round(Math.max(value * 1000, object.trimStart + MIN_TRIM_MS)) })}
          />
          {!object.framing && (
            <div className="col-span-2">
              <SmallSelect
                label={t.animation.videoFit}
                value={object.fit}
                disabled={disabled}
                options={[
                  { value: 'contain', label: t.editor.inspector.fitContain },
                  { value: 'cover', label: t.editor.inspector.fitCover },
                ]}
                onChange={(value) => set({ fit: value as VideoObject['fit'] })}
              />
            </div>
          )}
          <label className="col-span-2 flex items-center gap-2 text-xs">
            <input type="checkbox" className="size-4 accent-accent" checked={object.muted} disabled={disabled || frozen} onChange={(event) => set({ muted: event.target.checked })} />
            {t.animation.videoMuted}
          </label>
          {!object.muted && (
            <div className="col-span-2">
              <RangeField label={t.animation.volume} value={object.volume * 100} min={0} max={100} suffix=" %" disabled={disabled} onChange={(value) => set({ volume: value / 100 }, 'volumen')} />
            </div>
          )}
          <label className="col-span-2 flex items-center gap-2 text-xs">
            <input type="checkbox" className="size-4 accent-accent" checked={object.loop} disabled={disabled || frozen} onChange={(event) => set({ loop: event.target.checked })} />
            {t.animation.videoLoop}
          </label>
        </div>
        <p className="mt-2 text-xs text-soft">{t.animation.videoStill}</p>
      </PanelSection>
      {/* Lo de clip solo en objetos de primer nivel: dentro de un grupo se edita el grupo. */}
      {!nested && (
        <>
          <VideoClipFields object={object} disabled={disabled} />
          <FramingFields object={object} disabled={disabled} />
          <LookFields object={object} disabled={disabled} />
        </>
      )}
    </>
  );
}
