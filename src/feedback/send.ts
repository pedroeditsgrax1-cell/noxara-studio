// Envío del buzón (mejora, bloque 8) al formulario de Google de la persona autora, con cola sin
// conexión. El formulario no permite leer su respuesta desde otra web (`no-cors`: respuesta opaca),
// así que una petición que llega a salir cuenta como enviada; si no sale (sin red, cortada), el
// mensaje se guarda en este equipo y se envía solo al volver la conexión.
// El service worker no toca esta petición (es POST y de otro origen) y en la app de Windows sale
// como una petición normal del navegador.
import { APP_VERSION } from '../core/app-info';
import { cooldownLeft, deviceLine, feedbackBody, validateFeedback, type AppMode, type FeedbackEntry, type FeedbackInput, type FeedbackProblem } from '../core/feedback';
import { newId } from '../core/ids';
import { FEEDBACK_POST_URL, isDesktopApp } from '../config/links';
import { t } from '../i18n/es-MX';
import { useAssistant } from '../state/assistant';
import { toastSuccess } from '../state/toasts';
import { dequeue, enqueue, loadQueue } from '../storage/assistant';

/** Si la red no contesta en este tiempo, el mensaje se guarda para después. */
const SEND_TIMEOUT_MS = 20_000;
const LAST_SENT_KEY = 'noxara-buzon-ultimo';

export type SendOutcome = { kind: 'sent' } | { kind: 'queued'; reason: 'offline' | 'failed' } | { kind: 'problem'; problem: FeedbackProblem | 'storage' };

export function appMode(): AppMode {
  if (isDesktopApp()) return 'desktop';
  if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) return 'installed';
  return 'web';
}

/** La línea con la versión y el navegador, igual que se muestra en el formulario. */
export function currentDeviceLine(): string {
  const brave = typeof navigator !== 'undefined' && 'brave' in navigator;
  return deviceLine(APP_VERSION, t.asistente.modes[appMode()], typeof navigator === 'undefined' ? '' : navigator.userAgent, brave);
}

let lastSentMemory: number | null = null;

function lastSent(): number | null {
  try {
    const value = Number(localStorage.getItem(LAST_SENT_KEY));
    if (Number.isFinite(value) && value > 0) return Math.max(value, lastSentMemory ?? 0);
  } catch {
    // Sin localStorage se recuerda solo en esta visita.
  }
  return lastSentMemory;
}

function markSent(now: number): void {
  lastSentMemory = now;
  try {
    localStorage.setItem(LAST_SENT_KEY, String(now));
  } catch {
    // Igual que arriba.
  }
}

/** Segundos que faltan para poder enviar otro mensaje. */
export function cooldownSeconds(now = Date.now()): number {
  return Math.ceil(cooldownLeft(lastSent(), now) / 1000);
}

async function post(entry: FeedbackEntry): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    await fetch(FEEDBACK_POST_URL, {
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: feedbackBody(entry),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function online(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

async function refreshPending(): Promise<number> {
  try {
    const count = (await loadQueue()).length;
    useAssistant.setState({ pending: count });
    return count;
  } catch {
    return useAssistant.getState().pending;
  }
}

/** Envía (o guarda para después) un mensaje del formulario. */
export async function submitFeedback(input: FeedbackInput, now = Date.now()): Promise<SendOutcome> {
  const problem = validateFeedback(input);
  if (problem) return { kind: 'problem', problem };
  if (cooldownLeft(lastSent(), now) > 0) return { kind: 'problem', problem: 'cooldown' };
  const entry: FeedbackEntry = {
    id: newId(12),
    kind: input.kind,
    message: input.message.trim(),
    email: input.email.trim(),
    info: currentDeviceLine(),
    createdAt: now,
  };
  const keep = async (reason: 'offline' | 'failed'): Promise<SendOutcome> => {
    try {
      if (!(await enqueue(entry))) return { kind: 'problem', problem: 'queue-full' };
    } catch {
      return { kind: 'problem', problem: 'storage' };
    }
    markSent(now);
    await refreshPending();
    return { kind: 'queued', reason };
  };
  if (!online()) return keep('offline');
  try {
    await post(entry);
  } catch {
    return keep('failed');
  }
  markSent(now);
  return { kind: 'sent' };
}

let flushing: Promise<number> | null = null;

/** Envía lo que quedó en la cola. Devuelve cuántos salieron. */
export function flushFeedbackQueue(): Promise<number> {
  flushing ??= (async () => {
    let sent = 0;
    try {
      const queue = await loadQueue();
      for (const entry of queue) {
        if (!online()) break;
        try {
          await post(entry);
        } catch {
          break;
        }
        await dequeue(entry.id);
        sent += 1;
      }
    } catch {
      // Sin IndexedDB no hay cola que enviar.
    }
    await refreshPending();
    if (sent > 0) toastSuccess(t.asistente.flushed(sent));
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Al abrir la app y cada vez que vuelve la conexión se intenta vaciar la cola. */
export function startFeedbackSync(): () => void {
  const flush = () => void flushFeedbackQueue();
  window.addEventListener('online', flush);
  void refreshPending().then((count) => {
    if (count > 0 && online()) flush();
  });
  return () => window.removeEventListener('online', flush);
}
