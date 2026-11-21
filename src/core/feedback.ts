// Buzón de quejas y sugerencias (mejora, bloque 8). Puro: validar, armar el cuerpo del envío al
// formulario de Google de la persona autora, límites contra el abuso y la cola sin conexión.
// Solo se envía lo que la persona ve en el formulario: tipo, mensaje, correo opcional y la línea
// con la versión de la app y el navegador.

export const FEEDBACK_KINDS = ['queja', 'sugerencia', 'error', 'felicitacion', 'otro'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** Valores exactos que acepta el formulario (sin acento en «Felicitacion»). */
export const FEEDBACK_VALUES: Record<FeedbackKind, string> = {
  queja: 'Queja',
  sugerencia: 'Sugerencia',
  error: 'Error',
  felicitacion: 'Felicitacion',
  otro: 'Otro',
};

/** Campos del formulario de Google. */
export const FEEDBACK_FIELDS = {
  kind: 'entry.1616974376',
  message: 'entry.1295294985',
  email: 'entry.1564965582',
  info: 'entry.2138621961',
} as const;

export const MESSAGE_MAX = 2000;
export const EMAIL_MAX = 254;
/** Entre un envío y el siguiente. */
export const COOLDOWN_MS = 60_000;
/** Mensajes guardados como mucho a la espera de conexión. */
export const QUEUE_MAX = 20;

export interface FeedbackInput {
  kind: FeedbackKind;
  message: string;
  email: string;
}

export interface FeedbackEntry extends FeedbackInput {
  id: string;
  /** Versión de la app y navegador, tal como se mostró. */
  info: string;
  createdAt: number;
}

export type FeedbackProblem = 'message-empty' | 'message-long' | 'email-invalid' | 'email-long' | 'cooldown' | 'queue-full';

export function isFeedbackKind(value: unknown): value is FeedbackKind {
  return typeof value === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(value);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Primer problema del formulario, o `null` si se puede enviar. */
export function validateFeedback(input: FeedbackInput): FeedbackProblem | null {
  const message = input.message.trim();
  if (message.length === 0) return 'message-empty';
  if (message.length > MESSAGE_MAX) return 'message-long';
  const email = input.email.trim();
  if (email.length > EMAIL_MAX) return 'email-long';
  if (email.length > 0 && !EMAIL.test(email)) return 'email-invalid';
  return null;
}

/** Cuerpo `application/x-www-form-urlencoded` con los cuatro campos, en este orden. */
export function feedbackBody(entry: Pick<FeedbackEntry, 'kind' | 'message' | 'email' | 'info'>): string {
  const params = new URLSearchParams();
  params.append(FEEDBACK_FIELDS.kind, FEEDBACK_VALUES[entry.kind]);
  params.append(FEEDBACK_FIELDS.message, entry.message.trim());
  params.append(FEEDBACK_FIELDS.email, entry.email.trim());
  params.append(FEEDBACK_FIELDS.info, entry.info);
  return params.toString();
}

/** Milisegundos que faltan para poder enviar otro (0 = ya se puede). */
export function cooldownLeft(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null || !Number.isFinite(lastSentAt)) return 0;
  const left = lastSentAt + COOLDOWN_MS - now;
  // Un reloj que va hacia atrás no bloquea para siempre.
  return left > COOLDOWN_MS ? 0 : Math.max(0, left);
}

export type AppMode = 'web' | 'installed' | 'desktop';

/** Navegador y sistema a partir del agente de usuario (nombre y versión principal). */
export function describeBrowser(userAgent: string, brave = false): { browser: string; os: string } {
  const version = (pattern: RegExp) => pattern.exec(userAgent)?.[1] ?? '';
  let browser = 'Navegador desconocido';
  if (/Electron\//.test(userAgent)) browser = `Electron ${version(/Electron\/(\d+)/)}`;
  else if (/Edg(?:A|iOS)?\//.test(userAgent)) browser = `Edge ${version(/Edg(?:A|iOS)?\/(\d+)/)}`;
  else if (/OPR\//.test(userAgent)) browser = `Opera ${version(/OPR\/(\d+)/)}`;
  else if (/SamsungBrowser\//.test(userAgent)) browser = `Samsung Internet ${version(/SamsungBrowser\/(\d+)/)}`;
  else if (/Firefox\/|FxiOS\//.test(userAgent)) browser = `Firefox ${version(/(?:Firefox|FxiOS)\/(\d+)/)}`;
  else if (/CriOS\//.test(userAgent)) browser = `Chrome ${version(/CriOS\/(\d+)/)}`;
  else if (/Chrome\//.test(userAgent)) browser = `${brave ? 'Brave' : 'Chrome'} ${version(/Chrome\/(\d+)/)}`;
  else if (/Safari\//.test(userAgent)) browser = `Safari ${version(/Version\/(\d+(?:\.\d+)?)/)}`;
  let os = 'sistema desconocido';
  if (/Windows NT/.test(userAgent)) os = 'Windows';
  else if (/Android/.test(userAgent)) os = `Android ${version(/Android (\d+)/)}`.trim();
  else if (/iPhone|iPad|iPod/.test(userAgent)) os = /iPad/.test(userAgent) ? 'iPadOS' : 'iOS';
  else if (/CrOS/.test(userAgent)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(userAgent)) os = 'macOS';
  else if (/Linux/.test(userAgent)) os = 'Linux';
  return { browser: browser.trim(), os };
}

/** Línea que se añade al mensaje y se muestra antes de enviar. */
export function deviceLine(version: string, mode: string, userAgent: string, brave = false): string {
  const { browser, os } = describeBrowser(userAgent, brave);
  return `NOXARA STUDIO ${version} (${mode}) · ${browser} · ${os}`;
}

/** Lee la cola guardada sin fiarse de su forma. */
export function parseQueue(value: unknown): FeedbackEntry[] {
  if (!Array.isArray(value)) return [];
  const out: FeedbackEntry[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const entry = raw as Partial<FeedbackEntry>;
    if (typeof entry.id !== 'string' || !isFeedbackKind(entry.kind)) continue;
    if (typeof entry.message !== 'string' || typeof entry.email !== 'string' || typeof entry.info !== 'string') continue;
    if (validateFeedback({ kind: entry.kind, message: entry.message, email: entry.email })) continue;
    out.push({
      id: entry.id,
      kind: entry.kind,
      message: entry.message,
      email: entry.email,
      info: entry.info.slice(0, 300),
      createdAt: typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt) ? entry.createdAt : 0,
    });
  }
  return out.slice(0, QUEUE_MAX);
}
