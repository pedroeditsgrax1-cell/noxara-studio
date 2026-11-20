import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createDocument } from '../../core/document/create';
import { convertValue, DPI_PRINT, DPI_SCREEN, parseDimension, type Unit } from '../../core/document/units';
import { t } from '../../i18n/es-MX';
import { useSettings } from '../../state/settings';
import { Button } from '../../ui/Button';
import { SelectField, TextField } from '../../ui/Field';
import { formatInt } from '../../ui/format';
import { useBusy } from '../../ui/hooks';
import { createAndOpen } from './actions';
import { resolveCustomSize } from './customSize';
import { UNIT_OPTIONS } from './presets';
import { Sheet } from './SheetButton';

export function CustomSizeForm() {
  const navigate = useNavigate();
  const defaultUnit = useSettings((state) => state.defaultUnit);
  const initialDpi = defaultUnit === 'px' ? DPI_SCREEN : DPI_PRINT;
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Unit>(defaultUnit);
  const [dpi, setDpi] = useState(initialDpi);
  const [width, setWidth] = useState(() => String(convertValue(1200, 'px', defaultUnit, initialDpi)));
  const [height, setHeight] = useState(() => String(convertValue(800, 'px', defaultUnit, initialDpi)));
  const [touched, setTouched] = useState(false);
  const [busy, run] = useBusy();

  const size = resolveCustomSize(width, height, unit, dpi);
  const showError = touched && size.error !== null;

  // Cambiar de unidad conserva la medida física.
  const changeUnit = (next: Unit) => {
    const convert = (text: string) => {
      const value = parseDimension(text);
      return value === null ? text : String(convertValue(value, unit, next, dpi));
    };
    setWidth(convert(width));
    setHeight(convert(height));
    setUnit(next);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (size.error || size.width === null || size.height === null) return;
    const doc = createDocument(
      {
        name: name.trim() === '' ? t.projects.untitled : name.trim().slice(0, 120),
        kind: 'custom',
        width: size.width,
        height: size.height,
        unit,
        dpi,
      },
      t.projects.firstPage,
    );
    void run(() => createAndOpen(doc, navigate, t.create.created));
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-8 md:grid-cols-[minmax(0,1fr)_200px]">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label={t.create.name}
          placeholder={t.create.namePlaceholder}
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label={t.create.width}
          inputMode="decimal"
          value={width}
          aria-invalid={showError ? true : undefined}
          onChange={(event) => {
            setWidth(event.target.value);
            setTouched(true);
          }}
        />
        <TextField
          label={t.create.height}
          inputMode="decimal"
          value={height}
          aria-invalid={showError ? true : undefined}
          onChange={(event) => {
            setHeight(event.target.value);
            setTouched(true);
          }}
        />
        <SelectField label={t.create.unit} value={unit} onChange={(event) => changeUnit(event.target.value as Unit)}>
          {UNIT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t.create.density}
          value={dpi}
          onChange={(event) => setDpi(Number(event.target.value))}
        >
          <option value={DPI_SCREEN}>{t.create.densityScreen}</option>
          <option value={DPI_PRINT}>{t.create.densityPrint}</option>
        </SelectField>
      </div>

      <div className="flex flex-col items-start gap-3">
        <div className="flex h-[108px] items-end">
          {size.width !== null && size.height !== null && <Sheet width={size.width} height={size.height} />}
        </div>
        <div aria-live="polite">
          <p className="text-xs text-muted">{t.create.result}</p>
          <p className="font-display text-lg font-semibold">
            {size.width !== null && size.height !== null
              ? t.create.resultValue(formatInt(size.width), formatInt(size.height))
              : '—'}
          </p>
          {showError && (
            <p role="alert" className="mt-1 text-xs text-soft">
              {size.error}
            </p>
          )}
        </div>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? t.create.creating : t.create.submit}
        </Button>
      </div>
    </form>
  );
}
