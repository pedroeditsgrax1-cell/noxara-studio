// Controles comunes de «Quitar fondo»: refinar bordes, estado del modelo, botón con avance y
// cancelación, y el diálogo de descarga del modelo. Los usan el modo foto y la herramienta propia.
import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { ISNET_MODEL } from '../../ai/models';
import { t } from '../../i18n/es-MX';
import { useMatte } from '../../state/matte/store';
import { ModelDialog, ModelStatus } from '../retouch/ModelDialog';
import { useElapsed, useStoredModel } from '../ai/useStoredModel';
import { cancelMatte } from './actions';

const STAGE_PROGRESS: Record<string, number> = { model: 0.08, prepare: 0.2, infer: 0.35, finish: 0.9 };

function MatteProgress() {
  const stage = useMatte((state) => state.stage);
  const backend = useMatte((state) => state.backend);
  const startedAt = useMatte((state) => state.startedAt);
  const seconds = useElapsed(startedAt);
  const percent = Math.round((STAGE_PROGRESS[stage ?? 'model'] ?? 0.05) * 100);
  return (
    <div className="grid gap-2 text-xs" role="status" data-matte="avance">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.matte.title} className="h-1.5 w-full bg-line">
        <div className="h-full bg-highlight" style={{ width: `${percent}%` }} />
      </div>
      <p>{t.matte.stages[stage ?? 'model']}</p>
      <p className="text-muted tabular-nums">{t.matte.elapsed(seconds)}</p>
      {backend && <p className={backend === 'wasm' ? 'text-soft' : 'text-muted'}>{t.upscale.backend[backend]}</p>}
      <button type="button" className="panel-action" data-matte="cancelar" onClick={cancelMatte}>
        <X size={15} aria-hidden />
        {t.matte.cancel}
      </button>
    </div>
  );
}

export function MatteControls({ disabled, onRun }: { disabled: boolean; onRun: () => void }) {
  const [model, refresh, setModel] = useStoredModel(ISNET_MODEL);
  const [dialog, setDialog] = useState(false);
  const busy = useMatte((state) => state.phase === 'processing');
  const refine = useMatte((state) => state.refine);
  const notice = useMatte((state) => state.notice);
  const needsModel = model === null;
  return (
    <div className="grid gap-2 text-xs">
      <label className="flex items-start gap-2 text-soft">
        <input type="checkbox" className="mt-0.5 accent-highlight" checked={refine} disabled={busy} data-matte="refinar" onChange={(event) => useMatte.setState({ refine: event.target.checked })} />
        <span>
          <span className="block">{t.matte.refine}</span>
          <span className="block text-muted">{t.matte.refineHint}</span>
        </span>
      </label>
      {model !== undefined && (
        <div className="grid gap-1">
          <ModelStatus model={model} />
          {model && (
            <button type="button" className="panel-link justify-self-start" onClick={() => setDialog(true)}>
              {t.retouch.model.manage}
            </button>
          )}
        </div>
      )}
      <p className="text-muted">{t.matte.time}</p>
      {busy ? (
        <MatteProgress />
      ) : (
        <button type="button" className="panel-action chip-active min-h-10!" data-matte="quitar" disabled={disabled || model === undefined} onClick={() => (needsModel ? setDialog(true) : onRun())}>
          <Sparkles size={15} aria-hidden />
          {needsModel ? t.matte.needModel : t.matte.run}
        </button>
      )}
      {needsModel && <p className="text-muted">{t.matte.noModelHint}</p>}
      {notice && !busy && (
        <p role="status" className="text-soft" data-matte="aviso">
          {notice}
        </p>
      )}
      {dialog && (
        <ModelDialog
          info={ISNET_MODEL}
          scope="matte"
          onClose={() => {
            setDialog(false);
            refresh();
          }}
          onReady={(ready) => setModel(ready)}
        />
      )}
    </div>
  );
}
