// Versión 1.2.4: candado de los pedidos en línea (clave secreta donde no está la cuenta de Google).
import { LockKeyhole } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { validLock } from '../../core/orders/lock';
import { candado as tx } from '../../i18n/pedidos.es-MX';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { checkGate, createGate, gateWait, unlockGate, useGate } from './gate';

export function OnlineGate({ children, compact }: { children: ReactNode; compact?: boolean }) {
  const status = useGate((state) => state.status);
  const [secret, setSecret] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void checkGate(), []);

  if (status === 'open') return <>{children}</>;
  if (status === 'checking') return <p className="p-3 text-sm text-muted">{tx.checking}</p>;
  const creating = status === 'no-lock';
  const submit = async () => {
    setError(null);
    if (creating) {
      if (!validLock(secret)) return setError(tx.short);
      if (secret !== repeat) return setError(tx.mismatch);
    }
    setBusy(true);
    const ok = creating ? await createGate(secret) : await unlockGate(secret);
    setBusy(false);
    if (ok) return;
    const wait = gateWait();
    setError(wait > 0 ? tx.wait(Math.ceil(wait / 1000)) : tx.wrong);
  };
  return (
    <section className={compact ? 'p-3' : 'max-w-md border border-line p-5'} data-candado-pedidos={status}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <LockKeyhole size={16} aria-hidden />
        {creating ? tx.newTitle : tx.lockedTitle}
      </h2>
      <p className="mt-1 text-sm text-muted">{creating ? tx.newLead : tx.lockedLead}</p>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField label={tx.secret} type="password" autoComplete={creating ? 'new-password' : 'current-password'} value={secret} onChange={(event) => setSecret(event.target.value)} hint={creating ? tx.hint : undefined} error={creating ? null : error} />
        {creating && <TextField label={tx.repeat} type="password" autoComplete="new-password" value={repeat} onChange={(event) => setRepeat(event.target.value)} error={error} />}
        <div>
          <Button type="submit" variant="primary" disabled={busy || secret.length === 0}>
            {creating ? tx.create : tx.open}
          </Button>
        </div>
        {!creating && <p className="text-xs text-muted">{tx.forgot}</p>}
      </form>
    </section>
  );
}
