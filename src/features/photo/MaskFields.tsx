// Pincel y opciones de la máscara.
import { Eraser, FlipHorizontal, Paintbrush, X } from 'lucide-react';
import type { PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { commitEdit } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { cn } from '../../ui/cn';
import { PanelSection, SmallSelect } from '../editor/panels/fields';
import { PhotoSlider } from './PhotoSlider';

export function MaskFields({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const brush = usePhoto((state) => state.brush);
  const showMask = usePhoto((state) => state.showMask);
  const saving = usePhoto((state) => state.savingMask);
  const setBrush = (patch: Partial<typeof brush>) => usePhoto.setState({ brush: { ...usePhoto.getState().brush, ...patch } });
  const mask = edit.mask;
  return (
    <PanelSection title={t.photo.sections.mask}>
      <div className="grid gap-2">
        <p className="text-xs text-soft">{t.photo.mask.hint}</p>
        <div role="group" aria-label={t.photo.mask.tool} className="grid grid-cols-2 gap-1">
          <button
            type="button"
            aria-pressed={!brush.erase}
            className={cn('panel-action', !brush.erase && 'chip-active')}
            onClick={() => setBrush({ erase: false })}
          >
            <Paintbrush size={15} aria-hidden />
            {t.photo.mask.paint}
          </button>
          <button
            type="button"
            aria-pressed={brush.erase}
            className={cn('panel-action', brush.erase && 'chip-active')}
            onClick={() => setBrush({ erase: true })}
          >
            <Eraser size={15} aria-hidden />
            {t.photo.mask.erase}
          </button>
        </div>
        <PhotoSlider
          label={t.photo.mask.size}
          value={brush.size}
          min={1}
          max={60}
          neutral={12}
          suffix="%"
          onLive={(size) => setBrush({ size })}
          onCommit={(size) => setBrush({ size })}
        />
        <PhotoSlider
          label={t.photo.mask.hardness}
          value={brush.hardness}
          min={0}
          max={100}
          neutral={60}
          suffix="%"
          onLive={(hardness) => setBrush({ hardness })}
          onCommit={(hardness) => setBrush({ hardness })}
        />
        <label className="flex items-center gap-2 text-xs text-soft">
          <input
            type="checkbox"
            className="accent-highlight"
            checked={showMask}
            onChange={(event) => usePhoto.setState({ showMask: event.target.checked })}
          />
          {t.photo.mask.show}
        </label>
        <SmallSelect
          label={t.photo.mask.mode}
          value={mask?.mode ?? 'hide'}
          disabled={disabled || !mask}
          options={[
            { value: 'hide', label: t.photo.mask.modeHide },
            { value: 'limit', label: t.photo.mask.modeLimit },
          ]}
          onChange={(mode) => mask && commitEdit({ ...edit, mask: { ...mask, mode: mode === 'limit' ? 'limit' : 'hide' } })}
        />
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            className="panel-action"
            aria-pressed={mask?.inverted ?? false}
            disabled={disabled || !mask}
            onClick={() => mask && commitEdit({ ...edit, mask: { ...mask, inverted: !mask.inverted } })}
          >
            <FlipHorizontal size={15} aria-hidden />
            {t.photo.mask.invert}
          </button>
          <button type="button" className="panel-action" disabled={disabled || !mask} onClick={() => commitEdit({ ...edit, mask: null })}>
            <X size={15} aria-hidden />
            {t.photo.mask.clear}
          </button>
        </div>
        {!mask && <p className="text-xs text-muted">{t.photo.mask.empty}</p>}
        {saving && (
          <p role="status" className="text-xs text-soft">
            {t.photo.mask.saving}
          </p>
        )}
      </div>
    </PanelSection>
  );
}
