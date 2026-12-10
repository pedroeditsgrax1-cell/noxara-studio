// Pedidos en línea (versión 1.2.3): convierte las respuestas de la página de Tally de la persona
// en pedidos que Noxara entiende. Se guía por el tipo y el texto de cada pregunta (no por su id),
// así sigue funcionando aunque la página cambie un poco. Puro.

export interface TallyQuestion {
  id: string;
  type: string;
  title?: string | null;
  label?: string | null;
}

export interface TallyFile {
  id?: string;
  name?: string;
  url?: string;
  mimeType?: string;
}

export interface TallySubmission {
  id: string;
  submittedAt: string;
  isCompleted?: boolean;
  responses: { questionId: string; answer: unknown }[];
}

export interface TallyPage {
  questions?: TallyQuestion[];
  submissions?: TallySubmission[];
  hasMore?: boolean;
}

export type OnlineKind = 'pedido' | 'pregunta' | 'cambio' | 'especial' | 'otro';

export interface OnlineImage {
  name: string;
  url: string;
}

export interface OnlineOrder {
  id: string;
  submittedAt: number;
  kind: OnlineKind;
  /** Lo que eligió en «¿Qué quieres hacer?». */
  choice: string;
  name: string;
  email: string;
  whatsapp: string;
  group: string;
  shift: string;
  quantity: number | null;
  /** Lo que escribió (pedido, pregunta, cambio…). */
  details: string[];
  /** Fecha de entrega o de recoger (AAAA-MM-DD). */
  date: string;
  time: string;
  images: OnlineImage[];
}

const norm = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

function text(answer: unknown): string {
  if (answer === null || answer === undefined) return '';
  if (Array.isArray(answer)) return answer.map(text).filter(Boolean).join(', ');
  if (typeof answer === 'object') return '';
  return String(answer).trim();
}

/** Qué tipo de mensaje es, según la opción elegida. */
export function kindOf(choice: string): OnlineKind {
  const value = norm(choice);
  if (/pregunt|duda/.test(value)) return 'pregunta';
  if (/cambi|reprogram|otro dia|entrega/.test(value) && !/pedido de pines/.test(value)) return 'cambio';
  if (/especial|no esta/.test(value)) return 'especial';
  if (/pedido|comprar|pin/.test(value)) return 'pedido';
  return 'otro';
}

function files(answer: unknown): OnlineImage[] {
  if (!Array.isArray(answer)) return [];
  return answer.flatMap((entry) => {
    const file = entry as TallyFile;
    return typeof file?.url === 'string' && /^https:\/\//.test(file.url) ? [{ name: file.name ?? 'imagen', url: file.url }] : [];
  });
}

export function parseTally(page: TallyPage): OnlineOrder[] {
  const questions = new Map((page.questions ?? []).map((question) => [question.id, question]));
  return (page.submissions ?? [])
    .filter((submission) => submission.isCompleted !== false)
    .map((submission) => {
      const order: OnlineOrder = {
        id: submission.id,
        submittedAt: Date.parse(submission.submittedAt) || 0,
        kind: 'otro',
        choice: '',
        name: '',
        email: '',
        whatsapp: '',
        group: '',
        shift: '',
        quantity: null,
        details: [],
        date: '',
        time: '',
        images: [],
      };
      for (const response of submission.responses) {
        const question = questions.get(response.questionId);
        const type = question?.type ?? '';
        const label = norm(question?.label ?? question?.title ?? '');
        const value = text(response.answer);
        if (type === 'FILE_UPLOAD') order.images.push(...files(response.answer));
        else if (type === 'INPUT_EMAIL') order.email = value;
        else if (type === 'INPUT_PHONE_NUMBER' || /whats|telefono|celular/.test(label)) order.whatsapp = value;
        else if (type === 'INPUT_NUMBER' || /cuantos/.test(label)) {
          const count = Number(response.answer);
          if (Number.isFinite(count) && count > 0) order.quantity = Math.round(count);
        } else if (type === 'INPUT_DATE') order.date = value;
        else if (/que quieres hacer|por que estas/.test(label)) order.choice = value;
        else if (/nombre/.test(label)) order.name = value;
        else if (/grupo/.test(label)) order.group = value;
        else if (/turno/.test(label)) order.shift = value.replace(/^[^\p{L}]+/u, '');
        else if (/hora/.test(label)) order.time = value;
        else if (value) order.details.push(value);
      }
      order.kind = kindOf(order.choice || (order.images.length > 0 || order.quantity ? 'pedido' : ''));
      return order;
    })
    .sort((a, b) => b.submittedAt - a.submittedAt);
}

/** Cuántos llegaron después de la última vez que se vio la lista. */
export function countNew(orders: readonly OnlineOrder[], lastSeenAt: number): number {
  return orders.filter((order) => order.submittedAt > lastSeenAt).length;
}

/** Las notas para el pedido de Noxara que se crea desde uno en línea. */
export function onlineNotes(order: OnlineOrder): string {
  const parts = [
    ...order.details,
    order.group || order.shift ? `Grupo ${[order.group, order.shift].filter(Boolean).join(', ')}` : '',
    order.date ? `Entrega: ${order.date}${order.time ? ` ${order.time}` : ''}` : '',
    order.quantity ? `Pidió ${order.quantity}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

/**
 * El código de la página de Tally: acepta el código solo («abc123») o el link completo
 * («https://tally.so/r/abc123», «tally.so/forms/abc123/edit»…). Devuelve '' si no se reconoce.
 */
export function formIdFrom(input: string): string {
  const value = input.trim();
  const fromLink = /tally\.so\/(?:r|forms|embed)\/([A-Za-z0-9]+)/i.exec(value);
  const id = fromLink ? fromLink[1] ?? '' : value;
  return /^[A-Za-z0-9]{3,16}$/.test(id) ? id : '';
}
