import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/es-MX';
import { toastErrorText, toastSuccess } from '../../state/toasts';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { formatBytes } from '../../ui/format';

interface Usage {
  used: number;
  total: number;
}

const hasStorage = typeof navigator !== 'undefined' && 'storage' in navigator;

export function StorageSection() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const canPersist = hasStorage && typeof navigator.storage.persist === 'function';

  const refresh = useCallback(async () => {
    if (!hasStorage) return;
    try {
      const estimate = await navigator.storage.estimate();
      setUsage(estimate.quota ? { used: estimate.usage ?? 0, total: estimate.quota } : null);
      if (typeof navigator.storage.persisted === 'function') setPersisted(await navigator.storage.persisted());
    } catch {
      setUsage(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const requestPersist = async () => {
    try {
      const granted = await navigator.storage.persist();
      setPersisted(granted);
      if (granted) toastSuccess(t.settings.persistGranted);
      else toastErrorText(t.settings.persistDenied);
    } catch {
      toastErrorText(t.settings.persistDenied);
    }
  };

  const percent = usage ? Math.min(100, (usage.used / usage.total) * 100) : 0;

  return (
    <section>
      <SectionLabel>{t.settings.storage}</SectionLabel>
      <p className="mt-3 text-sm text-muted">{t.settings.storageHint}</p>
      <div className="mt-4">
        {usage ? (
          <>
            <div
              role="meter"
              aria-label={t.settings.usageBar}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percent)}
              className="h-1.5 w-full bg-line"
            >
              <div className="h-full bg-highlight" style={{ width: `${Math.max(percent, 0.5)}%` }} />
            </div>
            <p className="mt-2 text-sm">{t.settings.usage(formatBytes(usage.used), formatBytes(usage.total))}</p>
          </>
        ) : (
          <p className="text-sm text-muted">{t.settings.usageUnknown}</p>
        )}
        {hasStorage && (
          <Button variant="ghost" className="mt-1 -ml-3" onClick={() => void refresh()}>
            {t.settings.refresh}
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4 border-t border-line pt-5">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-sm font-medium">{t.settings.persistTitle}</p>
          <p className="mt-0.5 text-xs text-muted">{t.settings.persistHint}</p>
          {canPersist && persisted !== null && (
            <p className="mt-2 text-xs">{persisted ? t.settings.persistOn : t.settings.persistOff}</p>
          )}
          {!canPersist && <p className="mt-2 text-xs">{t.settings.persistUnsupported}</p>}
        </div>
        {canPersist && !persisted && <Button onClick={() => void requestPersist()}>{t.settings.persistRequest}</Button>}
      </div>
    </section>
  );
}
