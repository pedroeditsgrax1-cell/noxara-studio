// Campos de efectos que comparten texto y formas: degradado y sombra.
import { DEFAULT_SHADOW, defaultGradient } from '../../../core/document/defaults';
import type { GradientPaint, Shadow } from '../../../core/document/model';
import { t } from '../../../i18n/es-MX';
import { ColorField, NumberField, RangeField } from './fields';

interface GradientFieldsProps {
  value: GradientPaint | null;
  /** Color sólido actual: de él parte el degradado. */
  base: string;
  disabled: boolean;
  onChange: (gradient: GradientPaint | null) => void;
}

export function GradientFields({ value, base, disabled, onChange }: GradientFieldsProps) {
  return (
    <div className="grid gap-2">
      <label className="flex items-center gap-2 text-xs text-soft">
        <input
          type="checkbox"
          className="accent-highlight"
          checked={value !== null}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked ? defaultGradient(base.slice(0, 7)) : null)}
        />
        {t.editor.inspector.gradientFill}
      </label>
      {value && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label={t.editor.inspector.from}
              value={value.from}
              disabled={disabled}
              onChange={(from) => onChange({ ...value, from })}
            />
            <ColorField
              label={t.editor.inspector.to}
              value={value.to}
              disabled={disabled}
              onChange={(to) => onChange({ ...value, to })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-soft">
            <input
              type="checkbox"
              className="accent-highlight"
              checked={value.radial === true}
              disabled={disabled}
              onChange={(event) => onChange(event.target.checked ? { ...value, radial: true } : { angle: value.angle, from: value.from, to: value.to })}
            />
            {t.editor.inspector.radial}
          </label>
          {!value.radial && (
            <RangeField
              label={t.editor.inspector.angle}
              value={value.angle}
              min={0}
              max={360}
              suffix="°"
              disabled={disabled}
              onChange={(angle) => onChange({ ...value, angle })}
            />
          )}
        </>
      )}
    </div>
  );
}

interface ShadowFieldsProps {
  value: Shadow | null;
  disabled: boolean;
  onChange: (shadow: Shadow | null) => void;
}

export function ShadowFields({ value, disabled, onChange }: ShadowFieldsProps) {
  return (
    <div className="grid gap-2">
      <label className="flex items-center gap-2 text-xs text-soft">
        <input
          type="checkbox"
          className="accent-highlight"
          checked={value !== null}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked ? DEFAULT_SHADOW : null)}
        />
        {t.editor.inspector.shadow}
      </label>
      {value && (
        <div className="grid grid-cols-2 gap-2">
          <ColorField
            label={t.editor.inspector.shadowColor}
            value={value.color}
            disabled={disabled}
            onChange={(color) => onChange({ ...value, color })}
          />
          <NumberField
            label={t.editor.inspector.shadowBlur}
            value={value.blur}
            min={0}
            max={2000}
            disabled={disabled}
            onCommit={(blur) => onChange({ ...value, blur })}
          />
          <NumberField
            label={t.editor.inspector.shadowX}
            value={value.offsetX}
            disabled={disabled}
            onCommit={(offsetX) => onChange({ ...value, offsetX })}
          />
          <NumberField
            label={t.editor.inspector.shadowY}
            value={value.offsetY}
            disabled={disabled}
            onCommit={(offsetY) => onChange({ ...value, offsetY })}
          />
        </div>
      )}
    </div>
  );
}
