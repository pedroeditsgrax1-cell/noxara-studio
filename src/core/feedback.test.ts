// Mejora, bloque 8: buzón de quejas y sugerencias (puro).
import { describe, expect, it } from 'vitest';
import {
  COOLDOWN_MS,
  cooldownLeft,
  describeBrowser,
  deviceLine,
  FEEDBACK_FIELDS,
  FEEDBACK_KINDS,
  FEEDBACK_VALUES,
  feedbackBody,
  MESSAGE_MAX,
  parseQueue,
  QUEUE_MAX,
  validateFeedback,
} from './feedback';

describe('formulario', () => {
  it('los cinco tipos con el valor exacto del formulario («Felicitacion» sin acento)', () => {
    expect(FEEDBACK_KINDS.map((kind) => FEEDBACK_VALUES[kind])).toEqual(['Queja', 'Sugerencia', 'Error', 'Felicitacion', 'Otro']);
  });

  it('cuerpo con los cuatro campos, en su orden y bien codificado', () => {
    const body = feedbackBody({ kind: 'felicitacion', message: '  ¡Me encanta! & más = 100 %  ', email: ' ana@ejemplo.mx ', info: 'NOXARA STUDIO 0.1.0 (web) · Chrome 142 · Windows' });
    const params = new URLSearchParams(body);
    expect([...params.keys()]).toEqual([FEEDBACK_FIELDS.kind, FEEDBACK_FIELDS.message, FEEDBACK_FIELDS.email, FEEDBACK_FIELDS.info]);
    expect([...params.keys()]).toEqual(['entry.1616974376', 'entry.1295294985', 'entry.1564965582', 'entry.2138621961']);
    expect(params.get('entry.1616974376')).toBe('Felicitacion');
    expect(params.get('entry.1295294985')).toBe('¡Me encanta! & más = 100 %');
    expect(params.get('entry.1564965582')).toBe('ana@ejemplo.mx');
    expect(params.get('entry.2138621961')).toBe('NOXARA STUDIO 0.1.0 (web) · Chrome 142 · Windows');
    expect(body.startsWith('entry.1616974376=Felicitacion&entry.1295294985=')).toBe(true);
  });

  it('valida: mensaje obligatorio y con límite, correo opcional pero válido', () => {
    expect(validateFeedback({ kind: 'queja', message: '   ', email: '' })).toBe('message-empty');
    expect(validateFeedback({ kind: 'queja', message: 'x'.repeat(MESSAGE_MAX + 1), email: '' })).toBe('message-long');
    expect(validateFeedback({ kind: 'queja', message: 'x'.repeat(MESSAGE_MAX), email: '' })).toBeNull();
    expect(validateFeedback({ kind: 'error', message: 'Falla', email: 'no-es-correo' })).toBe('email-invalid');
    expect(validateFeedback({ kind: 'error', message: 'Falla', email: `${'a'.repeat(250)}@b.mx` })).toBe('email-long');
    expect(validateFeedback({ kind: 'otro', message: 'Hola', email: '  ' })).toBeNull();
    expect(validateFeedback({ kind: 'otro', message: 'Hola', email: 'ana@ejemplo.com.mx' })).toBeNull();
  });

  it('pausa entre envíos', () => {
    expect(cooldownLeft(null, 1000)).toBe(0);
    expect(cooldownLeft(1000, 1000)).toBe(COOLDOWN_MS);
    expect(cooldownLeft(1000, 1000 + COOLDOWN_MS)).toBe(0);
    expect(cooldownLeft(1000, 31_000)).toBe(COOLDOWN_MS - 30_000);
    // Reloj hacia atrás: no bloquea para siempre.
    expect(cooldownLeft(10_000_000, 0)).toBe(0);
  });
});

describe('navegador y sistema', () => {
  const ua = {
    chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    electron: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) noxara-studio-escritorio/1.0.0 Chrome/140.0.0.0 Electron/45.4.1 Safari/537.36',
  };

  it('reconoce los navegadores y sistemas comunes', () => {
    expect(describeBrowser(ua.chrome)).toEqual({ browser: 'Chrome 142', os: 'Windows' });
    expect(describeBrowser(ua.chrome, true)).toEqual({ browser: 'Brave 142', os: 'Windows' });
    expect(describeBrowser(ua.edge)).toEqual({ browser: 'Edge 142', os: 'Windows' });
    expect(describeBrowser(ua.firefox)).toEqual({ browser: 'Firefox 160', os: 'Windows' });
    expect(describeBrowser(ua.iphone)).toEqual({ browser: 'Safari 18.0', os: 'iOS' });
    expect(describeBrowser(ua.android)).toEqual({ browser: 'Chrome 142', os: 'Android 14' });
    expect(describeBrowser(ua.mac)).toEqual({ browser: 'Safari 18.1', os: 'macOS' });
    expect(describeBrowser(ua.electron)).toEqual({ browser: 'Electron 45', os: 'Windows' });
    expect(describeBrowser('')).toEqual({ browser: 'Navegador desconocido', os: 'sistema desconocido' });
  });

  it('la línea que se muestra y se envía', () => {
    expect(deviceLine('0.1.0', 'web', ua.firefox)).toBe('NOXARA STUDIO 0.1.0 (web) · Firefox 160 · Windows');
  });
});

describe('cola sin conexión', () => {
  it('lee solo entradas válidas y con límite', () => {
    const good = { id: 'a', kind: 'queja', message: 'Hola', email: '', info: 'x', createdAt: 1 };
    expect(parseQueue(null)).toEqual([]);
    expect(parseQueue([good, { ...good, id: 2 }, { ...good, kind: 'spam' }, { ...good, message: '' }, 'basura'])).toEqual([good]);
    expect(parseQueue(Array.from({ length: 40 }, (_, i) => ({ ...good, id: `n${i}` })))).toHaveLength(QUEUE_MAX);
  });
});
