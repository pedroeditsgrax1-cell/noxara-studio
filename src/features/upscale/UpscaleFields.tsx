// Panel de «Mejorar y ampliar»: tamaño (multiplicador o medidas propias), qué hacer si la
// proporción cambia, método, calidad, memoria y tiempo estimados, avance con cancelación y el
// resultado con «Aplicar» y «Descargar». Lo usan el modo foto y la herramienta propia.
import { Download, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { storedModel, type StoredModel } from '../../ai/model-store';
import { SWIN2SR_MODEL } from '../../ai/models';
import { estimateMemory, estimateSeconds, memoryRisk, upscaleIssues } from '../../core/upscale/limits';
import { RESAMPLE_METHODS } from '../../core/upscale/kernels';
import { baseSize, heightForWidth, MULTIPLIERS, needsFit, planFor, settingsKey, targetSize, widthForHeight, type FillKind, type FitMode, type UpscaleMethod } from '../../core/upscale/plan';
import { t } from '../../i18n/es-MX';
import { patchSettings, useUpscale } from '../../state/upscale/store';
import { cn } from '../../ui/cn';
import { formatBytes, formatDecimal, formatSize } from '../../ui/format';
import { ColorField, NumberField, PanelSection } from '../editor/panels/fields';
import { ModelDialog, ModelStatus } from '../retouch/ModelDialog';
import { cancelUpscale, downloadResult, runUpscale } from './actions';
import { UpscaleCropFields } from './UpscaleCrop';
import { UpscaleProgress } from './UpscaleProgress';

// Una zona recortada pequeña no llega a 0.1 MP: «0 MP» confundiría.
const megapixels = (width: number, height: number) => (width * height < 50_000 ? '< 0.1' : formatDecimal(Math.round((width * height) / 100_000) / 10));
const FITS: readonly FitMode[] = ['crop', 'fit', 'stretch'];
const FIT_HINTS: Record<FitMode, string> = { crop: t.upscale.fit.cropHint, fit: t.upscale.fit.fitHint, stretch: t.upscale.fit.stretchHint };
const FILLS: readonly FillKind[] = ['transparent', 'color', 'edge'];

function MethodOption({ method, checked, disabled }: { method: UpscaleMethod; checked: boolean; disabled: boolean }) {
  return (
    <label className={cn('flex items-start gap-2 border border-control p-2 text-xs', checked && 'border-highlight')}>
      <input type="radio" name="metodo-ampliar" className="mt-0.5 accent-highlight" checked={checked} disabled={disabled} data-upscale-method={method} onChange={() => patchSettings({ method })} />
      <span>
        <span className="flex items-center gap-1 font-medium">
          {method === 'ai' ? <Sparkles size={13} aria-hidden /> : <Wand2 size={13} aria-hidden />}
          {t.upscale.method.names[method]}
        </span>
        <span className="block text-muted">{t.upscale.method.hints[method]}</span>
      </span>
    </label>
  );
}

/** El selector del sistema da `#rrggbb`; un texto escrito puede traer 3 u 8 dígitos. */
function sixDigits(color: string): string {
  const clean = color.trim();
  if (/^#[0-9a-f]{3}$/i.test(clean)) return `#${[...clean.slice(1)].map((digit) => digit + digit).join('')}`.toUpperCase();
  return clean.slice(0, 7).toUpperCase();
}

function hasGpu(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

interface UpscaleFieldsProps {
  disabled?: boolean;
  /** Qué hace «Aplicar» aquí y cómo se explica. */
  onApply: () => Promise<void>;
  applyHint: string;
  /** Qué se conserva al aplicar (solo en el modo foto). */
  applyNote?: (moved: boolean, cropped: boolean) => string;
}

export function UpscaleFields({ disabled = false, onApply, applyHint, applyNote }: UpscaleFieldsProps) {
  const source = useUpscale((state) => state.source);
  const settings = useUpscale((state) => state.settings);
  const phase = useUpscale((state) => state.phase);
  const result = useUpscale((state) => state.result);
  const notice = useUpscale((state) => state.notice);
  const status = useUpscale((state) => state.status);
  const error = useUpscale((state) => state.error);
  const [model, setModel] = useState<StoredModel | null | undefined>(undefined);
  const [dialog, setDialog] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    let current = true;
    void storedModel(SWIN2SR_MODEL)
      .then((found) => current && setModel(found))
      .catch(() => current && setModel(null));
    return () => {
      current = false;
    };
  }, []);

  // Todo se calcula sobre la zona recortada (la imagen entera si no hay recorte).
  const base = source ? baseSize(source, settings) : null;
  const target = base ? targetSize(base, settings.size) : null;
  const plan = useMemo(() => (source ? planFor(source, settings) : null), [source, settings]);
  const issues = useMemo(() => (source ? upscaleIssues(source, settings) : []), [source, settings]);
  const mismatch = source ? needsFit(source, settings) : false;
  const busy = phase === 'processing';
  const locked = disabled || busy || !source;
  const stale = result !== null && source !== null && result.key !== settingsKey(source, settings);

  if (status === 'loading') return <p role="status" className="px-3 py-3 text-xs text-soft">{t.upscale.source.loading}</p>;
  if (status === 'error') return <p role="alert" className="px-3 py-3 text-xs text-soft" data-upscale="error">{error}</p>;
  if (!source || !target || !base) return null;

  const setFactor = (factor: (typeof MULTIPLIERS)[number]) => patchSettings({ size: { kind: 'multiplier', factor } });
  const setCustom = () => patchSettings({ size: { kind: 'custom', width: target.width, height: target.height, keepRatio: true } });
  const custom = settings.size.kind === 'custom' ? settings.size : null;
  const setWidth = (width: number) => custom && patchSettings({ size: { ...custom, width, height: custom.keepRatio ? heightForWidth(base, width) : custom.height } });
  const setHeight = (height: number) => custom && patchSettings({ size: { ...custom, height, width: custom.keepRatio ? widthForHeight(base, height) : custom.width } });
  const setKeep = (keepRatio: boolean) => custom && patchSettings({ size: { ...custom, keepRatio, height: keepRatio ? heightForWidth(base, custom.width) : custom.height } });
  const onlyCrop = settings.size.kind === 'multiplier' && settings.size.factor === 1;

  const memory = plan ? estimateMemory(source, plan, settings) : 0;
  const risky = memoryRisk(memory, (navigator as Navigator & { deviceMemory?: number }).deviceMemory);
  const aiNeedsModel = settings.method === 'ai' && model === null;

  const run = () => {
    if (aiNeedsModel) setDialog(true);
    else void runUpscale();
  };
  const apply = async () => {
    setApplying(true);
    try {
      await onApply();
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <PanelSection title={t.upscale.title}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs" data-upscale="origen">
          <dt className="text-soft">{t.upscale.source.label}</dt>
          <dd className="tabular-nums">{t.upscale.source.size(formatSize(source.width, source.height), megapixels(source.width, source.height))}</dd>
          {settings.crop && (
            <>
              <dt className="text-soft">{t.upscale.source.cropped}</dt>
              <dd className="tabular-nums" data-upscale="base">
                {t.upscale.source.size(formatSize(base.width, base.height), megapixels(base.width, base.height))}
              </dd>
            </>
          )}
          <dt className="text-soft">{t.upscale.size.result}</dt>
          <dd className="font-semibold tabular-nums" data-upscale="final">
            {t.upscale.size.resultValue(formatSize(target.width, target.height), megapixels(target.width, target.height))}
          </dd>
        </dl>
        {source.origin.kind === 'photo' && source.origin.patch && <p className="mt-2 text-xs text-muted">{t.upscale.source.withPatch}</p>}
      </PanelSection>

      <UpscaleCropFields locked={locked} />

      <PanelSection title={t.upscale.size.title}>
        <div className="grid gap-2">
          <div role="group" aria-label={t.upscale.size.multiplier} className="grid grid-cols-3 gap-1">
            {MULTIPLIERS.map((factor) => {
              const active = settings.size.kind === 'multiplier' && settings.size.factor === factor;
              return (
                <button key={factor} type="button" aria-pressed={active} disabled={locked} className={cn('panel-action', active && 'chip-active')} data-upscale-factor={factor} onClick={() => setFactor(factor)}>
                  {t.upscale.size.factor(formatDecimal(factor))}
                </button>
              );
            })}
            <button type="button" aria-pressed={custom !== null} disabled={locked} className={cn('panel-action', custom && 'chip-active')} data-upscale-factor="custom" onClick={setCustom} title={t.upscale.size.custom}>
              {t.upscale.size.customShort}
            </button>
          </div>
          {custom && (
            <div className="grid gap-2" data-upscale="medidas">
              <div className="grid grid-cols-2 gap-2">
                <NumberField label={t.upscale.size.width} value={custom.width} min={1} max={99_999} digits={0} disabled={locked} onCommit={(value) => setWidth(Math.round(value))} />
                <NumberField label={t.upscale.size.height} value={custom.height} min={1} max={99_999} digits={0} disabled={locked} onCommit={(value) => setHeight(Math.round(value))} />
              </div>
              <label className="flex items-center gap-2 text-xs text-soft">
                <input type="checkbox" className="accent-highlight" checked={custom.keepRatio} disabled={locked} data-upscale="proporcion" onChange={(event) => setKeep(event.target.checked)} />
                {t.upscale.size.keepRatio}
              </label>
            </div>
          )}
        </div>
      </PanelSection>

      {mismatch && (
        <PanelSection title={t.upscale.fit.title}>
          <div className="grid gap-2" data-upscale="modo">
            <p className="text-xs text-soft">{t.upscale.fit.hint}</p>
            <div role="radiogroup" aria-label={t.upscale.fit.title} className="grid gap-1">
              {FITS.map((fit) => (
                <label key={fit} className={cn('flex items-start gap-2 border border-control p-2 text-xs', settings.fit === fit && 'border-highlight')}>
                  <input type="radio" name="modo-proporcion" className="mt-0.5 accent-highlight" checked={settings.fit === fit} disabled={locked} data-upscale-fit={fit} onChange={() => patchSettings({ fit })} />
                  <span>
                    <span className="block font-medium">{t.upscale.fit[fit]}</span>
                    <span className="block text-muted">{FIT_HINTS[fit]}</span>
                  </span>
                </label>
              ))}
            </div>
            {settings.fit === 'fit' && (
              <div className="grid gap-2">
                <div role="group" aria-label={t.upscale.fit.fill} className="grid grid-cols-3 gap-1">
                  {FILLS.map((fill) => (
                    <button key={fill} type="button" aria-pressed={settings.fill === fill} disabled={locked} className={cn('panel-action', settings.fill === fill && 'chip-active')} data-upscale-fill={fill} onClick={() => patchSettings({ fill })}>
                      {t.upscale.fit.fills[fill]}
                    </button>
                  ))}
                </div>
                {settings.fill === 'color' && <ColorField label={t.upscale.fit.color} value={settings.fillColor} disabled={locked} onChange={(value) => patchSettings({ fillColor: sixDigits(value) })} />}
              </div>
            )}
          </div>
        </PanelSection>
      )}

      <PanelSection title={t.upscale.method.title}>
        <div role="radiogroup" aria-label={t.upscale.method.title} className="grid gap-1">
          <p className="text-xs text-soft">{t.upscale.method.traditional}</p>
          {RESAMPLE_METHODS.map((method) => (
            <MethodOption key={method} method={method} checked={settings.method === method} disabled={locked} />
          ))}
          <p className="mt-1 text-xs text-soft">{t.upscale.method.withAi}</p>
          <MethodOption method="ai" checked={settings.method === 'ai'} disabled={locked} />
        </div>
        {settings.method === 'ai' && model !== undefined && (
          <div className="mt-2 grid gap-1">
            <ModelStatus model={model} />
            {model && (
              <button type="button" className="panel-link justify-self-start" onClick={() => setDialog(true)}>
                {t.retouch.model.manage}
              </button>
            )}
          </div>
        )}
      </PanelSection>

      <PanelSection title={t.upscale.quality.title}>
        {settings.method === 'ai' ? (
          <div className="grid gap-2">
            <div role="radiogroup" aria-label={t.upscale.quality.tiles} className="grid gap-1">
              {(['standard', 'high'] as const).map((quality) => (
                <label key={quality} className="flex items-start gap-2 text-xs">
                  <input type="radio" name="calidad-ia" className="mt-0.5 accent-highlight" checked={settings.aiQuality === quality} disabled={locked} data-upscale-quality={quality} onChange={() => patchSettings({ aiQuality: quality })} />
                  {t.upscale.quality[quality]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted">{t.upscale.quality.aiNote}</p>
            {onlyCrop && (
              <p className="border-l-2 border-highlight pl-2 text-xs text-soft" data-upscale="restaurar">
                {t.upscale.restoreNote}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-soft" data-upscale="calidad">
            {t.upscale.quality.traditional[settings.method]}
          </p>
        )}
      </PanelSection>

      <PanelSection title={t.upscale.estimate.title}>
        <div className="grid gap-2 text-xs">
          {plan && (
            <div className="grid gap-0.5 tabular-nums" data-upscale="estimacion">
              <p className={risky ? 'text-soft' : undefined}>{t.upscale.estimate.memory(formatBytes(memory))}</p>
              {settings.method === 'ai' ? (
                <p className="text-muted">
                  {t.upscale.estimate.aiTime(t.upscale.estimate.duration(estimateSeconds(source, plan, settings, 'webgpu')), t.upscale.estimate.duration(estimateSeconds(source, plan, settings, 'wasm')))}
                </p>
              ) : (
                <p>{t.upscale.estimate.time(t.upscale.estimate.duration(estimateSeconds(source, plan, settings, hasGpu() ? 'webgpu' : 'wasm')))}</p>
              )}
            </div>
          )}
          {issues.length > 0 && (
            <ul className="grid gap-1 border-l-2 border-highlight pl-2 text-soft" data-upscale="problemas">
              {issues.map((issue) => (
                <li key={issue}>{t.upscale.issues[issue]}</li>
              ))}
            </ul>
          )}
          {risky && issues.length === 0 && <p className="border-l-2 border-highlight pl-2 text-soft" data-upscale="aviso-memoria">{t.upscale.memoryWarnBody(formatBytes(memory))}</p>}
          <p className="text-muted">{t.upscale.estimate.limits}</p>
          {busy ? (
            <UpscaleProgress onCancel={cancelUpscale} />
          ) : (
            <button
              type="button"
              className="panel-action chip-active min-h-10!"
              data-upscale="ampliar"
              disabled={disabled || (issues.length > 0 && !aiNeedsModel)}
              onClick={run}
            >
              {settings.method === 'ai' ? <Sparkles size={15} aria-hidden /> : <Wand2 size={15} aria-hidden />}
              {settings.method === 'ai' ? (model ? (onlyCrop ? t.upscale.restoreRun : t.upscale.runAi) : t.upscale.needModel) : onlyCrop ? t.upscale.runCrop : t.upscale.run}
            </button>
          )}
          {aiNeedsModel && <p className="text-muted">{t.upscale.noModelHint}</p>}
          {notice && !busy && (
            <p role="status" className="text-soft" data-upscale="aviso-estado">
              {notice}
            </p>
          )}
        </div>
      </PanelSection>

      {result && (
        <PanelSection title={t.upscale.result.title}>
          <div className="grid gap-2 text-xs" data-upscale="resultado">
            <p className="tabular-nums" data-upscale="resumen">
              {t.upscale.result.summary(t.upscale.method.names[result.method] ?? '', formatSize(result.width, result.height), formatDecimal(Math.round(result.seconds * 10) / 10))}
            </p>
            <p className="text-muted tabular-nums">
              {t.upscale.result.size(formatBytes(result.blob.size))}
              {result.backend ? ` · ${t.upscale.backend[result.backend]}` : ''}
            </p>
            {stale && <p className="border-l-2 border-highlight pl-2 text-soft" data-upscale="desactualizado">{t.upscale.result.stale}</p>}
            <p className="text-muted">{applyHint}</p>
            {applyNote && <p className="text-muted" data-upscale="nota-aplicar">{applyNote(result.plan.moved, result.plan.crop !== null)}</p>}
            <div className="grid grid-cols-2 gap-1">
              <button type="button" className="panel-action" data-upscale="descargar" onClick={downloadResult}>
                <Download size={15} aria-hidden />
                {t.upscale.result.download}
              </button>
              <button type="button" className="panel-action chip-active" data-upscale="aplicar" disabled={disabled || applying || busy || Boolean(result.savedId)} onClick={() => void apply()}>
                {t.upscale.result.apply}
              </button>
            </div>
            <button type="button" className="panel-link justify-self-start" disabled={busy} onClick={() => useUpscale.setState({ result: null })}>
              <X size={13} aria-hidden />
              {t.retouch.discard}
            </button>
          </div>
        </PanelSection>
      )}

      {dialog && (
        <ModelDialog
          info={SWIN2SR_MODEL}
          scope="upscale"
          onClose={() => {
            setDialog(false);
            void storedModel(SWIN2SR_MODEL).then(setModel).catch(() => setModel(null));
          }}
          onReady={(ready) => setModel(ready)}
        />
      )}
    </>
  );
}
