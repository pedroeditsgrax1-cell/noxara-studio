// Modelos de IA guardados en este navegador: qué hay, cuánto ocupa y cómo borrarlo.
import { useCallback, useEffect, useState } from 'react';
import { cacheAvailable, deleteModel, storedModel, type StoredModel } from '../../ai/model-store';
import { MODELS, SPEECH_MODELS, SPEECH_PARTS, speechBytes, type ModelInfo, type SpeechQuality } from '../../ai/models';
import { formatBytes } from '../../ui/format';
import { deleteSpeechModel, useSpeechModel } from '../subtitles/SpeechModelDialog';
import { t } from '../../i18n/es-MX';
import { askConfirm } from '../../state/dialogs';
import { toastError, toastSuccess } from '../../state/toasts';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { ModelStatus, modelCopy, modelUse } from '../retouch/ModelDialog';

function ModelRow({ info, available }: { info: ModelInfo; available: boolean }) {
  const [model, setModel] = useState<StoredModel | null | undefined>(undefined);
  const copy = modelCopy(info);

  const refresh = useCallback(async () => {
    setModel(await storedModel(info).catch(() => null));
  }, [info]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const remove = async () => {
    const accepted = await askConfirm({ title: copy.deleteTitle, body: copy.deleteBody, confirmLabel: t.retouch.model.delete, danger: true });
    if (!accepted) return;
    try {
      await deleteModel(info);
      toastSuccess(t.retouch.model.deleted);
    } catch (error) {
      toastError(error);
    }
    await refresh();
  };

  return (
    <div className="mt-4 flex flex-wrap items-start justify-between gap-4" data-model={info.id}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-sm font-medium">{info.name}</p>
        <p className="mt-0.5 text-xs text-muted">
          {modelUse(info)} · {copy.licenseValue}
        </p>
        <div className="mt-2">{available ? model !== undefined && <ModelStatus model={model} /> : <p className="text-xs">{t.retouch.model.unavailable}</p>}</div>
      </div>
      {model && <Button onClick={() => void remove()}>{t.retouch.model.delete}</Button>}
    </div>
  );
}

/** Mejora, bloque 7: los dos modelos de subtítulos automáticos (cinco archivos cada uno). */
function SpeechRow({ quality }: { quality: SpeechQuality }) {
  const [count, refresh] = useSpeechModel(quality);
  const remove = async () => {
    const accepted = await askConfirm({ title: t.retouch.model.deleteTitle, body: t.retouch.model.deleteBody, confirmLabel: t.retouch.model.delete, danger: true });
    if (!accepted) return;
    try {
      await deleteSpeechModel(quality);
      toastSuccess(t.retouch.model.deleted);
    } catch (error) {
      toastError(error);
    }
    refresh();
  };
  return (
    <div className="mt-4 flex flex-wrap items-start justify-between gap-4" data-model={`whisper-${quality}`}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-sm font-medium">{SPEECH_MODELS[quality].name}</p>
        <p className="mt-0.5 text-xs text-muted">
          {t.pro.speechSettings(t.pro.qualities[quality])} · {SPEECH_MODELS[quality].license} · {formatBytes(speechBytes(quality))}
        </p>
        {count !== undefined && <p className="mt-2 text-xs">{count === 0 ? t.retouch.model.missing : t.pro.speechStored(count, SPEECH_PARTS.length)}</p>}
      </div>
      {count !== undefined && count > 0 && <Button onClick={() => void remove()}>{t.retouch.model.delete}</Button>}
    </div>
  );
}

export function AiModelsSection() {
  const available = cacheAvailable();
  return (
    <section data-settings="modelos">
      <SectionLabel>{t.retouch.model.settingsTitle}</SectionLabel>
      <p className="mt-3 text-sm text-muted">{t.retouch.model.settingsHint}</p>
      {MODELS.map((info) => (
        <ModelRow key={info.id} info={info} available={available} />
      ))}
      {available && (['fast', 'precise'] as const).map((quality) => <SpeechRow key={quality} quality={quality} />)}
    </section>
  );
}
