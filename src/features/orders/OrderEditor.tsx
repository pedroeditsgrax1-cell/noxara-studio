// Editor de un pedido: cliente, qué pidió (diseños de varios proyectos), pago, estado e impresión.
import { Copy, Plus, Printer, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { newId } from '../../core/ids';
import { ORDER_STATUSES, orderDue, orderMessage, orderPieces, orderTotal, type Order, type OrderItem, type OrderStatus } from '../../core/orders/model';
import { unitPriceFor } from '../../core/orders/pricing';
import { PRODUCTS, productById, type ProductId } from '../../core/orders/products';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { askConfirm } from '../../state/dialogs';
import { toastError, toastSuccess } from '../../state/toasts';
import type { ProjectMeta } from '../../storage/types';
import { Button, IconButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField, TextField, Toggle } from '../../ui/Field';
import { ProjectThumb } from '../projects/ProjectThumb';
import { DesignPicker, useSaleProjects } from './DesignPicker';
import { orderSheetSummary, printOrder } from './print-order';
import { money, removeOrder, storeOrder, useOrders } from './state';

const numberOr = (text: string, fallback: number) => {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

/** El producto que más se parece al tamaño del proyecto (un diseño de 54 mm es un pin de 44). */
function guessProduct(project: ProjectMeta): ProductId {
  const mm = project.unit === 'mm' ? 1 : project.unit === 'cm' ? 10 : project.unit === 'in' ? 25.4 : 25.4 / Math.max(1, project.dpi);
  const width = project.width * mm;
  const height = project.height * mm;
  let best: ProductId = 'pin44';
  let distance = Number.POSITIVE_INFINITY;
  for (const product of PRODUCTS) {
    const d = Math.abs(product.item.width - width) + Math.abs(product.item.height - height);
    if (d < distance) {
      distance = d;
      best = product.id;
    }
  }
  return best;
}

export function OrderEditor({ initial, onClose }: { initial: Order; onClose: () => void }) {
  const business = useOrders((state) => state.business);
  const projects = useSaleProjects();
  const [order, setOrder] = useState<Order>(initial);
  const [picking, setPicking] = useState(false);
  const [fill, setFill] = useState(true);
  const [marks, setMarks] = useState(false);
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const isSheet = order.sheet === true;

  const patch = (change: Partial<Order>) => setOrder((current) => ({ ...current, ...change }));

  /** Vuelve a poner el precio de lista (con mayoreo según cuántas piezas lleva de ese producto). */
  const withPrices = (items: OrderItem[], touched: ProductId[]): OrderItem[] =>
    items.map((item) => {
      if (!touched.includes(item.product)) return item;
      const quantity = items.filter((entry) => entry.product === item.product).reduce((sum, entry) => sum + entry.copies, 0);
      const prices = business.products[item.product];
      return { ...item, unitPrice: unitPriceFor(business.costs, prices.price, quantity, prices.packs) };
    });

  const setItem = (id: string, change: Partial<OrderItem>, reprice: boolean) =>
    setOrder((current) => {
      const before = current.items.find((item) => item.id === id);
      const items = current.items.map((item) => (item.id === id ? { ...item, ...change } : item));
      const touched = reprice && before ? [before.product, change.product ?? before.product] : [];
      return { ...current, items: withPrices(items, touched) };
    });

  const addProjects = (picked: ProjectMeta[]) => {
    setPicking(false);
    setOrder((current) => {
      const added: OrderItem[] = picked.map((project) => ({
        id: newId(),
        product: guessProduct(project),
        projectId: project.id,
        page: 0,
        label: project.name,
        copies: 1,
        unitPrice: business.products[guessProduct(project)].price,
      }));
      const items = [...current.items, ...added];
      return { ...current, items: withPrices(items, [...new Set(added.map((item) => item.product))]) };
    });
  };

  const save = async (close = true) => {
    try {
      await storeOrder(order);
      if (close) {
        toastSuccess(tx.editor.saved);
        onClose();
      }
    } catch (error) {
      toastError(error);
    }
  };

  const print = async () => {
    setBusy(true);
    try {
      await storeOrder(order);
      const name = order.client ? `Pedido de ${order.client}` : tx.sheetName;
      await printOrder(order, business, { fill, marks }, name.replace(/[^\p{L}\p{N} ._-]/gu, ''));
      if (order.status === 'nuevo' || order.status === 'imprimir') {
        const next = { ...order, status: 'impreso' as OrderStatus };
        setOrder(next);
        await storeOrder(next);
      }
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(orderMessage(order, (id) => productById(id).name, money));
      toastSuccess(tx.editor.copied);
    } catch (error) {
      toastError(error);
    }
  };

  const remove = async () => {
    if (!(await askConfirm({ title: tx.editor.delete, body: tx.editor.confirmDelete, confirmLabel: tx.editor.delete }))) return;
    await removeOrder(order.id);
    onClose();
  };

  const summary = orderSheetSummary(order, business, { fill, marks });
  const total = orderTotal(order);

  return (
    <Dialog
      title={isSheet ? tx.sheetName : order.client || tx.editor.title}
      onClose={() => void save()}
      wide
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={() => void remove()}>
            <Trash2 size={15} aria-hidden />
            {tx.editor.delete}
          </Button>
          <span className="flex-1" />
          {!isSheet && (
            <Button onClick={() => void copyMessage()} disabled={order.items.length === 0}>
              <Copy size={15} aria-hidden />
              {tx.editor.copyMessage}
            </Button>
          )}
          <Button onClick={() => void print()} disabled={busy || order.items.length === 0} data-imprimir-pedido="">
            <Printer size={15} aria-hidden />
            {tx.editor.print}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {tx.editor.save}
          </Button>
        </div>
      }
    >
      {!isSheet && (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={tx.editor.client} hint={tx.editor.clientHint} value={order.client} onChange={(event) => patch({ client: event.target.value })} data-autofocus />
          <TextField label={tx.editor.contact} hint={tx.editor.contactHint} value={order.contact} onChange={(event) => patch({ contact: event.target.value })} />
          <SelectField label={tx.editor.status} value={order.status} onChange={(event) => patch({ status: event.target.value as OrderStatus })}>
            {ORDER_STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.name}
              </option>
            ))}
          </SelectField>
          <TextField label={tx.editor.paid} inputMode="decimal" value={String(order.paid)} onChange={(event) => patch({ paid: numberOr(event.target.value, 0) })} />
          <TextField className="sm:col-span-2" label={tx.editor.notes} value={order.notes} onChange={(event) => patch({ notes: event.target.value })} />
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{tx.editor.items}</h3>
        <Button onClick={() => setPicking(true)} data-agregar-disenos="">
          <Plus size={15} aria-hidden />
          {tx.editor.addDesigns}
        </Button>
      </div>
      {order.items.length === 0 ? (
        <p className="mt-3 border border-dashed border-line p-4 text-sm text-muted">{tx.editor.noItems}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line" data-articulos-pedido="">
          {order.items.map((item) => {
            const project = byId.get(item.projectId);
            return (
              <li key={item.id} className="flex flex-wrap items-end gap-3 py-3">
                <span className="flex size-14 flex-none items-center justify-center bg-raised">
                  {project && <ProjectThumb project={project} className="size-full object-contain" />}
                </span>
                <div className="min-w-0 flex-1 basis-32">
                  <p className="truncate text-sm font-medium">{project?.name ?? item.label}</p>
                  {project && project.pageCount > 1 && (
                    <label className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                      {tx.editor.page}
                      <select className="border border-control bg-field px-1 py-0.5 text-content" value={item.page} onChange={(event) => setItem(item.id, { page: Number(event.target.value) }, false)}>
                        {Array.from({ length: project.pageCount }, (_, index) => (
                          <option key={index} value={index}>
                            {index + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <SelectField className="w-44" label={tx.editor.product} value={item.product} onChange={(event) => setItem(item.id, { product: event.target.value as ProductId }, true)}>
                  {PRODUCTS.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  className="w-20"
                  label={tx.editor.copies}
                  inputMode="numeric"
                  value={String(item.copies)}
                  onChange={(event) => setItem(item.id, { copies: Math.min(999, Math.floor(numberOr(event.target.value, 0))) }, true)}
                />
                <TextField className="w-24" label={tx.editor.unitPrice} inputMode="decimal" value={String(item.unitPrice)} onChange={(event) => setItem(item.id, { unitPrice: numberOr(event.target.value, 0) }, false)} />
                <IconButton label={tx.editor.remove} onClick={() => setOrder((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }))}>
                  <X size={16} aria-hidden />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}

      {order.items.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="border border-line p-3 text-sm" data-resumen-hojas="">
            {summary.map((row) => (
              <p key={row.product.id} className="mb-1">
                {tx.editor.sheets(row.product.name, row.sheets, row.pieces, row.perSheet)}
                {row.empty > 0 && <span className="block text-xs text-muted">{row.filled ? tx.editor.emptyFilled(row.empty) : tx.editor.empty(row.empty)}</span>}
                {row.empty > 0 && fill && !row.filled && <span className="block text-xs text-muted">{tx.editor.fillNone}</span>}
              </p>
            ))}
            <div className="mt-3 grid gap-2">
              <Toggle label={tx.editor.fill} checked={fill} onChange={setFill} />
              <Toggle label={tx.editor.marks} checked={marks} onChange={setMarks} />
            </div>
          </div>
          {!isSheet && (
            <div className="border border-line p-3 text-sm">
              <p className="flex justify-between">
                <span className="text-muted">{tx.pieces(orderPieces(order))}</span>
              </p>
              <p className="mt-1 flex justify-between text-base font-semibold">
                <span>{tx.total}</span>
                <span data-total-pedido="">{money(total)}</span>
              </p>
              <p className="mt-1 flex justify-between text-muted">
                <span>{tx.editor.paid}</span>
                <span>{money(order.paid)}</span>
              </p>
              <p className="mt-1 flex justify-between font-medium">
                <span>{orderDue(order) > 0 ? tx.due(money(orderDue(order))) : tx.paidAll}</span>
              </p>
              <p className="mt-2 text-xs text-muted">
                {order.items.some((item) => (business.products[item.product].packs?.length ?? 0) > 0) ? tx.editor.packs : tx.editor.wholesale(business.costs.wholesaleFrom)}
              </p>
            </div>
          )}
        </div>
      )}
      {picking && <DesignPicker onPick={addProjects} onClose={() => setPicking(false)} />}
    </Dialog>
  );
}
