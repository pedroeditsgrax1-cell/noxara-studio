// Mejora, bloque 8: envío del buzón con la petición simulada (nunca sale nada de verdad), cola sin
// conexión y que el service worker no se meta con la petición.
import { APP_VERSION } from '../core/app-info';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import template from '../pwa/sw-plantilla.js?raw';
import { serviceWorkerSource } from '../pwa/precache';
import { COOLDOWN_MS } from '../core/feedback';
import { FEEDBACK_POST_URL } from '../config/links';
import { useAssistant } from '../state/assistant';
import { useToasts } from '../state/toasts';
import { loadQueue } from '../storage/assistant';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

let online = true;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;

beforeEach(() => {
  online = true;
  // Respuesta opaca, como la de un envío real con no-cors.
  fetchMock = vi.fn<Fetch>(async () => ({ type: 'opaque', ok: false, status: 0 }) as Response);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', {
    get onLine() {
      return online;
    },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  });
  useAssistant.setState({ pending: 0 });
  useToasts.setState({ toasts: [] });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function load() {
  return import('./send');
}

describe('enviar', () => {
  it('POST no-cors al formulario con los cuatro campos exactos', async () => {
    const { submitFeedback } = await load();
    const outcome = await submitFeedback({ kind: 'felicitacion', message: ' Gracias ', email: '' }, 1_000_000);
    expect(outcome).toEqual({ kind: 'sent' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(FEEDBACK_POST_URL);
    expect(url).toBe('https://docs.google.com/forms/d/e/1FAIpQLSdltkk8AE8VxzXTV6dvm6m-9Z2dDBxLj1C8BDwbZRXiaVfcVw/formResponse');
    expect(init.method).toBe('POST');
    expect(init.mode).toBe('no-cors');
    expect(init.credentials).toBe('omit');
    const params = new URLSearchParams(init.body as string);
    expect(Object.fromEntries(params)).toEqual({
      'entry.1616974376': 'Felicitacion',
      'entry.1295294985': 'Gracias',
      'entry.1564965582': '',
      'entry.2138621961': `NOXARA STUDIO ${APP_VERSION} (web) · Chrome 142 · Windows`,
    });
    expect(await loadQueue()).toEqual([]);
  });

  it('no envía si el formulario tiene un problema ni antes de la pausa', async () => {
    const { submitFeedback } = await load();
    expect(await submitFeedback({ kind: 'queja', message: '', email: '' }, 0)).toEqual({ kind: 'problem', problem: 'message-empty' });
    expect(await submitFeedback({ kind: 'queja', message: 'Hola', email: 'mal' }, 0)).toEqual({ kind: 'problem', problem: 'email-invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await submitFeedback({ kind: 'queja', message: 'Uno', email: '' }, 5_000_000)).kind).toBe('sent');
    expect(await submitFeedback({ kind: 'queja', message: 'Dos', email: '' }, 5_000_000 + 10_000)).toEqual({ kind: 'problem', problem: 'cooldown' });
    expect((await submitFeedback({ kind: 'queja', message: 'Tres', email: '' }, 5_000_000 + COOLDOWN_MS)).kind).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sin conexión se guarda sin intentar enviar, y se envía al volver', async () => {
    const { submitFeedback, flushFeedbackQueue } = await load();
    online = false;
    expect(await submitFeedback({ kind: 'error', message: 'No exporta', email: 'ana@ejemplo.mx' }, 9_000_000)).toEqual({ kind: 'queued', reason: 'offline' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAssistant.getState().pending).toBe(1);
    const [entry] = await loadQueue();
    expect(entry).toMatchObject({ kind: 'error', message: 'No exporta', email: 'ana@ejemplo.mx' });
    // Sigue sin conexión: no sale nada.
    expect(await flushFeedbackQueue()).toBe(0);
    online = true;
    expect(await flushFeedbackQueue()).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new URLSearchParams(fetchMock.mock.calls[0]![1].body as string).get('entry.1616974376')).toBe('Error');
    expect(await loadQueue()).toEqual([]);
    expect(useAssistant.getState().pending).toBe(0);
    expect(useToasts.getState().toasts.at(-1)?.message).toBe('Se envió tu mensaje pendiente del buzón.');
  });

  it('si la petición falla, se guarda; al reintentar con red, sale', async () => {
    const { submitFeedback, flushFeedbackQueue } = await load();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await submitFeedback({ kind: 'sugerencia', message: 'Más plantillas', email: '' }, 20_000_000)).toEqual({ kind: 'queued', reason: 'failed' });
    expect((await loadQueue()).length).toBe(1);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await flushFeedbackQueue()).toBe(0);
    expect((await loadQueue()).length).toBe(1);
    expect(await flushFeedbackQueue()).toBe(1);
    expect(await loadQueue()).toEqual([]);
  });

  it('la cola tiene límite', async () => {
    const { submitFeedback } = await load();
    online = false;
    let last = null;
    for (let i = 0; i < 21; i += 1) last = await submitFeedback({ kind: 'otro', message: `Mensaje ${i}`, email: '' }, 30_000_000 + i * COOLDOWN_MS);
    expect(last).toEqual({ kind: 'problem', problem: 'queue-full' });
    expect((await loadQueue()).length).toBe(20);
  });
});

describe('service worker', () => {
  it('no responde ni guarda el POST al formulario (otro origen)', () => {
    const source = serviceWorkerSource(template, { version: 'prueba', precache: ['/index.html'], known: [] });
    const listeners: Record<string, (event: unknown) => void> = {};
    const self = {
      location: { origin: 'https://noxara.example' },
      registration: { active: null },
      clients: { claim: async () => undefined },
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        listeners[type] = fn;
      },
      skipWaiting: async () => undefined,
    };
    const caches = { open: vi.fn(), match: vi.fn(), keys: vi.fn(), delete: vi.fn() };
    new Function('self', 'caches', 'fetch', source)(self, caches, vi.fn());
    const respondWith = vi.fn();
    const headers = new Headers({ 'Content-Type': 'application/x-www-form-urlencoded' });
    listeners.fetch?.({ request: { method: 'POST', url: FEEDBACK_POST_URL, headers, mode: 'no-cors' }, respondWith });
    listeners.fetch?.({ request: { method: 'GET', url: 'https://docs.google.com/forms/d/e/x/viewform', headers: new Headers(), mode: 'navigate' }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();
    expect(caches.open).not.toHaveBeenCalled();
    // Y lo propio sí lo atiende (para saber que el simulacro funciona).
    listeners.fetch?.({ request: { method: 'GET', url: 'https://noxara.example/proyectos', headers: new Headers(), mode: 'navigate' }, respondWith });
    expect(respondWith).toHaveBeenCalledTimes(1);
  });
});
