// Recorte, giro, volteo, enderezado y perspectiva en el panel.
import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCcwSquare, RotateCwSquare, X } from 'lucide-react';
import { aspectValue, cropForAspect, flipEdit, outputSize, rotateEdit, turnedSize } from '../../core/photo/geometry';
import { CROP_ASPECTS, FULL_CROP, MAX_STRAIGHTEN, isFullCrop, type CropAspect, type PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { commitEdit, photoKey, setLiveEdit, visibleEdit } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { PanelSection, SmallSelect } from '../editor/panels/fields';
import { PhotoSlider } from './PhotoSlider';

/** Proporción del espacio donde vive el recorte: la foto ya girada. */
export function cropSpaceAspect(edit: PhotoEdit, source: { width: number; height: number }): number {
  const turned = turnedSize(source, edit.quarterTurns);
  return turned.width / turned.height;
}

export function CropFields({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const source = usePhoto((state) => state.source);
  const space = source ? cropSpaceAspect(edit, source) : 1;
  const size = source ? outputSize(source, edit) : null;

  const chooseAspect = (aspect: CropAspect) => {
    const ratio = aspectValue(aspect, space);
    commitEdit({ ...edit, aspect, crop: ratio === null ? edit.crop : cropForAspect(edit.crop, ratio, space) });
  };

  return (
    <PanelSection title={t.photo.sections.crop}>
      <div className="grid gap-2">
        <p className="text-xs text-soft">{t.photo.crop.hint}</p>
        <SmallSelect
          label={t.photo.crop.aspect}
          value={edit.aspect}
          disabled={disabled}
          options={CROP_ASPECTS.map((value) => ({ value, label: t.photo.crop.aspects[value] ?? value }))}
          onChange={(value) => chooseAspect(value as CropAspect)}
        />
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="panel-action" disabled={disabled} onClick={() => commitEdit(rotateEdit(edit, -1))}>
            <RotateCcwSquare size={15} aria-hidden />
            {t.photo.crop.rotateLeft}
          </button>
          <button type="button" className="panel-action" disabled={disabled} onClick={() => commitEdit(rotateEdit(edit, 1))}>
            <RotateCwSquare size={15} aria-hidden />
            {t.photo.crop.rotateRight}
          </button>
          <button
            type="button"
            className="panel-action"
            aria-pressed={edit.flipX}
            disabled={disabled}
            onClick={() => commitEdit(flipEdit(edit, 'x'))}
          >
            <FlipHorizontal2 size={15} aria-hidden />
            {t.photo.crop.flipX}
          </button>
          <button
            type="button"
            className="panel-action"
            aria-pressed={edit.flipY}
            disabled={disabled}
            onClick={() => commitEdit(flipEdit(edit, 'y'))}
          >
            <FlipVertical2 size={15} aria-hidden />
            {t.photo.crop.flipY}
          </button>
        </div>
        <PhotoSlider
          label={t.photo.crop.straighten}
          value={edit.straighten}
          min={-MAX_STRAIGHTEN}
          max={MAX_STRAIGHTEN}
          step={0.5}
          neutral={0}
          suffix="°"
          disabled={disabled}
          onLive={(straighten) => setLiveEdit({ ...visibleEdit(), straighten })}
          onCommit={(straighten) => commitEdit({ ...visibleEdit(), straighten }, photoKey('enderezar'))}
        />
        {size && <p className="text-xs text-muted tabular-nums">{t.photo.crop.size(size.width, size.height)}</p>}
        <button
          type="button"
          className="panel-action"
          disabled={disabled || isFullCrop(edit.crop)}
          onClick={() => commitEdit({ ...edit, crop: { ...FULL_CROP }, aspect: 'free' })}
        >
          <X size={15} aria-hidden />
          {t.photo.crop.clear}
        </button>
      </div>
    </PanelSection>
  );
}

export function PerspectiveFields({ edit, disabled, invalid }: { edit: PhotoEdit; disabled: boolean; invalid: boolean }) {
  return (
    <PanelSection title={t.photo.sections.perspective}>
      <div className="grid gap-2">
        <p className="text-xs text-soft">{t.photo.perspective.hint}</p>
        {invalid && (
          <p role="status" className="text-xs text-soft">
            {t.photo.perspective.invalid}
          </p>
        )}
        <button
          type="button"
          className="panel-action"
          disabled={disabled || edit.perspective === null}
          onClick={() => commitEdit({ ...edit, perspective: null })}
        >
          <RotateCcw size={15} aria-hidden />
          {t.photo.perspective.clear}
        </button>
      </div>
    </PanelSection>
  );
}
