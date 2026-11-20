// Piezas del diálogo de exportar (Etapas 8 y 10): opción de radio, grupo con leyenda, calidad,
// casilla con explicación y medidas exactas con proporción.
import { useId, type ReactNode } from 'react';
import { heightForWidth, widthForHeight } from '../../core/export/plan';
import { t } from '../../i18n/es-MX';

export function Choice({
  name,
  value,
  checked,
  onChange,
  disabled,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={disabled ? 'flex cursor-not-allowed items-start gap-2.5 py-1 text-sm' : 'flex cursor-pointer items-start gap-2.5 py-1 text-sm'}>
      <input type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={onChange} className="mt-0.5 size-4 flex-none accent-accent" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-3">
      <legend className="mb-1 pr-2 text-xs font-semibold tracking-wide text-soft uppercase">{legend}</legend>
      {children}
    </fieldset>
  );
}

/** Casilla con su explicación debajo (unida con `aria-describedby`). */
export function Check({
  label,
  hint,
  checked,
  disabled,
  onChange,
  marker,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  marker?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5 py-1">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-nota` : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 flex-none accent-accent"
        {...(marker ? { [`data-${marker}`]: '' } : {})}
      />
      <div className="min-w-0 text-sm">
        <label htmlFor={id} className={disabled ? 'text-disabled' : undefined}>
          {label}
        </label>
        {hint && (
          <p id={`${id}-nota`} className="mt-0.5 text-xs text-muted">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

/** Calidad de 10 a 100 % con su valor a la vista. */
export function QualitySlider({ value, onChange, label }: { value: number; onChange: (value: number) => void; label?: string }) {
  const id = useId();
  return (
    <div className="grid gap-1 py-1">
      <label htmlFor={id} className="text-sm">
        {label ?? t.exporting.qualityValue(value)}
      </label>
      <input
        id={id}
        type="range"
        min={10}
        max={100}
        step={1}
        value={value}
        aria-valuetext={`${value} %`}
        aria-describedby={`${id}-nota`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full max-w-80 accent-accent"
        data-calidad=""
      />
      <p id={`${id}-nota`} className="text-xs text-muted">
        {t.exporting.qualityHint}
      </p>
    </div>
  );
}

/** Ancho y alto en píxeles; con la proporción puesta, cambiar uno ajusta el otro. */
export function CustomSize({
  doc,
  width,
  height,
  keepRatio,
  onChange,
}: {
  doc: { width: number; height: number };
  width: number;
  height: number;
  keepRatio: boolean;
  onChange: (next: { width: number; height: number; keepRatio: boolean }) => void;
}) {
  const ids = useId();
  const read = (text: string) => Math.max(1, Math.min(100_000, Math.round(Number(text) || 1)));
  return (
    <div className="mt-1 grid gap-2 pl-6">
      <div className="flex flex-wrap gap-3">
        <div className="w-32">
          <label htmlFor={`${ids}-ancho`} className="mb-1 block text-xs text-muted">
            {t.exporting.width}
          </label>
          <input
            id={`${ids}-ancho`}
            type="number"
            inputMode="numeric"
            min={1}
            value={width}
            onChange={(event) => {
              const next = read(event.target.value);
              onChange({ width: next, height: keepRatio ? heightForWidth(doc, next) : height, keepRatio });
            }}
            className="min-h-10 w-full border border-control bg-field px-3 text-sm text-content"
            data-ancho=""
          />
        </div>
        <div className="w-32">
          <label htmlFor={`${ids}-alto`} className="mb-1 block text-xs text-muted">
            {t.exporting.height}
          </label>
          <input
            id={`${ids}-alto`}
            type="number"
            inputMode="numeric"
            min={1}
            value={height}
            onChange={(event) => {
              const next = read(event.target.value);
              onChange({ width: keepRatio ? widthForHeight(doc, next) : width, height: next, keepRatio });
            }}
            className="min-h-10 w-full border border-control bg-field px-3 text-sm text-content"
            data-alto=""
          />
        </div>
      </div>
      <Check
        label={t.exporting.keepRatio}
        checked={keepRatio}
        marker="proporcion"
        onChange={(checked) => onChange({ width, height: checked ? heightForWidth(doc, width) : height, keepRatio: checked })}
      />
    </div>
  );
}
