// Configuración: copia de seguridad de todos los proyectos y de la Biblioteca (versión 1.2.2).
// Los textos viven aquí y no en i18n para que la sección se agregue sin tocar archivos grandes.
import { useEffect, useRef, useState } from 'react';
import { loadDriveBackup, saveDriveBackup } from '../../storage/orders';
import { Toggle } from '../../ui/Field';
import { driveAvailable, warmDrive } from '../backup/drive';
import { runBackup } from '../backup/run';
import { NoxaraError } from '../../core/errors';
import { askConfirm } from '../../state/dialogs';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { downloadBlob } from '../../ui/download';

const COPY = {
  title: 'Copia de seguridad',
  body:
    'Guarda en un solo archivo todos tus proyectos y las imágenes, fuentes y audios de tu Biblioteca. ' +
    'Sirve para no perder nada si se borra el navegador o para pasar todo a otra computadora.',
  tip: 'Consejo: haz una copia cada semana y guárdala en una memoria USB o en tu Google Drive.',
  make: 'Descargar copia de seguridad',
  restore: 'Restaurar una copia',
  making: (done: number, total: number) => `Preparando la copia… ${done} de ${total}`,
  restoring: (done: number, total: number) => `Restaurando… ${done} de ${total}`,
  cancel: 'Cancelar',
  made: (projects: number, library: number) =>
    `Copia lista: ${projects} ${projects === 1 ? 'proyecto' : 'proyectos'} y ${library} ${library === 1 ? 'archivo' : 'archivos'} de la Biblioteca.`,
  confirmTitle: '¿Restaurar esta copia?',
  confirmBody:
    'Se agregan los proyectos y archivos de la copia que no estén ya en esta cuenta. No se borra ni se cambia nada de lo que ya tienes.',
  confirm: 'Restaurar',
  restored: (projects: number, library: number, skipped: number) =>
    `Listo: ${projects} ${projects === 1 ? 'proyecto restaurado' : 'proyectos restaurados'} y ${library} ${library === 1 ? 'archivo' : 'archivos'} en la Biblioteca` +
    (skipped > 0 ? ` (${skipped} ya estaban).` : '.'),
  failed: (count: number) => `${count} ${count === 1 ? 'elemento no se pudo restaurar' : 'elementos no se pudieron restaurar'}.`,
  empty: 'No hay proyectos ni archivos que copiar todavía.',
};

export function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // Versión 1.2.5: copia en Google Drive (solo con cuenta de Google).
  const canDrive = driveAvailable();
  const [driveOn, setDriveOn] = useState(false);
  useEffect(() => {
    if (!canDrive) return;
    warmDrive();
    void loadDriveBackup().then(setDriveOn).catch(() => undefined);
  }, [canDrive]);

  const make = async () => {
    setBusy(true);
    const controller = new AbortController();
    showTask(COPY.making(0, 1), COPY.cancel, () => controller.abort());
    try {
      const { createFullBackup } = await import('../../project-format/backup');
      const result = await createFullBackup((done, total) => updateTask(COPY.making(done, total)), controller.signal);
      if (result.projects + result.library === 0) {
        toastErrorText(COPY.empty);
        return;
      }
      downloadBlob(result.blob, result.fileName);
      toastSuccess(COPY.made(result.projects, result.library));
    } catch (error) {
      toastError(controller.signal.aborted ? new NoxaraError('export-cancelled') : error);
    } finally {
      endTask();
      setBusy(false);
    }
  };

  const restore = async (file: File) => {
    const accepted = await askConfirm({ title: COPY.confirmTitle, body: COPY.confirmBody, confirmLabel: COPY.confirm });
    if (!accepted) return;
    setBusy(true);
    showTask(COPY.restoring(0, 1), COPY.cancel, () => undefined);
    try {
      const { restoreFullBackup, MAX_BACKUP_BYTES } = await import('../../project-format/backup');
      if (file.size > MAX_BACKUP_BYTES) throw new NoxaraError('backup-invalid');
      const result = await restoreFullBackup(new Uint8Array(await file.arrayBuffer()), (done, total) => updateTask(COPY.restoring(done, total)));
      toastSuccess(COPY.restored(result.projects, result.library, result.skippedProjects + result.skippedLibrary));
      if (result.failed > 0) toastErrorText(COPY.failed(result.failed));
    } catch (error) {
      toastError(error);
    } finally {
      endTask();
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-4" data-guia="copia-seguridad">
      <SectionLabel>{COPY.title}</SectionLabel>
      <p className="text-sm">{COPY.body}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" disabled={busy} onClick={() => void make()}>
          {COPY.make}
        </Button>
        {canDrive && (
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void runBackup('drive').finally(() => setBusy(false));
            }}
            data-copia-drive=""
          >
            Guardar copia en Google Drive
          </Button>
        )}
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>
          {COPY.restore}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void restore(file);
          }}
        />
      </div>
      {canDrive && (
        <Toggle
          label="Usar Google Drive para el aviso semanal"
          hint="Cuando el inicio te recuerde hacer tu copia, se guardará en tu Google Drive (carpeta «NOXARA STUDIO - copias», solo las 4 más nuevas). Noxara solo puede ver los archivos que ella misma guarda ahí."
          checked={driveOn}
          onChange={(on) => {
            setDriveOn(on);
            void saveDriveBackup(on);
          }}
        />
      )}
      <p className="text-xs text-muted">{COPY.tip}</p>
    </section>
  );
}
