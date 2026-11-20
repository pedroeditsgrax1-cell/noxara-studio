// Panel de «Expandir imagen»: cuánto lienzo añadir (proporciones rápidas, porcentaje o píxeles
// por lado), cómo reconstruirlo (IA o clásico), estimación, avance con cancelación y resultado.
// Lo usan el modo foto y la herramienta propia.
import { Download, Sparkles, Wand2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LAMA_MODEL } from '../../ai/models';
import { hasWebGpuSync } from '../../ai/webgpu';
import { EXPAND_LIMITS, expandIssues, expandedSize, expandWork, marginsForAspect, marginsForPercent, NO_MARGINS, SECONDS_PER_TILE, tileCount, type ExpandMargins, type ExpandMethod } from '../../core/expand/plan';
import { t } from '../../i18n/es-MX';
import { useExpand } from '../../state/expand/store';
import { cn } from '../../ui/cn';
import { formatBytes, formatDecimal, formatSize } from '../../ui/format';
import { NumberField, PanelSection } from '../editor/panels/fields';
import { ModelDialog, ModelStatus } from '../retouch/ModelDialog';
import { useElapsed, useStoredModel } from '../ai/useStoredModel';
import { cancelExpand, downloadExpanded, expandKey, runExpand, setMargins, setMethod } from './actions';

const ASPECTS: readonly [string, number][] = [
  ['1:1', 1],
  ['4:5', 4 / 5],
  ['3:4', 3 / 4],
  ['16:9', 16 / 9],
  ['9:16', 9 / 16],
  ['3:2', 3 / 2],
];
const PERCENTS = [25, 50, 100] as const;
const SIDES: readonly (keyof ExpandMargins)[] = ['left', 'top', 'right', 'bottom'];

function ExpandProgress() {
  const progress = useExpand((state) => state.progress);
  const stage = useExpand((state) => state.stage);
  const backend = useExpand((state) => state.backend);
  const tiles = useExpand((state) => state.tiles);
  const startedAt = useExpand((state) => state.startedAt);
  const method = useExpand((state) => state.method);
  const seconds = useElapsed(startedAt);
  const percent = Math.floor(progress * 100);
  // Lo que falta sale del ritmo real de las zonas hechas.
  const remaining = tiles && tiles.done >= 2 ? ((tiles.fillMs / tiles.done) * (tiles.total - tiles.done)) / 1000 : null;
  return (
    <div className="grid gap-2" role="status" data-expand="avance">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.expand.title} className="h-1.5 w-full bg-line">
        <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 1)}%` }} />
      </div>
      <p className="tabular-nums">{stage && stage !== 'fill' ? t.expand.stages[stage] : t.expand.progress(percent)}</p>
      {tiles && tiles.total > 0 && <p className="text-muted tabular-nums">{t.expand.tiles(tiles.done, tiles.total)}</p>}
      {remaining !== null && <p className="text-muted tabular-nums">{t.expand.remaining(t.upscale.estimate.duration(remaining))}</p>}
      <p className="text-muted tabular-nums">{t.expand.elapsed(seconds)}</p>
      {method === 'ai' && backend && <p className={backend === 'wasm' ? 'text-soft' : 'text-muted'}>{t.expand.backend[backend]}</p>}
      <button type="button" className="panel-action" data-expand="cancelar" onClick={cancelExpand}>
        <X size={15} aria-hidden />
        {t.expand.cancel}
      </button>
    </div>
  );
}

function MethodOption({ method, checked, disabled }: { method: ExpandMethod; checked: boolean; disabled: boolean }) {
  return (
    <label className={cn('flex items-start gap-2 border border-control p-2 text-xs', checked && 'border-highlight')}>
      <input type="radio" name="metodo-expandir" className="mt-0.5 accent-highlight" checked={checked} disabled={disabled} data-expand-method={method} onChange={() => setMethod(method)} />
      <span>
        <span className="flex items-center gap-1 font-medium">
          {method === 'ai' ? <Sparkles size={13} aria-hidden /> : <Wand2 size={13} aria-hidden />}
          {method === 'ai' ? t.expand.method.ai : t.expand.method.classic}
        </span>
        <span className="block text-muted">{method === 'ai' ? t.expand.method.aiHint : t.expand.method.classicHint}</span>
      </span>
    </label>
  );
}

interface ExpandFieldsProps {
  disabled?: boolean;
  /** Qué hace el botón principal del resultado aquí (aplicar en el diseño o guardar en la biblioteca). */
  primary: { label: string; hint: string; note?: string; run: () => Promise<void> };
}

export function ExpandFields({ disabled = false, primary }: ExpandFieldsProps) {
  const status = useExpand((state) => state.status);
  const error = useExpand((state) => state.error);
  const source = useExpand((state) => state.source);
  const margins = useExpand((state) => state.margins);
  const method = useExpand((state) => state.method);
  const preset = useExpand((state) => state.preset);
  const phase = useExpand((state) => state.phase);
  const result = useExpand((state) => state.result);
  const notice = useExpand((state) => state.notice);
  const [model, refresh, setModel] = useStoredModel(LAMA_MODEL);
  const [dialog, setDialog] = useState(false);
  const [applying, setApplying] = useState(false);

  const issues = useMemo(() => (source ? expandIssues(source, margins) : []), [source, margins]);
  const tiles = useMemo(() => (source && issues.length === 0 ? tileCount(source, margins) : 0), [source, margins, issues]);
  const work = useMemo(() => (source ? expandWork(source, margins) : null), [source, margins]);

  if (status === 'loading') return <p role="status" className="px-3 py-3 text-xs text-soft">{t.upscale.source.loading}</p>;
  if (status === 'error')
    return (
      <p role="alert" className="px-3 py-3 text-xs text-soft" data-expand="error">
        {error}
      </p>
    );
  if (!source) return null;

  const busy = phase === 'processing';
  const locked = disabled || busy;
  const final = expandedSize(source, margins);
  const needsModel = method === 'ai' && model === null;
  const stale = result !== null && expandKey(result.margins, result.method) !== expandKey(margins, method);
  const gpu = hasWebGpuSync();
  const perTile = SECONDS_PER_TILE[method][gpu ? 'webgpu' : 'wasm'];
  const apply = async () => {
    setApplying(true);
    try {
      await primary.run();
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <PanelSection title={t.expand.title}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs" data-expand="medidas">
          <dt className="text-soft">{t.expand.size.source}</dt>
          <dd className="tabular-nums">{formatSize(source.width, source.height)}</dd>
          <dt className="text-soft">{t.expand.size.result}</dt>
          <dd className="font-semibold tabular-nums" data-expand="final">
            {formatSize(final.width, final.height)}
          </dd>
        </dl>
      </PanelSection>

      <PanelSection title={t.expand.size.title}>
        <div className="grid gap-2">
          <p className="text-xs text-soft">{t.expand.size.presets}</p>
          <div role="group" aria-label={t.expand.size.presets} className="grid grid-cols-3 gap-1">
            {ASPECTS.map(([label, aspect]) => (
              <button
                key={label}
                type="button"
                aria-pressed={preset === label}
                disabled={locked}
                className={cn('panel-action', preset === label && 'chip-active')}
                data-expand-aspect={label}
                onClick={() => setMargins(marginsForAspect(source, aspect), label)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-soft">{t.expand.size.percent}</p>
          <div role="group" aria-label={t.expand.size.percent} className="grid grid-cols-4 gap-1">
            {PERCENTS.map((percent) => {
              const id = `+${percent}`;
              return (
                <button key={id} type="button" aria-pressed={preset === id} disabled={locked} className={cn('panel-action', preset === id && 'chip-active')} data-expand-percent={percent} onClick={() => setMargins(marginsForPercent(source, percent), id)}>
                  {`+${percent} %`}
                </button>
              );
            })}
            <button type="button" disabled={locked} className="panel-action" data-expand="sin-expandir" onClick={() => setMargins({ ...NO_MARGINS })} title={t.expand.size.reset} aria-label={t.expand.size.reset}>
              0 %
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SIDES.map((side) => (
              <NumberField key={side} label={t.expand.size[side]} value={margins[side]} min={0} max={EXPAND_LIMITS.maxSide} digits={0} disabled={locked} onCommit={(value) => setMargins({ ...margins, [side]: Math.round(value) })} />
            ))}
          </div>
        </div>
      </PanelSection>

      <PanelSection title={t.expand.method.title}>
        <div role="radiogroup" aria-label={t.expand.method.title} className="grid gap-1">
          <MethodOption method="ai" checked={method === 'ai'} disabled={locked} />
          <MethodOption method="classic" checked={method === 'classic'} disabled={locked} />
        </div>
        {method === 'ai' && model !== undefined && (
          <div className="mt-2 grid gap-1 text-xs">
            <ModelStatus model={model} />
            {model && (
              <button type="button" className="panel-link justify-self-start" onClick={() => setDialog(true)}>
                {t.retouch.model.manage}
              </button>
            )}
          </div>
        )}
      </PanelSection>

      <PanelSection title={t.expand.estimate.title}>
        <div className="grid gap-2 text-xs">
          {issues.length === 0 && (
            <div className="grid gap-0.5" data-expand="estimacion">
              <p>{t.expand.estimate.tiles(tiles)}</p>
              <p className="text-muted">{t.expand.estimate.time(t.upscale.estimate.duration(tiles * perTile))}</p>
              {work && work.scale < 1 && <p className="text-muted">{t.expand.estimate.scaled(EXPAND_LIMITS.workSide)}</p>}
            </div>
          )}
          {issues.length > 0 && (
            <ul className="grid gap-1 border-l-2 border-highlight pl-2 text-soft" data-expand="problemas">
              {issues.map((issue) => (
                <li key={issue}>{t.expand.issues[issue]}</li>
              ))}
            </ul>
          )}
          <p className="text-muted">{t.expand.estimate.limits}</p>
          {busy ? (
            <ExpandProgress />
          ) : (
            <button
              type="button"
              className="panel-action chip-active min-h-10!"
              data-expand="expandir"
              disabled={disabled || (issues.length > 0 && !needsModel) || (method === 'ai' && model === undefined)}
              onClick={() => (needsModel ? setDialog(true) : void runExpand())}
            >
              {method === 'ai' ? <Sparkles size={15} aria-hidden /> : <Wand2 size={15} aria-hidden />}
              {needsModel ? t.expand.needModel : method === 'ai' ? t.expand.runAi : t.expand.run}
            </button>
          )}
          {needsModel && <p className="text-muted">{t.expand.noModelHint}</p>}
          {notice && !busy && (
            <p role="status" className="text-soft" data-expand="aviso">
              {notice}
            </p>
          )}
        </div>
      </PanelSection>

      {result && (
        <PanelSection title={t.expand.result.title}>
          <div className="grid gap-2 text-xs" data-expand="resultado">
            <p className="tabular-nums" data-expand="resumen">
              {t.expand.result.summary(t.expand.result.methods[result.method] ?? '', formatSize(result.width, result.height), formatDecimal(Math.round(result.seconds * 10) / 10))}
            </p>
            <p className="text-muted tabular-nums">
              {t.upscale.result.size(formatBytes(result.blob.size))}
              {result.backend ? ` · ${t.expand.backend[result.backend]}` : ''}
            </p>
            {stale && <p className="border-l-2 border-highlight pl-2 text-soft" data-expand="desactualizado">{t.expand.result.stale}</p>}
            <p className="text-muted">{primary.hint}</p>
            {primary.note && <p className="text-muted">{primary.note}</p>}
            <div className="grid grid-cols-2 gap-1">
              <button type="button" className="panel-action" data-expand="descargar" onClick={downloadExpanded}>
                <Download size={15} aria-hidden />
                {t.expand.result.download}
              </button>
              <button type="button" className="panel-action chip-active" data-expand="aplicar" disabled={disabled || applying || busy || Boolean(result.savedId)} onClick={() => void apply()}>
                {primary.label}
              </button>
            </div>
            <button type="button" className="panel-link justify-self-start" disabled={busy} onClick={() => useExpand.setState({ result: null })}>
              <X size={13} aria-hidden />
              {t.expand.result.discard}
            </button>
          </div>
        </PanelSection>
      )}

      {dialog && (
        <ModelDialog
          info={LAMA_MODEL}
          scope="expand"
          onClose={() => {
            setDialog(false);
            refresh();
          }}
          onReady={(ready) => setModel(ready)}
        />
      )}
    </>
  );
}
