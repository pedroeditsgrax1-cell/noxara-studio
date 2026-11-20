// Consentimiento antes de descargar el modelo de IA: qué es, cuánto pesa, de dónde viene y su
// licencia. Nada se descarga hasta pulsar «Descargar». También se puede cargar desde el disco.
import { Download, FolderOpen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { deleteModel, downloadModel, importModelFile, storedModel, type StoredModel } from '../../ai/model-store';
import { ISNET_MODEL, LAMA_MODEL, SWIN2SR_MODEL, type ModelInfo } from '../../ai/models';
import { t } from '../../i18n/es-MX';
import { askConfirm } from '../../state/dialogs';
import { errorMessage, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { formatBytes } from '../../ui/format';

type Busy = { kind: 'download'; received: number; verifying: boolean } | { kind: 'file' } | null;

export function ModelStatus({ model }: { model: StoredModel | null }) {
  if (!model) return <p className="text-xs text-muted">{t.retouch.model.missing}</p>;
  return (
    <div className="grid gap-0.5 text-xs">
      <p>{t.retouch.model.stored(formatBytes(model.size))}</p>
      {model.source === 'file' && <p className="text-muted">{t.retouch.model.fromFile}</p>}
      <p className={model.verified ? 'text-muted' : 'text-soft'}>{model.verified ? t.retouch.model.verified : t.retouch.model.custom}</p>
    </div>
  );
}

export type ModelCopy = typeof t.retouch.model;

/** Textos de cada modelo: los comunes son los de LaMa; los demás cambian los suyos. */
export function modelCopy(info: ModelInfo): ModelCopy {
  if (info.id === SWIN2SR_MODEL.id) return { ...t.retouch.model, ...t.upscale.model };
  if (info.id === ISNET_MODEL.id) return { ...t.retouch.model, ...t.matte.model };
  return t.retouch.model;
}

/** Para qué sirve cada modelo, en Configuración. */
export function modelUse(info: ModelInfo): string {
  if (info.id === SWIN2SR_MODEL.id) return t.upscale.title;
  if (info.id === ISNET_MODEL.id) return t.matte.title;
  return `${t.retouch.title} y ${t.expand.title.toLowerCase()}`;
}

interface ModelDialogProps {
  onClose: () => void;
  onReady: (model: StoredModel) => void;
  info?: ModelInfo;
  /** Prefijo de los atributos de prueba (`data-retouch`, `data-upscale`, `data-matte`, `data-expand`). */
  scope?: 'retouch' | 'upscale' | 'matte' | 'expand';
}

export function ModelDialog({ onClose, onReady, info = LAMA_MODEL, scope = 'retouch' }: ModelDialogProps) {
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<StoredModel | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const copy = modelCopy(info);
  const mark = (name: string) => ({ [`data-${scope}`]: name });

  useEffect(() => {
    void storedModel(info).then(setModel).catch(() => setModel(null));
    return () => abort.current?.abort();
  }, [info]);

  const download = async () => {
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    setBusy({ kind: 'download', received: 0, verifying: false });
    try {
      await downloadModel(
        info,
        (received, total) => setBusy({ kind: 'download', received, verifying: received >= total }),
        controller.signal,
      );
      const saved = await storedModel(info);
      setModel(saved);
      if (saved) onReady(saved);
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      abort.current = null;
      setBusy(null);
    }
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy({ kind: 'file' });
    try {
      const saved = await importModelFile(info, file);
      setModel(saved);
      onReady(saved);
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const accepted = await askConfirm({ title: copy.deleteTitle, body: copy.deleteBody, confirmLabel: t.retouch.model.delete, danger: true });
    if (!accepted) return;
    await deleteModel(info);
    setModel(null);
    toastSuccess(t.retouch.model.deleted);
  };

  const percent = busy?.kind === 'download' ? Math.floor((busy.received / info.size) * 100) : 0;

  return (
    <Dialog title={copy.title} onClose={() => (busy ? undefined : onClose())} wide>
      <div className="grid gap-4 text-sm" {...mark('modelo')}>
        <p className="text-muted">{copy.intro}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-muted">{t.retouch.model.name}</dt>
          <dd>{info.name}</dd>
          <dt className="text-muted">{t.retouch.model.size}</dt>
          <dd {...mark('tamano')}>{formatBytes(info.size)}</dd>
          <dt className="text-muted">{t.retouch.model.origin}</dt>
          <dd>
            {copy.originValue}
            <span className="mt-0.5 block text-xs break-all text-muted">{info.url}</span>
          </dd>
          <dt className="text-muted">{t.retouch.model.license}</dt>
          <dd>{copy.licenseValue}</dd>
        </dl>
        <p className="text-xs text-muted">{copy.dataNote}</p>

        {model && (
          <div className="border border-line p-3">
            <p className="font-medium">{copy.ready}</p>
            <ModelStatus model={model} />
          </div>
        )}

        {busy?.kind === 'download' && (
          <div role="status" className="grid gap-2">
            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={copy.title} className="h-1.5 w-full bg-line">
              <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 0.5)}%` }} />
            </div>
            <p className="tabular-nums" {...mark('descarga')}>
              {busy.verifying ? t.retouch.model.verifying : t.retouch.model.downloading(formatBytes(busy.received), formatBytes(info.size))}
            </p>
          </div>
        )}
        {busy?.kind === 'file' && <p role="status">{t.retouch.model.loadingFile}</p>}
        {error && (
          <p role="alert" className="text-soft">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {busy?.kind === 'download' ? (
            <Button {...mark('cancelar-descarga')} onClick={() => abort.current?.abort()}>
              <X size={15} aria-hidden />
              {t.retouch.model.cancel}
            </Button>
          ) : (
            <>
              {model && (
                <Button variant="ghost" disabled={busy !== null} onClick={() => void remove()}>
                  {t.retouch.model.delete}
                </Button>
              )}
              <Button variant="ghost" disabled={busy !== null} onClick={() => fileRef.current?.click()}>
                <FolderOpen size={15} aria-hidden />
                {t.retouch.model.fromDisk}
              </Button>
              {!model && (
                <Button variant="primary" data-autofocus {...mark('descargar')} disabled={busy !== null} onClick={() => void download()}>
                  <Download size={15} aria-hidden />
                  {t.retouch.model.download(formatBytes(info.size))}
                </Button>
              )}
              {model && (
                <Button variant="primary" data-autofocus onClick={onClose}>
                  {t.common.close}
                </Button>
              )}
            </>
          )}
        </div>
        <p className="text-xs text-muted">{copy.fromDiskHint}</p>
        <input
          ref={fileRef}
          type="file"
          accept=".onnx"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          {...mark('archivo-modelo')}
          onChange={(event) => {
            void loadFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
    </Dialog>
  );
}
