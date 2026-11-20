// Panel del Borrador (mejora, bloque 1): tres modos, pincel, tolerancia y «Restaurar todo».
import { Eraser, Paintbrush, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { setErase, useErase, type AutoKind, type EraseMode } from '../../state/erase/store';
import { cn } from '../../ui/cn';
import { PanelSection } from '../editor/panels/fields';
import { closeMatte } from '../matte/actions';
import { MatteControls } from '../matte/MatteControls';
import { PhotoSlider } from '../photo/PhotoSlider';
import { eraseBackground, erasedAmount, restoreAllErased } from './actions';

const MODES: readonly EraseMode[] = ['manual', 'auto', 'smart'];

function Choice<T extends string>({ label, value, options, onChange, disabled, name, columns = options.length }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; disabled?: boolean; name: string; columns?: number }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={disabled}
          data-erase-choice={`${name}:${option.value}`}
          className={cn('panel-action min-w-0 justify-center px-1! text-center', value === option.value && 'chip-active')}
          onClick={() => onChange(option.value)}
        >
          <span className="truncate">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

function BrushControls({ disabled, hardness = true }: { disabled: boolean; hardness?: boolean }) {
  const restore = useErase((state) => state.restore);
  const size = useErase((state) => state.size);
  const hard = useErase((state) => state.hardness);
  const pressure = useErase((state) => state.pressure);
  return (
    <>
      <div role="group" aria-label={t.erase.action} className="grid grid-cols-2 gap-1">
        <button type="button" aria-pressed={!restore} data-erase="borrar" className={cn('panel-action', !restore && 'chip-active')} onClick={() => setErase({ restore: false })}>
          <Eraser size={15} aria-hidden />
          {t.erase.erase}
        </button>
        <button type="button" aria-pressed={restore} data-erase="recuperar" className={cn('panel-action', restore && 'chip-active')} onClick={() => setErase({ restore: true })}>
          <Paintbrush size={15} aria-hidden />
          {t.erase.restore}
        </button>
      </div>
      <PhotoSlider label={t.erase.size} value={size} min={1} max={60} neutral={8} suffix="%" disabled={disabled} onLive={(value) => setErase({ size: value })} onCommit={(value) => setErase({ size: value })} />
      {hardness && (
        <PhotoSlider label={t.erase.hardness} value={hard} min={0} max={100} neutral={70} suffix="%" disabled={disabled} onLive={(value) => setErase({ hardness: value })} onCommit={(value) => setErase({ hardness: value })} />
      )}
      <label className="flex items-center gap-2 text-xs text-soft">
        <input type="checkbox" className="accent-highlight" checked={pressure} onChange={(event) => setErase({ pressure: event.target.checked })} />
        {t.erase.pressure}
      </label>
    </>
  );
}

function ToleranceControl({ disabled }: { disabled: boolean }) {
  const tolerance = useErase((state) => state.tolerance);
  return (
    <>
      <PhotoSlider label={t.erase.tolerance} value={tolerance} min={0} max={100} neutral={18} disabled={disabled} onLive={(value) => setErase({ tolerance: value })} onCommit={(value) => setErase({ tolerance: value })} />
      <p className="text-xs text-muted">{t.erase.toleranceHint}</p>
    </>
  );
}

export function EraseFields({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const mode = useErase((state) => state.mode);
  const autoKind = useErase((state) => state.autoKind);
  const contiguous = useErase((state) => state.contiguous);
  const busy = useErase((state) => state.busy);
  const notice = useErase((state) => state.notice);
  const erased = edit.erase ?? null;
  const [share, setShare] = useState<number | null>(null);
  // Al salir del Borrador se suelta el modelo de quitar fondos si se usó.
  useEffect(() => () => closeMatte(), []);
  useEffect(() => {
    let current = true;
    void erasedAmount().then((value) => current && setShare(value));
    return () => {
      current = false;
    };
  }, [erased?.src]);
  return (
    <PanelSection title={t.erase.title}>
      <div className="grid gap-2 text-xs" data-erase="panel">
        <p className="text-soft">{t.erase.hint}</p>
        <Choice
          name="modo"
          columns={1}
          label={t.erase.modes.label}
          value={mode}
          disabled={disabled}
          options={MODES.map((value) => ({ value, label: t.erase.modes[value] }))}
          onChange={(value) => setErase({ mode: value, notice: null })}
        />
        <p className="text-muted">{t.erase.modeHints[mode]}</p>
        {mode === 'manual' && <BrushControls disabled={disabled} />}
        {mode === 'smart' && (
          <>
            <ol className="grid gap-0.5 border-l-2 border-highlight pl-2 text-soft" data-erase="pasos-semiautomatico">
              {t.erase.smartSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <BrushControls disabled={disabled} hardness={true} />
            <ToleranceControl disabled={disabled} />
          </>
        )}
        {mode === 'auto' && (
          <>
            <Choice<AutoKind>
              name="auto"
              label={t.erase.autoKind}
              value={autoKind}
              disabled={disabled}
              options={[
                { value: 'color', label: t.erase.autoColor },
                { value: 'background', label: t.erase.autoBackground },
              ]}
              onChange={(value) => setErase({ autoKind: value, notice: null })}
            />
            {autoKind === 'color' ? (
              <>
                <ToleranceControl disabled={disabled} />
                <label className="flex items-center gap-2 text-soft">
                  <input type="checkbox" className="accent-highlight" checked={contiguous} onChange={(event) => setErase({ contiguous: event.target.checked })} />
                  {t.erase.contiguous}
                </label>
                <p className="border-l-2 border-highlight pl-2 text-soft">{t.erase.clickHint}</p>
              </>
            ) : (
              <>
                <p className="text-soft">{t.erase.backgroundHint}</p>
                <MatteControls disabled={disabled || busy !== null} onRun={() => void eraseBackground()} />
              </>
            )}
          </>
        )}
        <button type="button" className="panel-action" data-erase="restaurar" title={t.erase.restoreAllHint} disabled={disabled || erased === null || busy !== null} onClick={restoreAllErased}>
          <RotateCcw size={15} aria-hidden />
          {t.erase.restoreAll}
        </button>
        <p className="text-muted" data-erase="estado">
          {erased === null ? t.erase.nothing : share !== null ? t.erase.some((share * 100).toFixed(1)) : null}
        </p>
        {busy && (
          <p role="status" className="text-soft">
            {busy === 'saving' ? t.erase.saving : t.erase.working}
          </p>
        )}
        {notice && !busy && (
          <p role="status" className="text-soft" data-erase="aviso">
            {notice}
          </p>
        )}
      </div>
    </PanelSection>
  );
}
