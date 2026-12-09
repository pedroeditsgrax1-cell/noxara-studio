// Pestaña «En línea»: los pedidos que llegan por la página de Tally de la persona.
import { ImageDown, Mail, MessageCircle, RefreshCw, Send, Unplug } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { OnlineKind, OnlineOrder } from '../../core/orders/tally';
import { enLinea as tx } from '../../i18n/pedidos.es-MX';
import { askConfirm } from '../../state/dialogs';
import { toastError, toastSuccess } from '../../state/toasts';
import { DEFAULT_TALLY_FORM } from '../../storage/orders';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { TextField } from '../../ui/Field';
import { formatWhen } from '../../ui/format';
import { connectOnline, disconnectOnline, markOnlineSeen, refreshOnline, saveOnlineImages, toLocalOrder, useOnline } from './online';
import { useOrders } from './state';

function Setup() {
  const [key, setKey] = useState('');
  const [form, setForm] = useState(DEFAULT_TALLY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setBusy(true);
    setError(null);
    const failure = await connectOnline(key, form);
    setBusy(false);
    if (failure) {
      setError(tx.errors[failure]);
      return;
    }
    toastSuccess(tx.connected);
    // Ya los está viendo: se quita el numerito (en la lista siguen marcados como nuevos).
    await markOnlineSeen();
  };
  return (
    <section className="max-w-xl border border-line p-5" data-conectar-tally="">
      <h2 className="text-base font-semibold">{tx.setupTitle}</h2>
      <p className="mt-1 text-sm text-muted">{tx.setupLead}</p>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">
        {tx.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <TextField label={tx.key} type="password" autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} error={error} placeholder="tly-…" />
        <TextField label={tx.form} hint={tx.formHint} value={form} onChange={(event) => setForm(event.target.value)} />
        <div>
          <Button type="submit" variant="primary" disabled={busy || !key.trim().startsWith('tly-')}>
            {busy ? tx.connecting : tx.connect}
          </Button>
        </div>
      </form>
    </section>
  );
}

function OnlineCard({ order, isNew, inOrders }: { order: OnlineOrder; isNew: boolean; inOrders: boolean }) {
  const [busy, setBusy] = useState<'order' | 'images' | null>(null);
  const phone = order.whatsapp.replace(/\D/g, '');
  const run = async (what: 'order' | 'images') => {
    setBusy(what);
    try {
      if (what === 'order') {
        await toLocalOrder(order);
        toastSuccess(tx.movedToOrders);
      } else {
        toastSuccess(tx.savedImages(await saveOnlineImages(order)));
      }
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };
  return (
    <li className="border border-line p-4" data-pedido-en-linea={order.id}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-sm font-semibold">{order.name || '—'}</p>
        {isNew && <span className="bg-accent px-2 py-0.5 text-xs text-on-accent">{tx.isNew}</span>}
        <span className="border border-line px-2 py-0.5 text-xs">{tx.kindOne[order.kind]}</span>
      </div>
      <p className="mt-0.5 text-xs text-muted">
        {formatWhen(order.submittedAt)}
        {order.group || order.shift ? ` · ${[order.group, order.shift].filter(Boolean).join(', ')}` : ''}
      </p>
      {(order.quantity !== null || order.date) && (
        <p className="mt-2 text-sm font-medium">
          {[order.quantity !== null ? tx.quantity(order.quantity) : '', order.date ? tx.delivery(`${order.date}${order.time ? ` ${order.time}` : ''}`) : ''].filter(Boolean).join(' · ')}
        </p>
      )}
      {order.details.map((detail) => (
        <p key={detail} className="mt-1 whitespace-pre-line text-sm">
          {detail}
        </p>
      ))}
      {order.images.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {order.images.map((image) => (
            <li key={image.url}>
              <a href={image.url} target="_blank" rel="noreferrer" title={image.name}>
                <img src={image.url} alt={image.name} loading="lazy" className="size-20 bg-raised object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {(order.kind === 'pedido' || order.kind === 'especial') && (
          <Button className="min-h-9 px-3" disabled={inOrders || busy !== null} onClick={() => void run('order')}>
            <Send size={14} aria-hidden />
            {inOrders ? tx.inOrders : tx.toOrder}
          </Button>
        )}
        {order.images.length > 0 && (
          <Button className="min-h-9 px-3" disabled={busy !== null} onClick={() => void run('images')}>
            <ImageDown size={14} aria-hidden />
            {tx.saveImages(order.images.length)}
          </Button>
        )}
        {phone && (
          <a className="inline-flex min-h-9 items-center gap-2 px-3 text-sm text-muted hover:text-content" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">
            <MessageCircle size={14} aria-hidden />
            {tx.whatsapp}
          </a>
        )}
        {order.email && (
          <a className="inline-flex min-h-9 items-center gap-2 px-3 text-sm text-muted hover:text-content" href={`mailto:${order.email}`}>
            <Mail size={14} aria-hidden />
            {order.email}
          </a>
        )}
      </div>
    </li>
  );
}

export function OnlinePanel() {
  const { link, status, orders, error, checkedAt } = useOnline();
  const local = useOrders((state) => state.orders);
  const [kind, setKind] = useState<OnlineKind | 'todos'>('todos');
  // Lo «nuevo» se calcula con lo que había visto al abrir la pestaña; luego se marca como visto.
  const [seenBefore, setSeenBefore] = useState<number | null>(null);
  useEffect(() => {
    void refreshOnline().then(() => {
      setSeenBefore(useOnline.getState().link?.lastSeenAt ?? 0);
      return markOnlineSeen();
    });
  }, []);
  const inOrders = useMemo(() => new Set(local.flatMap((order) => (order.onlineId ? [order.onlineId] : []))), [local]);
  const kinds = useMemo(() => (['todos', 'pedido', 'pregunta', 'cambio', 'especial', 'otro'] as const).filter((entry) => entry === 'todos' || orders.some((order) => order.kind === entry)), [orders]);

  if (!link && status !== 'loading') return <Setup />;
  const shown = orders.filter((order) => kind === 'todos' || order.kind === kind);
  return (
    <section data-en-linea="">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {kinds.map((entry) => (
          <button
            key={entry}
            type="button"
            aria-pressed={kind === entry}
            onClick={() => setKind(entry)}
            className={cn('min-h-9 border px-3 text-sm', kind === entry ? 'border-accent bg-accent text-on-accent' : 'border-line text-muted hover:text-content')}
          >
            {tx.kinds[entry]} · {entry === 'todos' ? orders.length : orders.filter((order) => order.kind === entry).length}
          </button>
        ))}
        <span className="flex-1" />
        {checkedAt > 0 && <span className="text-xs text-muted">{tx.checked(formatWhen(checkedAt))}</span>}
        <Button className="min-h-9 px-3" disabled={status === 'loading'} onClick={() => void refreshOnline()}>
          <RefreshCw size={14} aria-hidden />
          {tx.refresh}
        </Button>
        <Button
          variant="ghost"
          className="min-h-9 px-3"
          onClick={() => void askConfirm({ title: tx.disconnect, body: tx.confirmDisconnect, confirmLabel: tx.disconnect }).then((yes) => (yes ? disconnectOnline() : undefined))}
        >
          <Unplug size={14} aria-hidden />
          {tx.disconnect}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mb-4 border-l-2 border-highlight pl-3 text-sm">
          {tx.errors[error]}
        </p>
      )}
      {status === 'ready' && orders.length === 0 && !error && <p className="text-sm text-muted">{tx.empty}</p>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {shown.map((order) => (
          <OnlineCard key={order.id} order={order} isNew={seenBefore !== null && order.submittedAt > seenBefore} inOrders={inOrders.has(order.id)} />
        ))}
      </ul>
    </section>
  );
}
