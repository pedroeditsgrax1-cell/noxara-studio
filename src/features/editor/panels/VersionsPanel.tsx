// Historial de versiones: fotos automáticas del proyecto que se pueden ver y restaurar.
import { Eye, RotateCcw, Save } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { t } from '../../../i18n/es-MX';
import { askConfirm } from '../../../state/dialogs';
import { restoreVersion, saveVersionNow } from '../../../state/editor/session';
import { useEditor } from '../../../state/editor/store';
import { toastError, toastSuccess } from '../../../state/toasts';
import type { DocumentVersion } from '../../../storage/types';
import { listVersions } from '../../../storage/versions';
import { Thumb } from '../../../ui/Bits';
import { Dialog } from '../../../ui/Dialog';
import { formatWhen } from '../../../ui/format';
import { useBusy } from '../../../ui/hooks';

export function VersionsPanel({ projectId }: { projectId: string }) {
  const [versions, setVersions] = useState<DocumentVersion[] | null>(null);
  const [viewing, setViewing] = useState<DocumentVersion | null>(null);
  const [busy, run] = useBusy();
  const readOnly = useEditor((state) => state.readOnly);

  const load = useCallback(() => {
    listVersions(projectId)
      .then(setVersions)
      .catch((error: unknown) => {
        setVersions([]);
        toastError(error);
      });
  }, [projectId]);

  useEffect(load, [load]);

  const onSave = () =>
    void run(async () => {
      if (await saveVersionNow()) {
        toastSuccess(t.editor.versions.saved);
        load();
      }
    });

  const onRestore = (version: DocumentVersion) =>
    void run(async () => {
      const accepted = await askConfirm({
        title: t.editor.versions.restoreTitle,
        body: t.editor.versions.restoreBody,
        confirmLabel: t.editor.versions.restore,
      });
      if (!accepted) return;
      if (await restoreVersion(version.doc)) {
        toastSuccess(t.editor.versions.restored);
        setViewing(null);
        load();
      }
    });

  return (
    <section aria-label={t.editor.versions.title} className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-tint-strong p-3">
        <p className="text-xs text-soft">{t.editor.versions.lead}</p>
        <button type="button" className="panel-action mt-2 w-full" disabled={busy || readOnly} onClick={onSave}>
          <Save size={15} aria-hidden />
          {t.editor.versions.saveNow}
        </button>
      </div>
      {versions === null ? (
        <p role="status" className="p-3 text-xs text-soft">
          {t.common.loading}
        </p>
      ) : versions.length === 0 ? (
        <p className="p-3 text-xs text-soft">{t.editor.versions.empty}</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {versions.map((version) => (
            <li key={version.id} data-version={version.reason} className="flex gap-2 border-b border-tint-strong p-2">
              <button
                type="button"
                className="checker flex size-16 flex-none items-center justify-center"
                aria-label={t.editor.versions.view}
                onClick={() => setViewing(version)}
              >
                {version.thumbnail && <Thumb svg={version.thumbnail} className="max-h-full max-w-full" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium">{t.editor.versions.reasons[version.reason]}</p>
                <p className="text-xs text-soft">{formatWhen(version.createdAt)}</p>
                <div className="mt-1 flex gap-1">
                  <button type="button" className="panel-link" onClick={() => setViewing(version)}>
                    <Eye size={13} aria-hidden />
                    {t.editor.versions.view}
                  </button>
                  <button
                    type="button"
                    className="panel-link"
                    disabled={busy || readOnly}
                    onClick={() => onRestore(version)}
                  >
                    <RotateCcw size={13} aria-hidden />
                    {t.editor.versions.restore}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {viewing && (
        <Dialog wide title={t.editor.versions.reasons[viewing.reason]} onClose={() => setViewing(null)}>
          <div className="checker flex max-h-[60vh] items-center justify-center p-2">
            {viewing.thumbnail ? (
              <Thumb svg={viewing.thumbnail} className="max-h-[56vh] max-w-full" />
            ) : (
              <p className="p-6 text-sm text-muted">{t.editor.versions.noPreview}</p>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">{formatWhen(viewing.createdAt)}</p>
        </Dialog>
      )}
    </section>
  );
}
