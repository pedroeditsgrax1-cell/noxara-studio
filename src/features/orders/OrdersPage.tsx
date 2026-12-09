// Pedidos (versión 1.2.3, modo Diseño y venta): lista de pedidos, precios y catálogo.
import { Layers, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { newId } from '../../core/ids';
import { ORDER_STATUSES, emptyOrder, orderDue, orderPieces, orderTotal, type Order, type OrderStatus } from '../../core/orders/model';
import { enLinea, pedidos as tx } from '../../i18n/pedidos.es-MX';
import { EmptyState, PageBody, PageHeader } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { formatWhen } from '../../ui/format';
import { usePageTitle } from '../../ui/hooks';
import { CatalogPanel } from './CatalogPanel';
import { OnlineGate } from './OnlineGate';
import { OnlinePanel } from './OnlinePanel';
import { useOnline } from './online';
import { OrderEditor } from './OrderEditor';
import { PricesPanel } from './PricesPanel';
import { loadOrders, money, useOrders } from './state';

type Tab = 'orders' | 'online' | 'prices' | 'catalog';

export function OrdersPage() {
  usePageTitle(tx.title);
  const status = useOrders((state) => state.status);
  const orders = useOrders((state) => state.orders);
  const newOnline = useOnline((state) => state.newCount);
  const [tab, setTab] = useState<Tab>(() => (useOnline.getState().newCount > 0 ? 'online' : 'orders'));
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const [editing, setEditing] = useState<Order | null>(null);
  useEffect(() => void loadOrders(), []);

  const shown = useMemo(() => orders.filter((order) => filter === 'all' || order.status === filter), [orders, filter]);
  const start = (sheet: boolean) => {
    const order = emptyOrder(newId(), Date.now());
    setEditing(sheet ? { ...order, sheet: true, status: 'imprimir' } : order);
  };

  return (
    <PageBody>
      <PageHeader
        title={tx.title}
        lead={tx.lead}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => start(true)} title={tx.newSheetHint} data-hoja-mezclada="">
              <Layers size={15} aria-hidden />
              {tx.newSheet}
            </Button>
            <Button variant="primary" onClick={() => start(false)} data-nuevo-pedido="">
              <Plus size={15} aria-hidden />
              {tx.newOrder}
            </Button>
          </div>
        }
      />
      <div role="tablist" aria-label={tx.title} className="mb-6 flex gap-1 border-b border-line">
        {(Object.keys(tx.tabs) as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn('-mb-px min-h-10 border-b-2 px-4 text-sm font-medium', tab === id ? 'border-accent text-content' : 'border-transparent text-muted hover:text-content')}
          >
            {id === 'online' && newOnline > 0 && tab !== 'online' ? enLinea.tabCount(newOnline) : tx.tabs[id]}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <>
          <div className="mb-4 flex flex-wrap gap-2" aria-label={tx.editor.status}>
            {[{ id: 'all' as const, name: tx.filterAll }, ...ORDER_STATUSES].map((entry) => {
              const count = entry.id === 'all' ? orders.length : orders.filter((order) => order.status === entry.id).length;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={filter === entry.id}
                  onClick={() => setFilter(entry.id)}
                  className={cn('min-h-9 border px-3 text-sm', filter === entry.id ? 'border-accent bg-accent text-on-accent' : 'border-line text-muted hover:text-content')}
                >
                  {entry.name} · {count}
                </button>
              );
            })}
          </div>
          {status === 'ready' && orders.length === 0 && <EmptyState title={tx.emptyTitle} body={tx.emptyBody} />}
          <ul className="divide-y divide-line border-y border-line empty:hidden" data-lista-pedidos="">
            {shown.map((order) => {
              const due = orderDue(order);
              const state = ORDER_STATUSES.find((entry) => entry.id === order.status)?.name ?? '';
              return (
                <li key={order.id}>
                  <button type="button" onClick={() => setEditing(order)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 py-3 text-left hover:bg-raised">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block truncate text-sm font-medium">{order.sheet ? tx.sheetName : order.client || tx.noClient}</span>
                      <span className="block text-xs text-muted">
                        {tx.pieces(orderPieces(order))} · {formatWhen(order.updatedAt)}
                        {order.contact ? ` · ${order.contact}` : ''}
                      </span>
                    </span>
                    <span className="border border-line px-2 py-0.5 text-xs">{state}</span>
                    {!order.sheet && orderTotal(order) > 0 && (
                      <span className="w-28 text-right text-sm">
                        <span className="block font-semibold">{money(orderTotal(order))}</span>
                        <span className={cn('block text-xs', due > 0 ? 'text-soft' : 'text-muted')}>{due > 0 ? tx.due(money(due)) : tx.paidAll}</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'online' && (
        <OnlineGate>
          <OnlinePanel />
        </OnlineGate>
      )}
      {tab === 'prices' && <PricesPanel />}
      {tab === 'catalog' && <CatalogPanel />}
      {editing && <OrderEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} />}
    </PageBody>
  );
}
