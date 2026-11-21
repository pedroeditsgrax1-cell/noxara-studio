// Preferencias del asistente y cola del buzón (mejora, bloque 8): entradas del almacén `settings`.
// Son de la app, no de ningún proyecto: no viajan en el .noxara ni tocan el esquema del documento.
import { parseQueue, QUEUE_MAX, type FeedbackEntry } from '../core/feedback';
import { runTx } from './db';

export const TIPS_KEY = 'assistantTips';
export const QUEUE_KEY = 'feedbackQueue';

export interface TipPrefs {
  enabled: boolean;
  dismissed: string[];
}

export const DEFAULT_TIP_PREFS: TipPrefs = { enabled: true, dismissed: [] };

export function parseTipPrefs(value: unknown): TipPrefs {
  if (typeof value !== 'object' || value === null) return DEFAULT_TIP_PREFS;
  const raw = value as Partial<TipPrefs>;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    dismissed: Array.isArray(raw.dismissed) ? raw.dismissed.filter((id): id is string => typeof id === 'string').slice(0, 200) : [],
  };
}

export async function loadTipPrefs(): Promise<TipPrefs> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(TIPS_KEY));
  return parseTipPrefs(record?.value);
}

export async function saveTipPrefs(prefs: TipPrefs): Promise<void> {
  await runTx(['settings'], 'readwrite', (tx) => tx.objectStore('settings').put({ key: TIPS_KEY, value: prefs }));
}

export async function loadQueue(): Promise<FeedbackEntry[]> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(QUEUE_KEY));
  return parseQueue(record?.value);
}

/** Añade un mensaje a la cola. Devuelve `false` si ya está llena. */
export async function enqueue(entry: FeedbackEntry): Promise<boolean> {
  return runTx(['settings'], 'readwrite', async (tx) => {
    const store = tx.objectStore('settings');
    const queue = parseQueue((await store.get(QUEUE_KEY))?.value);
    if (queue.some((item) => item.id === entry.id)) return true;
    if (queue.length >= QUEUE_MAX) return false;
    await store.put({ key: QUEUE_KEY, value: [...queue, entry] });
    return true;
  });
}

/** Quita de la cola un mensaje ya enviado. Devuelve cuántos quedan. */
export async function dequeue(id: string): Promise<number> {
  return runTx(['settings'], 'readwrite', async (tx) => {
    const store = tx.objectStore('settings');
    const queue = parseQueue((await store.get(QUEUE_KEY))?.value).filter((item) => item.id !== id);
    await store.put({ key: QUEUE_KEY, value: queue });
    return queue.length;
  });
}
