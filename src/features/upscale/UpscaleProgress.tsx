// Avance de la ampliación: barra, etapa, teselas, tiempo que lleva y que falta, y «Cancelar».
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t } from '../../i18n/es-MX';
import { useUpscale } from '../../state/upscale/store';

export function UpscaleProgress({ onCancel }: { onCancel: () => void }) {
  const progress = useUpscale((state) => state.progress);
  const stage = useUpscale((state) => state.stage);
  const backend = useUpscale((state) => state.backend);
  const tiles = useUpscale((state) => state.tiles);
  const startedAt = useUpscale((state) => state.startedAt);
  const ai = useUpscale((state) => state.settings.method === 'ai');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const percent = Math.floor(progress * 100);
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000));
  // Lo que falta sale del ritmo real del modelo en las teselas hechas (la primera incluye el arranque).
  const remaining = tiles && tiles.done >= 2 ? ((tiles.inferMs / tiles.done) * (tiles.total - tiles.done)) / 1000 : null;
  return (
    <div className="grid gap-2" role="status" data-upscale="avance">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.upscale.title} className="h-1.5 w-full bg-line">
        <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 1)}%` }} />
      </div>
      <p className="tabular-nums">{ai && stage ? t.upscale.stages[stage] : t.upscale.progress(percent)}</p>
      {tiles && <p className="text-muted tabular-nums">{t.upscale.tiles(tiles.done, tiles.total)}</p>}
      {remaining !== null && <p className="text-muted tabular-nums">{t.upscale.remaining(t.upscale.estimate.duration(remaining))}</p>}
      <p className="text-muted tabular-nums">{t.upscale.elapsed(seconds)}</p>
      {ai && backend && <p className={backend === 'wasm' ? 'text-soft' : 'text-muted'}>{t.upscale.backend[backend]}</p>}
      <button type="button" className="panel-action" data-upscale="cancelar" onClick={onCancel}>
        <X size={15} aria-hidden />
        {t.upscale.cancel}
      </button>
    </div>
  );
}
