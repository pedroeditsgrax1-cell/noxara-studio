// Versión 1.2.3: todo se guarda solo en este aparato, así que cada semana se recuerda hacer una
// copia de seguridad (un toque). «Después» lo esconde hasta que se vuelva a abrir la app.
import { ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { useData } from '../../state/data';
import { loadBusiness, loadDriveBackup } from '../../storage/orders';
import { driveAvailable, warmDrive } from '../backup/drive';
import { runBackup } from '../backup/run';
import { Button, IconButton } from '../../ui/Button';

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
  // Versión 1.2.5: si se eligió Google Drive, la copia se guarda ahí con el mismo toque.
  const [useDrive, setUseDrive] = useState(false);
  useEffect(() => {
    if (!driveAvailable()) return;
    void loadDriveBackup().then((on) => {
      setUseDrive(on);
      if (on) warmDrive();
    });
  }, []);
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
    const done = await runBackup(useDrive ? 'drive' : 'download');
    if (done) setLast(Date.now());
    setBusy(false);
  };

  return (
    <div role="status" className="mt-6 flex flex-wrap items-center gap-3 border border-line bg-raised p-3 text-sm" data-aviso-copia="">
      <ShieldCheck size={18} className="flex-none text-accent" aria-hidden />
      <p className="min-w-0 flex-1 basis-56">{tx.backup.reminder(due)}</p>
      <Button variant="primary" disabled={busy} onClick={() => void make()}>
        {useDrive ? 'Guardar copia en Drive' : tx.backup.action}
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
