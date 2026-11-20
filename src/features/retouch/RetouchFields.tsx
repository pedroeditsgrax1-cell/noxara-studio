// Panel de «Eliminar objetos»: aviso legal fijo, selección, ajuste de bordes, método,
// avance con cancelación y vista previa para aceptar o descartar.
import { Check, Eraser, Expand, Grid2x2, Hexagon, Paintbrush, Redo2, RotateCcw, Shrink, Sparkles, Square, Undo2, Waves, Wand2, X, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type JSX } from 'react';
import { storedModel, type StoredModel } from '../../ai/model-store';
import { retouchOf, type PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { usePhoto } from '../../state/photo/store';
import { retouchSelection } from '../../state/retouch/selection';
import { useRetouch, type RetouchMethod, type SelectTool } from '../../state/retouch/store';
import { cn } from '../../ui/cn';
import { PanelSection } from '../editor/panels/fields';
import { PhotoSlider } from '../photo/PhotoSlider';
import { acceptPreview, cancelRetouch, discardPreview, removeRetouch, runRetouch } from './actions';
import { ModelDialog, ModelStatus } from './ModelDialog';

const METHOD_ICONS: Record<RetouchMethod, JSX.Element> = {
  classic: <Wand2 size={13} aria-hidden />,
  ai: <Sparkles size={13} aria-hidden />,
  erase: <Grid2x2 size={13} aria-hidden />,
};

const TOOLS: readonly [SelectTool, LucideIcon][] = [
  ['brush', Paintbrush],
  ['polygon', Hexagon],
  ['rect', Square],
];

/** Píxeles de la foto a píxeles de la selección. */
function toSelectionPixels(amount: number): number {
  const image = retouchSelection.image;
  const source = usePhoto.getState().source;
  if (!image || !source) return amount;
  return Math.max(1, Math.round((amount * image.width) / source.width));
}

function Progress() {
  const progress = useRetouch((state) => state.progress);
  const stage = useRetouch((state) => state.stage);
  const backend = useRetouch((state) => state.backend);
  const method = useRetouch((state) => state.method);
  const startedAt = useRetouch((state) => state.startedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const percent = Math.floor(progress * 100);
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000));
  return (
    <div className="grid gap-2" role="status" data-retouch="avance">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.retouch.title} className="h-1.5 w-full bg-line">
        <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 1)}%` }} />
      </div>
      <p className="text-xs tabular-nums">{method === 'ai' && stage ? t.retouch.stages[stage] : method === 'erase' ? t.retouch.processingErase(percent) : t.retouch.processing(percent)}</p>
      {method === 'ai' && <p className="text-xs text-muted tabular-nums">{t.retouch.elapsed(seconds)}</p>}
      {method === 'ai' && backend && <p className="text-xs text-muted">{t.retouch.backend[backend]}</p>}
      {method === 'ai' && backend === 'wasm' && <p className="text-xs text-soft">{t.retouch.slow}</p>}
      <button type="button" className="panel-action" data-retouch="cancelar" onClick={cancelRetouch}>
        <X size={15} aria-hidden />
        {t.retouch.cancel}
      </button>
    </div>
  );
}

function PreviewActions() {
  const preview = useRetouch((state) => state.preview);
  const compare = useRetouch((state) => state.compare);
  if (!preview) return null;
  return (
    <PanelSection title={t.retouch.previewTitle}>
      <div className="grid gap-2">
        <p className="text-xs text-soft">{t.retouch.previewHint}</p>
        <p className="text-xs text-muted" data-retouch="tiempo">
          {t.retouch.took(preview.seconds.toFixed(1), t.retouch.methodNames[preview.method] ?? '')}
          {preview.backend ? ` ${t.retouch.backend[preview.backend]}` : ''}
        </p>
        <button
          type="button"
          aria-pressed={compare}
          className={cn('panel-action', compare && 'chip-active')}
          data-retouch="comparar"
          onClick={() => useRetouch.setState({ compare: !compare })}
        >
          {t.retouch.compare}
        </button>
        <p className="text-xs text-muted">{t.retouch.decideBelow}</p>
      </div>
    </PanelSection>
  );
}

/**
 * Mejora, bloque 4: Aceptar y Descartar van fijos al pie del panel mientras hay un resultado que
 * revisar: siempre a la vista, aunque el panel tenga desplazamiento.
 */
function DecisionBar() {
  const preview = useRetouch((state) => state.preview);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preview) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [preview]);
  if (!preview) return null;
  return (
    <div ref={ref} role="group" aria-label={t.retouch.previewTitle} className="panel-sticky-foot grid grid-cols-2 gap-1" data-retouch="decidir">
      <button type="button" className="panel-action" data-retouch="descartar" onClick={discardPreview}>
        <X size={15} aria-hidden />
        {t.retouch.discard}
      </button>
      <button type="button" className="panel-action chip-active" data-retouch="aceptar" onClick={() => void acceptPreview()}>
        <Check size={15} aria-hidden />
        {t.retouch.accept}
      </button>
    </div>
  );
}

export function RetouchFields({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const tool = useRetouch((state) => state.selectTool);
  const op = useRetouch((state) => state.op);
  const brush = useRetouch((state) => state.brush);
  const edge = useRetouch((state) => state.edge);
  const show = useRetouch((state) => state.showSelection);
  const method = useRetouch((state) => state.method);
  const canUndo = useRetouch((state) => state.canUndo);
  const canRedo = useRetouch((state) => state.canRedo);
  const empty = useRetouch((state) => state.empty);
  const phase = useRetouch((state) => state.phase);
  const notice = useRetouch((state) => state.notice);
  const [model, setModel] = useState<StoredModel | null | undefined>(undefined);
  const [dialog, setDialog] = useState(false);
  const setBrush = (patch: Partial<typeof brush>) => useRetouch.setState({ brush: { ...useRetouch.getState().brush, ...patch } });
  const selecting = phase === 'select' && !disabled;
  const hasRetouch = retouchOf(edit) !== null;

  useEffect(() => {
    let current = true;
    void storedModel()
      .then((found) => current && setModel(found))
      .catch(() => current && setModel(null));
    return () => {
      current = false;
    };
  }, []);

  const chooseMethod = (next: RetouchMethod) => useRetouch.setState({ method: next });
  const run = () => {
    if (method === 'ai' && !model) setDialog(true);
    else void runRetouch();
  };

  return (
    <>
      <PanelSection title={t.retouch.title}>
        <p className="border-l-2 border-highlight pl-2 text-xs text-soft" data-retouch="aviso">
          {t.retouch.rights}
        </p>
      </PanelSection>

      {phase === 'preview' && <PreviewActions />}

      <PanelSection title={t.retouch.select}>
        <div className="grid gap-2">
          <div role="group" aria-label={t.retouch.tools.label} className="grid grid-cols-3 gap-1">
            {TOOLS.map(([id, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tool === id}
                disabled={!selecting}
                className={cn('panel-action', tool === id && 'chip-active')}
                data-retouch-tool={id}
                onClick={() => useRetouch.setState({ selectTool: id })}
              >
                <Icon size={15} aria-hidden />
                {t.retouch.tools[id]}
              </button>
            ))}
          </div>
          <div role="group" aria-label={t.retouch.ops.label} className="grid grid-cols-2 gap-1">
            {(['add', 'subtract'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={op === id}
                disabled={!selecting}
                className={cn('panel-action', op === id && 'chip-active')}
                data-retouch-op={id}
                onClick={() => useRetouch.setState({ op: id })}
              >
                {id === 'add' ? <Paintbrush size={15} aria-hidden /> : <Eraser size={15} aria-hidden />}
                {t.retouch.ops[id]}
              </button>
            ))}
          </div>
          <p className="text-xs text-soft">{t.retouch.hints[tool]}</p>
          {tool === 'brush' && (
            <>
              <PhotoSlider label={t.retouch.size} value={brush.size} min={1} max={60} neutral={6} suffix="%" disabled={!selecting} onLive={(size) => setBrush({ size })} onCommit={(size) => setBrush({ size })} />
              <PhotoSlider label={t.retouch.hardness} value={brush.hardness} min={0} max={100} neutral={80} suffix="%" disabled={!selecting} onLive={(hardness) => setBrush({ hardness })} onCommit={(hardness) => setBrush({ hardness })} />
              <PhotoSlider label={t.retouch.precision} value={brush.precision} min={0} max={100} neutral={30} suffix="%" disabled={!selecting} onLive={(precision) => setBrush({ precision })} onCommit={(precision) => setBrush({ precision })} />
            </>
          )}
          <label className="flex items-center gap-2 text-xs text-soft">
            <input type="checkbox" className="accent-highlight" checked={show} onChange={(event) => useRetouch.setState({ showSelection: event.target.checked })} />
            {t.retouch.show}
          </label>
          <div className="grid grid-cols-3 gap-1">
            <button type="button" className="panel-action" disabled={!selecting || !canUndo} data-retouch="deshacer" onClick={() => retouchSelection.undo()}>
              <Undo2 size={15} aria-hidden />
              <span className="sr-only">{t.retouch.undo}</span>
            </button>
            <button type="button" className="panel-action" disabled={!selecting || !canRedo} data-retouch="rehacer" onClick={() => retouchSelection.redo()}>
              <Redo2 size={15} aria-hidden />
              <span className="sr-only">{t.retouch.redo}</span>
            </button>
            <button type="button" className="panel-action" disabled={!selecting || empty} data-retouch="quitar-seleccion" onClick={() => retouchSelection.clear()}>
              <X size={15} aria-hidden />
              <span className="sr-only">{t.retouch.clear}</span>
            </button>
          </div>
          {empty && <p className="text-xs text-muted">{t.retouch.empty}</p>}
          <p className="text-xs text-muted">{t.retouch.keys}</p>
        </div>
      </PanelSection>

      <PanelSection title={t.retouch.edges}>
        <div className="grid gap-2">
          <PhotoSlider label={t.retouch.edgeAmount} value={edge} min={1} max={50} neutral={4} suffix="px" disabled={!selecting} onLive={(value) => useRetouch.setState({ edge: value })} onCommit={(value) => useRetouch.setState({ edge: value })} />
          <div className="grid grid-cols-3 gap-1">
            <button type="button" className="panel-action" disabled={!selecting || empty} data-retouch="expandir" onClick={() => retouchSelection.grow(toSelectionPixels(edge))}>
              <Expand size={15} aria-hidden />
              {t.retouch.expand}
            </button>
            <button type="button" className="panel-action" disabled={!selecting || empty} data-retouch="contraer" onClick={() => retouchSelection.grow(-toSelectionPixels(edge))}>
              <Shrink size={15} aria-hidden />
              {t.retouch.contract}
            </button>
            <button type="button" className="panel-action" disabled={!selecting || empty} data-retouch="suavizar" onClick={() => retouchSelection.feather(toSelectionPixels(edge))}>
              <Waves size={15} aria-hidden />
              {t.retouch.smooth}
            </button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title={t.retouch.method}>
        <div className="grid gap-2">
          <div role="radiogroup" aria-label={t.retouch.method} className="grid gap-1">
            <p className="text-xs text-soft">{t.retouch.fillGroup}</p>
            <p className="text-xs text-muted">{t.retouch.fillGroupHint}</p>
            {(['classic', 'ai', 'erase'] as const).map((id) => (
              <Fragment key={id}>
              {id === 'erase' && <p className="mt-1 text-xs text-soft">{t.retouch.eraseGroup}</p>}
              <label className={cn('flex items-start gap-2 border border-control p-2 text-xs', method === id && 'border-highlight')}>
                <input type="radio" name="metodo-relleno" className="mt-0.5 accent-highlight" checked={method === id} disabled={!selecting} data-retouch-method={id} onChange={() => chooseMethod(id)} />
                <span>
                  <span className="flex items-center gap-1 font-medium">
                    {METHOD_ICONS[id]}
                    {id === 'ai' ? t.retouch.ai : id === 'erase' ? t.retouch.erase : t.retouch.classic}
                  </span>
                  <span className="block text-muted">{id === 'ai' ? t.retouch.aiHint : id === 'erase' ? t.retouch.eraseHint : t.retouch.classicHint}</span>
                </span>
              </label>
              </Fragment>
            ))}
          </div>
          {method === 'ai' && model !== undefined && (
            <div className="grid gap-1">
              <ModelStatus model={model} />
              {model && (
                <button type="button" className="panel-link justify-self-start" onClick={() => setDialog(true)}>
                  {t.retouch.model.manage}
                </button>
              )}
            </div>
          )}
          {phase === 'processing' ? (
            <Progress />
          ) : (
            <button
              type="button"
              className="panel-action chip-active min-h-10!"
              data-retouch="eliminar"
              disabled={!selecting || (empty && !(method === 'ai' && !model))}
              onClick={run}
            >
              {METHOD_ICONS[method]}
              {method === 'ai' ? (model ? t.retouch.runAi : t.retouch.needModel) : method === 'erase' ? t.retouch.runErase : t.retouch.run}
            </button>
          )}
          {notice && phase === 'select' && (
            <p role="status" className="text-xs text-soft" data-retouch="aviso-estado">
              {notice}
            </p>
          )}
        </div>
      </PanelSection>

      {hasRetouch && (
        <PanelSection title={t.retouch.remove}>
          <div className="grid gap-2">
            <p className="text-xs text-muted">{t.retouch.current}</p>
            <button type="button" className="panel-action" title={t.retouch.removeHint} disabled={disabled || phase === 'processing'} data-retouch="restaurar" onClick={removeRetouch}>
              <RotateCcw size={15} aria-hidden />
              {t.retouch.remove}
            </button>
          </div>
        </PanelSection>
      )}

      {phase === 'preview' && <DecisionBar />}

      {dialog && (
        <ModelDialog
          onClose={() => {
            setDialog(false);
            void storedModel().then(setModel).catch(() => setModel(null));
          }}
          onReady={(ready) => setModel(ready)}
        />
      )}
    </>
  );
}
