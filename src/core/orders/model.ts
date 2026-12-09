// Pedidos y clientes: lo que pidió cada quien, si ya pagó y en qué va. Puro.
import type { ProductId } from './products';

export type OrderStatus = 'nuevo' | 'imprimir' | 'impreso' | 'entregado';

export const ORDER_STATUSES: readonly { id: OrderStatus; name: string }[] = [
  { id: 'nuevo', name: 'Nuevo' },
  { id: 'imprimir', name: 'Por imprimir' },
  { id: 'impreso', name: 'Impreso' },
  { id: 'entregado', name: 'Entregado' },
];

export interface OrderItem {
  id: string;
  product: ProductId;
  projectId: string;
  page: number;
  /** Nombre que se ve (el del proyecto, con la página si tiene varias). */
  label: string;
  copies: number;
  /** Precio por pieza acordado. */
  unitPrice: number;
}

export interface Order {
  id: string;
  client: string;
  /** WhatsApp, Instagram o lo que sea para contactar. */
  contact: string;
  notes: string;
  status: OrderStatus;
  /** Lo que ya pagó (anticipo o todo). */
  paid: number;
  items: OrderItem[];
  /** Hoja mezclada sin cliente (solo para imprimir diseños de varios proyectos juntos). */
  sheet?: boolean;
  /** Versión 1.2.3: id de la respuesta de la página de pedidos de donde salió. */
  onlineId?: string;
  createdAt: number;
  updatedAt: number;
}

export function orderTotal(order: Pick<Order, 'items'>): number {
  return Math.round(order.items.reduce((sum, item) => sum + item.copies * item.unitPrice, 0) * 100) / 100;
}

export function orderPieces(order: Pick<Order, 'items'>): number {
  return order.items.reduce((sum, item) => sum + item.copies, 0);
}

/** Lo que falta por cobrar (nunca negativo). */
export function orderDue(order: Pick<Order, 'items' | 'paid'>): number {
  return Math.max(0, Math.round((orderTotal(order) - order.paid) * 100) / 100);
}

export function emptyOrder(id: string, now: number): Order {
  return { id, client: '', contact: '', notes: '', status: 'nuevo', paid: 0, items: [], createdAt: now, updatedAt: now };
}

/** Los artículos agrupados por producto (cada producto va en sus propias hojas). */
export function itemsByProduct(items: readonly OrderItem[]): Map<ProductId, OrderItem[]> {
  const groups = new Map<ProductId, OrderItem[]>();
  for (const item of items) groups.set(item.product, [...(groups.get(item.product) ?? []), item]);
  return groups;
}

/** Resumen para mandar por WhatsApp. */
export function orderMessage(order: Order, productName: (id: ProductId) => string, money: (value: number) => string): string {
  const lines = order.items.map((item) => `• ${item.copies} × ${productName(item.product)} — ${item.label} (${money(item.unitPrice)} c/u)`);
  const due = orderDue(order);
  return [
    `Hola${order.client ? ` ${order.client}` : ''}, este es tu pedido:`,
    ...lines,
    `Total: ${money(orderTotal(order))}`,
    order.paid > 0 ? `Pagado: ${money(order.paid)} · Falta: ${money(due)}` : '',
    '¡Gracias por tu compra!',
  ]
    .filter(Boolean)
    .join('\n');
}
