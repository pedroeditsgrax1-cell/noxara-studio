// Estado de Pedidos: la lista y los ajustes del negocio, leídos de la base una vez.
import { create } from 'zustand';
import type { Order } from '../../core/orders/model';
import { toastError } from '../../state/toasts';
import { defaultBusiness, deleteOrder, listOrders, loadBusiness, saveBusiness, saveOrder, type BusinessSettings } from '../../storage/orders';

interface OrdersState {
  status: 'idle' | 'loading' | 'ready';
  orders: Order[];
  business: BusinessSettings;
}

export const useOrders = create<OrdersState>(() => ({ status: 'idle', orders: [], business: defaultBusiness() }));

export async function loadOrders(force = false): Promise<void> {
  if (!force && useOrders.getState().status !== 'idle') return;
  useOrders.setState({ status: 'loading' });
  try {
    const [orders, business] = await Promise.all([listOrders(), loadBusiness()]);
    useOrders.setState({ status: 'ready', orders, business });
  } catch (error) {
    useOrders.setState({ status: 'ready' });
    toastError(error);
  }
}

export async function storeOrder(order: Order): Promise<void> {
  const next = { ...order, updatedAt: Date.now() };
  await saveOrder(next);
  useOrders.setState((state) => ({ orders: [next, ...state.orders.filter((entry) => entry.id !== next.id)] }));
}

export async function removeOrder(id: string): Promise<void> {
  await deleteOrder(id);
  useOrders.setState((state) => ({ orders: state.orders.filter((entry) => entry.id !== id) }));
}

export async function storeBusiness(business: BusinessSettings): Promise<void> {
  useOrders.setState({ business });
  await saveBusiness(business);
}

/** Pesos mexicanos: $25 o $3.50. */
export function money(value: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);
}
