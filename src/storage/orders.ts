// Pedidos y ajustes del negocio (versión 1.2.3). Los pedidos van en su propio almacén; los
// precios, costos y diseños de stock, en «settings» con la llave «negocio».
import type { Order } from '../core/orders/model';
import { cleanPacks, DEFAULT_COSTS, type CostSettings, type PricePack } from '../core/orders/pricing';
import { PRODUCTS, type ProductId } from '../core/orders/products';
import type { DesignRef } from '../core/orders/sheets';
import { isLock, type OrdersLock } from '../core/orders/lock';
import { runTx } from './db';

export async function listOrders(): Promise<Order[]> {
  const all = await runTx(['orders'], 'readonly', (tx) => tx.objectStore('orders').getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getOrder(id: string): Promise<Order | undefined> {
  return runTx(['orders'], 'readonly', (tx) => tx.objectStore('orders').get(id));
}

export async function saveOrder(order: Order): Promise<void> {
  await runTx(['orders'], 'readwrite', (tx) => tx.objectStore('orders').put(order));
}

export async function deleteOrder(id: string): Promise<void> {
  await runTx(['orders'], 'readwrite', (tx) => tx.objectStore('orders').delete(id));
}

/** Precio y costo extra de cada producto que la persona ajustó. */
export interface ProductPrices {
  price: number;
  extraCost: number;
  /** Precios por paquete (5 por $90…). Si hay, se usan en vez del mayoreo. */
  packs?: PricePack[];
}

export interface BusinessSettings {
  costs: CostSettings;
  products: Record<ProductId, ProductPrices>;
  /** Diseños para rellenar huecos, por producto. */
  stock: Partial<Record<ProductId, DesignRef[]>>;
  /** Última copia de seguridad (ms) o null si nunca. */
  lastBackupAt: number | null;
}

const KEY = 'negocio';

export function defaultBusiness(): BusinessSettings {
  return {
    costs: { ...DEFAULT_COSTS },
    products: Object.fromEntries(PRODUCTS.map((product) => [product.id, { price: product.price, extraCost: product.extraCost }])) as Record<ProductId, ProductPrices>,
    stock: {},
    lastBackupAt: null,
  };
}

const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback);

/** Lee los ajustes con cuidado: lo que falte o venga mal, con su valor de siempre. */
export function parseBusiness(value: unknown): BusinessSettings {
  const base = defaultBusiness();
  if (typeof value !== 'object' || value === null) return base;
  const raw = value as Partial<BusinessSettings>;
  const costs = (raw.costs ?? {}) as Partial<CostSettings>;
  const products = { ...base.products };
  for (const product of PRODUCTS) {
    const entry = (raw.products as Record<string, Partial<ProductPrices>> | undefined)?.[product.id];
    if (entry) {
      const packs = Array.isArray(entry.packs)
        ? cleanPacks(entry.packs.filter((pack): pack is PricePack => typeof pack === 'object' && pack !== null && typeof pack.pieces === 'number' && typeof pack.price === 'number'))
        : [];
      products[product.id] = { price: num(entry.price, product.price), extraCost: num(entry.extraCost, product.extraCost), ...(packs.length > 0 ? { packs } : {}) };
    }
  }
  const stock: BusinessSettings['stock'] = {};
  for (const product of PRODUCTS) {
    const list = (raw.stock as Record<string, unknown> | undefined)?.[product.id];
    if (Array.isArray(list)) {
      stock[product.id] = list.filter(
        (entry): entry is DesignRef => typeof entry === 'object' && entry !== null && typeof (entry as DesignRef).projectId === 'string' && typeof (entry as DesignRef).page === 'number',
      );
    }
  }
  return {
    costs: {
      sheetCost: num(costs.sheetCost, base.costs.sheetCost),
      inkPerSheet: num(costs.inkPerSheet, base.costs.inkPerSheet),
      marginPercent: num(costs.marginPercent, base.costs.marginPercent),
      wholesaleFrom: num(costs.wholesaleFrom, base.costs.wholesaleFrom),
      wholesaleDiscount: Math.min(90, num(costs.wholesaleDiscount, base.costs.wholesaleDiscount)),
    },
    products,
    stock,
    lastBackupAt: typeof raw.lastBackupAt === 'number' ? raw.lastBackupAt : null,
  };
}

export async function loadBusiness(): Promise<BusinessSettings> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(KEY));
  return parseBusiness(record?.value);
}

export async function saveBusiness(business: BusinessSettings): Promise<void> {
  await runTx(['settings'], 'readwrite', (tx) => tx.objectStore('settings').put({ key: KEY, value: business }));
}

/** Anota que se hizo una copia de seguridad ahora. */
export async function markBackupDone(now = Date.now()): Promise<void> {
  const business = await loadBusiness();
  await saveBusiness({ ...business, lastBackupAt: now });
}

/**
 * Versión 1.2.3: conexión con la página de pedidos (Tally). Va aparte de «negocio» para que la
 * llave nunca salga en la copia de seguridad: se queda en la cuenta de Noxara de este aparato.
 */
export interface TallyLink {
  formId: string;
  apiKey: string;
  /** Hasta cuándo (ms) ya se vieron los pedidos en línea. */
  lastSeenAt: number;
}

const TALLY_KEY = 'tally';
export const DEFAULT_TALLY_FORM = '1W9evW';

export async function loadTallyLink(): Promise<TallyLink | null> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(TALLY_KEY));
  const value = record?.value as Partial<TallyLink> | undefined;
  if (!value || typeof value.apiKey !== 'string' || typeof value.formId !== 'string') return null;
  return { formId: value.formId, apiKey: value.apiKey, lastSeenAt: typeof value.lastSeenAt === 'number' ? value.lastSeenAt : 0 };
}

export async function saveTallyLink(link: TallyLink | null): Promise<void> {
  await runTx(['settings'], 'readwrite', async (tx) => {
    if (link) await tx.objectStore('settings').put({ key: TALLY_KEY, value: link });
    else await tx.objectStore('settings').delete(TALLY_KEY);
  });
}

/** Versión 1.2.4: huella de la clave secreta de Pedidos (la clave nunca se guarda). */
const LOCK_KEY = 'pedidosClave';

export async function loadOrdersLock(): Promise<OrdersLock | null> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(LOCK_KEY));
  return isLock(record?.value) ? record.value : null;
}

export async function saveOrdersLock(lock: OrdersLock | null): Promise<void> {
  await runTx(['settings'], 'readwrite', async (tx) => {
    if (lock) await tx.objectStore('settings').put({ key: LOCK_KEY, value: lock });
    else await tx.objectStore('settings').delete(LOCK_KEY);
  });
}

/** Versión 1.2.5: ¿las copias de seguridad van a Google Drive? (por cuenta, en este equipo). */
const DRIVE_KEY = 'copiaEnDrive';

export async function loadDriveBackup(): Promise<boolean> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(DRIVE_KEY));
  return record?.value === true;
}

export async function saveDriveBackup(on: boolean): Promise<void> {
  await runTx(['settings'], 'readwrite', (tx) => tx.objectStore('settings').put({ key: DRIVE_KEY, value: on }));
}
