// Versión 1.2.3: todo se guarda solo en este aparato, así que cada semana se recuerda hacer una
// copia de seguridad (un toque). «Después» lo esconde hasta que se vuelva a abrir la app.
import { ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NoxaraError } from '../../core/errors';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { useData } from '../../state/data';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastSuccess } from '../../state/toasts';
import { loadBusiness } from '../../storage/orders';
import { Button, IconButton } from '../../ui/Button';
import { downloadBlob } from '../../ui/download';

const DAY = 24 * 60 * 60 * 1000;
/** Cada cuántos días se recuerda. */
export const BACKUP_EVERY_DAYS = 7;
/** Con menos proyectos todavía no vale la pena molestar. */
const MIN_PROJECTS = 3;
let dismissed = false;

/** Días desde la última copia (null si nunca) o `false` si todavía no toca recordar. */
export function backupDue(lastBackupAt: number | null, projects: number, now = Date.now()): number | null | false {
  if (projects < MIN_PROJECTS) return false;
  if (lastBackupAt === null) return null;
  const days = Math.floor((now - lastBackupAt) / DAY);
  return days >= BACKUP_EVERY_DAYS ? days : false;
}

export function BackupReminder() {
  const projects = useData((state) => state.projects.filter((project) => project.trashedAt === null).length);
  const [last, setLast] = useState<number | null | undefined>(undefined);
  const [hidden, setHidden] = useState(dismissed);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    loadBusiness()
      .then((business) => setLast(business.lastBackupAt))
      .catch(() => setLast(undefined));
  }, []);
  if (hidden || last === undefined) return null;
  const due = backupDue(last, projects);
  if (due === false) return null;

  const make = async () => {
    setBusy(true);
    const controller = new AbortController();
    showTask(`Preparando la copia… 0 de 1`, 'Cancelar', () => controller.abort());
    try {
      const { createFullBackup } = await import('../../project-format/backup');
      const result = await createFullBackup((done, total) => updateTask(`Preparando la copia… ${done} de ${total}`), controller.signal);
      downloadBlob(result.blob, result.fileName);
      toastSuccess('Copia lista en tus descargas. Guárdala en una memoria USB o en tu Google Drive.');
      setLast(Date.now());
    } catch (error) {
      toastError(controller.signal.aborted ? new NoxaraError('export-cancelled') : error);
    } finally {
      endTask();
      setBusy(false);
    }
  };

  return (
    <div role="status" className="mt-6 flex flex-wrap items-center gap-3 border border-line bg-raised p-3 text-sm" data-aviso-copia="">
      <ShieldCheck size={18} className="flex-none text-accent" aria-hidden />
      <p className="min-w-0 flex-1 basis-56">{tx.backup.reminder(due)}</p>
      <Button variant="primary" disabled={busy} onClick={() => void make()}>
        {tx.backup.action}
      </Button>
      <IconButton
        label={tx.backup.later}
        onClick={() => {
          dismissed = true;
          setHidden(true);
        }}
      >
        <X size={16} aria-hidden />
      </IconButton>
    </div>
  );
}
