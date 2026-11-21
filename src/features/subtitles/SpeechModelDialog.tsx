// Consentimiento antes de descargar el modelo de subtítulos automáticos (mejora, bloque 7): qué es,
// cuánto pesa cada archivo, de dónde viene y su licencia. Nada se descarga hasta pulsar
// «Descargar». Cada archivo se comprueba (tamaño y SHA-256) y se guarda en el sistema de archivos
// privado del navegador. También se pueden cargar los archivos desde el disco.
import { Download, FolderOpen, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteModel, downloadModel, importModelFile, storedModel } from '../../ai/model-store';
import { SPEECH_MODELS, SPEECH_PARTS, speechBytes, type SpeechQuality } from '../../ai/models';
import { t } from '../../i18n/es-MX';
import { askConfirm } from '../../state/dialogs';
import { errorMessage, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { formatBytes } from '../../ui/format';

/** Cuántos de los cinco archivos de una calidad están guardados (`undefined` mientras se mira). */
export function useSpeechModel(quality: SpeechQuality): [number | undefined, () => void] {
  // La cuenta va con su calidad: al cambiar de calidad no se enseña la de la otra mientras se mira.
  const [state, setState] = useState<{ quality: SpeechQuality; count: number } | null>(null);
  const refresh = useCallback(() => {
    void Promise.all(SPEECH_PARTS.map((part) => storedModel(SPEECH_MODELS[quality].files[part]).catch(() => null))).then((found) => setState({ quality, count: found.filter(Boolean).length }));
  }, [quality]);
  useEffect(() => refresh(), [refresh]);
  return [state && state.quality === quality ? state.count : undefined, refresh];
}

export async function deleteSpeechModel(quality: SpeechQuality): Promise<void> {
  for (const part of SPEECH_PARTS) await deleteModel(SPEECH_MODELS[quality].files[part]);
}

type Busy = { part: string; received: number; total: number } | { part: 'file' } | null;

export function SpeechModelDialog({ quality, onClose, onReady }: { quality: SpeechQuality; onClose: () => void; onReady: () => void }) {
  const model = SPEECH_MODELS[quality];
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [count, refresh] = useSpeechModel(quality);
  const abort = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const total = SPEECH_PARTS.length;

  const download = async () => {
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      for (const part of SPEECH_PARTS) {
        const info = model.files[part];
        if (await storedModel(info).catch(() => null)) continue;
        setBusy({ part: info.fileName, received: 0, total: info.size });
        await downloadModel(info, (received, size) => setBusy({ part: info.fileName, received, total: size }), controller.signal);
      }
      refresh();
      onReady();
    } catch (problem) {
      setError(errorMessage(problem));
      refresh();
    } finally {
      abort.current = null;
      setBusy(null);
    }
  };

  const loadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy({ part: 'file' });
    try {
      const list = [...files];
      const missing: string[] = [];
      for (const part of SPEECH_PARTS) {
        const info = model.files[part];
        const file = list.find((item) => item.name === info.fileName);
        if (!file) {
          if (!(await storedModel(info).catch(() => null))) missing.push(info.fileName);
          continue;
        }
        await importModelFile(info, file);
      }
      refresh();
      if (missing.length > 0) setError(t.pro.speechMissingFiles(missing.join(', ')));
      else onReady();
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const accepted = await askConfirm({ title: t.retouch.model.deleteTitle, body: t.retouch.model.deleteBody, confirmLabel: t.retouch.model.delete, danger: true });
    if (!accepted) return;
    await deleteSpeechModel(quality);
    refresh();
    toastSuccess(t.retouch.model.deleted);
  };

  const percent = busy && 'received' in busy ? Math.floor((busy.received / Math.max(1, busy.total)) * 100) : 0;
  return (
    <Dialog title={t.pro.speechModelTitle} onClose={() => (busy ? undefined : onClose())} wide>
      <div className="grid gap-4 text-sm" data-modelo-voz={quality}>
        <p className="text-muted">{t.pro.speechModelIntro}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-muted">{t.retouch.model.name}</dt>
          <dd>{model.name}</dd>
          <dt className="text-muted">{t.pro.speechFiles}</dt>
          <dd>
            <ul className="grid gap-0.5 text-xs">
              {SPEECH_PARTS.map((part) => (
                <li key={part} className="tabular-nums">
                  {model.files[part].fileName} · {formatBytes(model.files[part].size)}
                </li>
              ))}
            </ul>
          </dd>
          <dt className="text-muted">{t.pro.speechTotal}</dt>
          <dd data-tamano-voz="">{formatBytes(speechBytes(quality))}</dd>
          <dt className="text-muted">{t.pro.speechOrigin}</dt>
          <dd>
            Hugging Face · {model.repo}
            <span className="mt-0.5 block text-xs break-all text-muted">revisión {model.revision}</span>
          </dd>
          <dt className="text-muted">{t.pro.speechLicense}</dt>
          <dd>{t.pro.speechLicenseValue}</dd>
        </dl>
        <p className="text-xs text-muted">{t.pro.speechDataNote}</p>
        {count !== undefined && count > 0 && (
          <p className="border border-line p-3" data-voz-guardado={count}>
            {t.pro.speechStored(count, total)}
          </p>
        )}
        {busy && 'received' in busy && (
          <div role="status" className="grid gap-2">
            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.pro.speechModelTitle} className="h-1.5 w-full bg-line">
              <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 0.5)}%` }} />
            </div>
            <p className="tabular-nums" data-descarga-voz="">
              {busy.received >= busy.total ? t.retouch.model.verifying : t.pro.speechDownloading(busy.part, formatBytes(busy.received), formatBytes(busy.total))}
            </p>
          </div>
        )}
        {busy && !('received' in busy) && <p role="status">{t.retouch.model.loadingFile}</p>}
        {error && (
          <p role="alert" className="text-soft">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {busy && 'received' in busy ? (
            <Button onClick={() => abort.current?.abort()}>
              <X size={15} aria-hidden />
              {t.pro.cancel}
            </Button>
          ) : (
            <Button variant="primary" disabled={busy !== null || count === total} onClick={() => void download()} data-descargar-voz="">
              <Download size={15} aria-hidden />
              {t.pro.speechDownload(formatBytes(speechBytes(quality)))}
            </Button>
          )}
          <input ref={fileRef} type="file" multiple accept=".onnx,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => void loadFiles(event.target.files)} data-archivos-voz="" />
          <Button disabled={busy !== null} onClick={() => fileRef.current?.click()} title={t.pro.speechFromDiskHint}>
            <FolderOpen size={15} aria-hidden />
            {t.pro.speechFromDisk}
          </Button>
          {count !== undefined && count > 0 && (
            <Button disabled={busy !== null} onClick={() => void remove()}>
              {t.retouch.model.delete}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted">{t.pro.speechFromDiskHint}</p>
      </div>
    </Dialog>
  );
}
