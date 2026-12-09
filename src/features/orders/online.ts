// Pedidos en línea (versión 1.2.3): lee la página de Tally de la persona a través de /api/tally,
// avisa cuántos llegaron nuevos y los pasa a «mis pedidos» o sus imágenes a la Biblioteca.
import { create } from 'zustand';
import { newId } from '../../core/ids';
import { emptyOrder } from '../../core/orders/model';
import { countNew, onlineNotes, parseTally, type OnlineOrder, type TallyPage } from '../../core/orders/tally';
import { mutate } from '../../state/data';
import { addAssets } from '../../storage/assets';
import { DEFAULT_TALLY_FORM, loadTallyLink, saveTallyLink, type TallyLink } from '../../storage/orders';
import { prepareAsset } from '../library/prepare';
import { gateOpen } from './gate';
import { storeOrder } from './state';

/** En la web y en Android la función está en el mismo sitio; la app de PC la busca en Vercel. */
const API = typeof location !== 'undefined' && location.protocol.startsWith('http') ? '/api/tally' : 'https://noxara-studio.vercel.app/api/tally';
/** Cada cuánto se revisa si hay pedidos nuevos mientras la app está abierta. */
const CHECK_EVERY_MS = 5 * 60 * 1000;
const MAX_PAGES = 10;

export type OnlineError = 'llave' | 'red' | 'tally';

interface OnlineState {
  link: TallyLink | null;
  status: 'idle' | 'loading' | 'ready';
  orders: OnlineOrder[];
  error: OnlineError | null;
  newCount: number;
  checkedAt: number;
}

export const useOnline = create<OnlineState>(() => ({ link: null, status: 'idle', orders: [], error: null, newCount: 0, checkedAt: 0 }));

class OnlineFailure extends Error {
  constructor(readonly kind: OnlineError) {
    super(kind);
  }
}

async function fetchPage(link: Pick<TallyLink, 'formId' | 'apiKey'>, page: number): Promise<TallyPage> {
  let response: Response;
  try {
    response = await fetch(`${API}?form=${encodeURIComponent(link.formId)}&page=${page}`, { headers: { 'x-tally-key': link.apiKey } });
  } catch {
    throw new OnlineFailure('red');
  }
  if (response.status === 401 || response.status === 403) throw new OnlineFailure('llave');
  if (!response.ok) throw new OnlineFailure('tally');
  return (await response.json()) as TallyPage;
}

async function fetchAll(link: Pick<TallyLink, 'formId' | 'apiKey'>): Promise<OnlineOrder[]> {
  const pages: TallyPage[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await fetchPage(link, page);
    pages.push(result);
    if (!result.hasMore) break;
  }
  return parseTally({ questions: pages[0]?.questions ?? [], submissions: pages.flatMap((page) => page.submissions ?? []) });
}

/** Revisa la página (si hay conexión guardada). `quiet`: sin cambiar a «cargando». */
export async function refreshOnline(quiet = false): Promise<void> {
  // Versión 1.2.4: sin la cuenta de Google ni la clave, no se lee nada (ni el numerito).
  if (!gateOpen()) return;
  const link = useOnline.getState().link ?? (await loadTallyLink().catch(() => null));
  if (!link) {
    useOnline.setState({ link: null, status: 'ready', orders: [], newCount: 0 });
    return;
  }
  if (!quiet) useOnline.setState({ link, status: 'loading', error: null });
  try {
    const orders = await fetchAll(link);
    useOnline.setState({ link, status: 'ready', orders, error: null, newCount: countNew(orders, link.lastSeenAt), checkedAt: Date.now() });
  } catch (error) {
    useOnline.setState({ link, status: 'ready', error: error instanceof OnlineFailure ? error.kind : 'red' });
  }
}

/** Prueba la llave y, si sirve, la guarda en la cuenta. Devuelve el error, o null si conectó. */
export async function connectOnline(apiKey: string, formId = DEFAULT_TALLY_FORM): Promise<OnlineError | null> {
  const link: TallyLink = { apiKey: apiKey.trim(), formId: formId.trim() || DEFAULT_TALLY_FORM, lastSeenAt: 0 };
  try {
    const orders = await fetchAll(link);
    await saveTallyLink(link);
    useOnline.setState({ link, status: 'ready', orders, error: null, newCount: countNew(orders, 0), checkedAt: Date.now() });
    return null;
  } catch (error) {
    return error instanceof OnlineFailure ? error.kind : 'red';
  }
}

export async function disconnectOnline(): Promise<void> {
  await saveTallyLink(null);
  useOnline.setState({ link: null, orders: [], newCount: 0, error: null });
}

/** Marca todo como visto: se quita el numerito. */
export async function markOnlineSeen(): Promise<void> {
  const { link, orders } = useOnline.getState();
  if (!link) return;
  const latest = Math.max(link.lastSeenAt, ...orders.map((order) => order.submittedAt));
  if (latest === link.lastSeenAt) return;
  const next = { ...link, lastSeenAt: latest };
  await saveTallyLink(next);
  useOnline.setState({ link: next, newCount: 0 });
}

/** Revisión en segundo plano: al abrir la app y cada 5 minutos (solo si hay conexión). */
let timer: ReturnType<typeof setInterval> | null = null;
export function startOnlineWatch(): void {
  if (timer) return;
  void refreshOnline(true);
  timer = setInterval(() => {
    if (useOnline.getState().link && document.visibilityState === 'visible') void refreshOnline(true);
  }, CHECK_EVERY_MS);
}

/** Baja una imagen del pedido (a través de la función, porque Tally no deja leerla directo). */
async function downloadImage(url: string, name: string): Promise<File> {
  const link = useOnline.getState().link;
  if (!link) throw new OnlineFailure('llave');
  const response = await fetch(`${API}?file=${encodeURIComponent(url)}`, { headers: { 'x-tally-key': link.apiKey } });
  if (!response.ok) throw new OnlineFailure(response.status === 401 ? 'llave' : 'tally');
  const blob = await response.blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

/** Versión 1.2.4: una imagen del pedido, guardada en la Biblioteca (para ponerla en el diseño). */
export async function imageAsAsset(url: string, name: string) {
  const record = await prepareAsset(await downloadImage(url, name));
  record.name = name;
  await mutate(() => addAssets([record]));
  return record;
}

/** Guarda las imágenes del pedido en la Biblioteca, con el nombre del cliente. */
export async function saveOnlineImages(order: OnlineOrder): Promise<number> {
  let saved = 0;
  for (const [index, image] of order.images.entries()) {
    const file = await downloadImage(image.url, image.name);
    const record = await prepareAsset(file);
    record.name = `${order.name || 'Pedido'} ${order.images.length > 1 ? index + 1 : ''}`.trim();
    await mutate(() => addAssets([record]));
    saved++;
  }
  return saved;
}

/** Crea un pedido de Noxara con los datos del de la página (los diseños se agregan después). */
export async function toLocalOrder(order: OnlineOrder): Promise<void> {
  const now = Date.now();
  await storeOrder({
    ...emptyOrder(newId(), now),
    client: order.name,
    contact: order.whatsapp || order.email,
    notes: onlineNotes(order),
    onlineId: order.id,
  });
}
