// Versión 1.2.4: los pedidos en línea dentro del editor, para ver qué pidió cada quien mientras se
// hacen los pines o las photocards, y poner su imagen en el diseño con un toque.
import { ImagePlus, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { enEditor as tx, enLinea } from '../../i18n/pedidos.es-MX';
import { insertImage } from '../../state/editor/actions';
import { toastError, toastSuccess } from '../../state/toasts';
import { cn } from '../../ui/cn';
import { formatWhen } from '../../ui/format';
import { imageAsAsset, refreshOnline, useOnline } from './online';
import { OnlineGate } from './OnlineGate';

function Orders() {
  const { link, status, orders, error } = useOnline();
  const [onlyOrders, setOnlyOrders] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => void refreshOnline(useOnline.getState().orders.length > 0), []);

  if (!link && status !== 'loading')
    return (
      <div className="p-3 text-sm">
        <p className="text-muted">{tx.notConnected}</p>
        <Link to={paths.orders} className="mt-2 inline-block underline">
          {tx.goConnect}
        </Link>
      </div>
    );
  const shown = orders.filter((order) => !onlyOrders || order.kind === 'pedido' || order.kind === 'especial');
  const place = async (url: string, name: string) => {
    setBusy(url);
    try {
      insertImage(await imageAsAsset(url, name));
      toastSuccess(tx.placed);
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex min-h-0 flex-col" data-pedidos-editor="">
      <div className="flex items-center gap-2 px-3 py-2">
        <label className="flex flex-1 items-center gap-2 text-xs">
          <input type="checkbox" className="accent-accent" checked={onlyOrders} onChange={(event) => setOnlyOrders(event.target.checked)} />
          {tx.onlyOrders}
        </label>
        <button type="button" className="panel-icon" aria-label={tx.refresh} title={tx.refresh} disabled={status === 'loading'} onClick={() => void refreshOnline()}>
          <RefreshCw size={14} aria-hidden />
        </button>
      </div>
      {error && <p className="px-3 pb-2 text-xs">{enLinea.errors[error]}</p>}
      {status === 'ready' && shown.length === 0 && <p className="px-3 text-xs text-muted">{tx.empty}</p>}
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
        {shown.map((order) => (
          <li key={order.id} className="px-3 py-2.5">
            <p className="flex items-baseline gap-2 text-sm font-semibold">
              <span className="min-w-0 flex-1 truncate">{order.name || '—'}</span>
              {order.quantity !== null && <span className="text-xs font-normal">{enLinea.quantity(order.quantity)}</span>}
            </p>
            <p className="text-[0.6875rem] text-muted">
              {[formatWhen(order.submittedAt), order.group, order.date ? enLinea.delivery(order.date) : ''].filter(Boolean).join(' · ')}
            </p>
            {order.details.map((detail) => (
              <p key={detail} className="mt-1 text-xs">
                {detail}
              </p>
            ))}
            {order.images.length > 0 && (
              <ul className="mt-2 grid grid-cols-3 gap-1.5">
                {order.images.map((image) => (
                  <li key={image.url}>
                    <button
                      type="button"
                      title={tx.useImage}
                      aria-label={`${tx.useImage}: ${image.name}`}
                      disabled={busy !== null}
                      onClick={() => void place(image.url, `${order.name || 'Pedido'} - ${image.name}`)}
                      className={cn('group relative block aspect-square w-full overflow-hidden bg-raised', busy === image.url && 'opacity-50')}
                    >
                      <img src={image.url} alt="" loading="lazy" className="size-full object-cover" />
                      <span className="absolute inset-0 hidden place-items-center bg-scrim text-on-accent group-hover:grid group-focus-visible:grid">
                        <ImagePlus size={18} aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function OrdersEditorPanel() {
  return (
    <OnlineGate compact>
      <Orders />
    </OnlineGate>
  );
}
