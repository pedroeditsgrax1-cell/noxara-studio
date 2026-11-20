// Si un modelo está guardado en este navegador. `undefined` mientras se comprueba.
import { useCallback, useEffect, useState } from 'react';
import { storedModel, type StoredModel } from '../../ai/model-store';
import type { ModelInfo } from '../../ai/models';

export function useStoredModel(info: ModelInfo): [StoredModel | null | undefined, () => void, (model: StoredModel | null) => void] {
  const [model, setModel] = useState<StoredModel | null | undefined>(undefined);
  const refresh = useCallback(() => {
    void storedModel(info)
      .then(setModel)
      .catch(() => setModel(null));
  }, [info]);
  useEffect(() => {
    let current = true;
    void storedModel(info)
      .then((found) => current && setModel(found))
      .catch(() => current && setModel(null));
    return () => {
      current = false;
    };
  }, [info]);
  return [model, refresh, setModel];
}

/** Segundos desde un momento, actualizados cada segundo (para «Lleva N s»). */
export function useElapsed(since: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, Math.round((now - since) / 1000));
}
