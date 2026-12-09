// Campos del inspector: compactos, sobre superficies moradas.
import { ChevronDown, Palette, Pipette } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { documentColors } from '../../../core/brand/kit';
import { t } from '../../../i18n/es-MX';
import { ensureBrandLoaded, useBrand } from '../../../state/brand';
import { useEditor } from '../../../state/editor/store';
import { eyeDropperAvailable, pickScreenColor, rememberColor, useRecentColors } from '../../../state/recent-colors';
import { cn } from '../../../ui/cn';

export function PanelSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-b border-tint-strong px-3 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="panel-heading">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Sección que se pliega (mejora, bloque 4): el encabezado es un botón con su estado. */
export function FoldSection({ title, open, onToggle, children, data }: { title: string; open: boolean; onToggle: () => void; children: ReactNode; data?: string }) {
  const id = useId();
  return (
    <section className="border-b border-tint-strong" data-seccion={data}>
      <h3>
        <button type="button" className="panel-fold" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className="panel-heading">{title}</span>
          <ChevronDown size={14} aria-hidden className={cn('panel-fold-icon', open && 'rotate-180')} />
        </button>
      </h3>
      <div id={id} hidden={!open} className="px-3 pb-3">
        {children}
      </div>
    </section>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
  disabled?: boolean;
  /** Decimales que se muestran. */
  digits?: number;
}

function display(value: number, digits: number): string {
  return String(Number(value.toFixed(digits)));
}

/** Confirma al salir del campo o con Intro. Las flechas suben y bajan; Mayús, de 10 en 10. */
export function NumberField({ label, value, onCommit, min, max, suffix, disabled, digits = 1 }: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState(display(value, digits));

  useEffect(() => setDraft(display(value, digits)), [value, digits]);

  const clamp = (next: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next));

  const commit = (text: string) => {
    const parsed = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(display(value, digits));
      return;
    }
    const next = clamp(parsed);
    setDraft(display(next, digits));
    if (next !== value) onCommit(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
    if (event.key === 'Escape') {
      setDraft(display(value, digits));
      event.currentTarget.blur();
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const step = (event.shiftKey ? 10 : 1) * (event.key === 'ArrowUp' ? 1 : -1);
      const next = clamp((Number(draft.replace(',', '.')) || 0) + step);
      setDraft(display(next, digits));
      onCommit(next);
    }
  };

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={draft}
          disabled={disabled}
          className="panel-input"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {suffix && <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-muted">{suffix}</span>}
      </div>
    </div>
  );
}

interface ColorFieldProps {
  label: string;
  value: string;
  disabled?: boolean;
  /** `live` llega mientras se arrastra en el selector: debe fundirse en un solo paso. */
  onChange: (value: string) => void;
}

/** El selector del sistema no admite transparencia: los dos dígitos de alfa se conservan. */
function splitAlpha(color: string): { rgb: string; alpha: string } {
  const hex = color.length === 4 ? `#${[...color.slice(1)].map((digit) => digit + digit).join('')}` : color;
  return { rgb: hex.slice(0, 7), alpha: hex.slice(7) };
}

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function ColorField({ label, value, disabled, onChange }: ColorFieldProps) {
  const id = useId();
  const paletteId = useId();
  const [draft, setDraft] = useState(value);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const { rgb, alpha } = splitAlpha(value);
  // Versión 1.2.2: todo color elegido queda en «Recientes».
  const choose = (color: string) => {
    onChange(color);
    rememberColor(color);
  };

  const commit = (text: string) => {
    const clean = text.trim();
    if (HEX.test(clean)) choose(clean);
    else setDraft(value);
  };

  const dropper = async () => {
    const color = await pickScreenColor();
    if (color) choose(`${color}${alpha}`);
  };

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="flex gap-1">
        <input
          type="color"
          aria-label={label}
          value={rgb.toLowerCase()}
          disabled={disabled}
          className="color-swatch"
          onChange={(event) => choose(`${event.target.value}${alpha}`)}
        />
        <input
          id={id}
          value={draft}
          spellCheck={false}
          disabled={disabled}
          className="panel-input min-w-0 uppercase"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        {/* Versión 1.2.2: cuentagotas para tomar un color de cualquier imagen en la pantalla. */}
        {eyeDropperAvailable() && (
          <button
            type="button"
            className="panel-icon flex-none border border-control"
            aria-label={t.redes.palette.eyedropper}
            title={t.redes.palette.eyedropper}
            disabled={disabled}
            data-cuentagotas=""
            onClick={() => void dropper()}
          >
            <Pipette size={14} aria-hidden />
          </button>
        )}
        {/* Mejora, bloque 5: colores del documento y del kit de marca. */}
        <button
          type="button"
          className={cn('panel-icon flex-none border border-control', paletteOpen && 'bg-accent text-on-accent')}
          aria-label={t.redes.palette.open}
          aria-expanded={paletteOpen}
          aria-controls={paletteId}
          disabled={disabled}
          data-paleta-documento=""
          onClick={() => setPaletteOpen((open) => !open)}
        >
          <Palette size={14} aria-hidden />
        </button>
      </div>
      {paletteOpen && !disabled && (
        <ColorPalette
          id={paletteId}
          // Al elegir se conserva la transparencia que tenía el color.
          onPick={(color) => choose(color.length === 9 ? color : `${color}${alpha}`)}
        />
      )}
    </div>
  );
}

function SwatchRow({ title, colors, onPick, data }: { title: string; colors: readonly string[]; onPick: (color: string) => void; data: string }) {
  return (
    <div>
      <p className="mb-1 text-[11px] text-soft">{title}</p>
      <div className="flex flex-wrap gap-1" data-muestras={data}>
        {colors.map((color) => (
          <button key={color} type="button" className="palette-swatch" style={{ background: color }} aria-label={t.redes.palette.pick(color)} title={color} onClick={() => onPick(color)} />
        ))}
      </div>
    </div>
  );
}

/** «Colores del documento» y los del kit de marca, para ponerlos con un toque. */
function ColorPalette({ id, onPick }: { id: string; onPick: (color: string) => void }) {
  const doc = useEditor((state) => state.doc);
  const brand = useBrand((state) => state.kit.colors);
  useEffect(() => ensureBrandLoaded(), []);
  const used = useMemo(() => (doc ? documentColors(doc) : []), [doc]);
  const recent = useRecentColors((state) => state.colors);
  return (
    <div id={id} className="palette-pop mt-1 grid gap-2" data-paleta="">
      {recent.length > 0 && <SwatchRow title={t.redes.palette.recent} colors={recent} onPick={onPick} data="recientes" />}
      {used.length > 0 ? <SwatchRow title={t.redes.palette.document} colors={used} onPick={onPick} data="documento" /> : <p className="text-[11px] text-muted">{t.redes.palette.none}</p>}
      {brand.length > 0 && <SwatchRow title={t.redes.palette.brand} colors={brand} onPick={onPick} data="marca" />}
    </div>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function RangeField({ label, value, min, max, step = 1, suffix = '', disabled, onChange }: RangeFieldProps) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <output htmlFor={id} className="text-xs text-soft tabular-nums">
          {Math.round(value)}
          {suffix}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="w-full accent-highlight"
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

interface SmallSelectProps {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}

export function SmallSelect({ label, value, disabled, onChange, options }: SmallSelectProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        className="panel-input"
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface PanelButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  pressed?: boolean;
  className?: string;
}

export function PanelIconButton({ label, onClick, children, disabled, pressed, className }: PanelButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      className={cn('panel-icon', className)}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
