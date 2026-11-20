// Control de un ajuste: deslizador, valor editable y botón para restablecerlo.
// Mientras se arrastra solo cambia la vista previa; al soltar se guarda un paso de historial.
import { RotateCcw } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../../i18n/es-MX';
import { PanelIconButton } from '../editor/panels/fields';

interface PhotoSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  neutral: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  /** Mientras se arrastra: solo vista previa. */
  onLive: (value: number) => void;
  /** Al soltar, al escribir un número o con cada pulsación de tecla. */
  onCommit: (value: number) => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function PhotoSlider({ label, value, min, max, neutral, step = 1, suffix = '', disabled, onLive, onCommit }: PhotoSliderProps) {
  const id = useId();
  const rangeRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(String(Math.round(value)));
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  useEffect(() => setDraft(String(Math.round(value))), [value]);

  // React llama onChange en cada movimiento; el evento nativo «change» llega al soltar.
  useEffect(() => {
    const range = rangeRef.current;
    if (!range) return;
    const onChange = () => commitRef.current(Number(range.value));
    range.addEventListener('change', onChange);
    return () => range.removeEventListener('change', onChange);
  }, []);

  const commitText = (text: string) => {
    const parsed = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(Math.round(value)));
      return;
    }
    const next = clamp(Math.round(parsed / step) * step, min, max);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
    if (event.key === 'Escape') {
      setDraft(String(Math.round(value)));
      event.currentTarget.blur();
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const delta = (event.shiftKey ? 10 : 1) * step * (event.key === 'ArrowUp' ? 1 : -1);
      const next = clamp(value + delta, min, max);
      setDraft(String(next));
      onCommit(next);
    }
  };

  return (
    <div className="photo-slider">
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="field-label mb-0! min-w-0 flex-1 truncate">
          {label}
        </label>
        <div className="relative flex-none">
          <input
            aria-label={t.photo.valueOf(label)}
            inputMode="decimal"
            value={draft}
            disabled={disabled}
            className="panel-input photo-number"
            onChange={(event) => setDraft(event.target.value)}
            onBlur={(event) => commitText(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        {suffix && <span className="w-3 text-xs text-muted">{suffix}</span>}
        <PanelIconButton
          label={t.photo.reset(label)}
          className="layer-icon"
          disabled={disabled || value === neutral}
          onClick={() => onCommit(neutral)}
        >
          <RotateCcw size={13} aria-hidden />
        </PanelIconButton>
      </div>
      <input
        ref={rangeRef}
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="w-full accent-highlight"
        onChange={(event) => onLive(Number(event.target.value))}
      />
    </div>
  );
}
