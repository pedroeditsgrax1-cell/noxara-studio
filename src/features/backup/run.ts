// Versión 1.2.5: hacer la copia de seguridad, descargada o guardada en Google Drive, con su aviso
// de avance. Lo usan Configuración y el aviso semanal del inicio.
import { NoxaraError } from '../../core/errors';
import { endTask, showTask, updateTask } from '../../state/task';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import { downloadBlob } from '../../ui/download';
import { DriveError, driveToken, uploadBackup } from './drive';

const DRIVE_ERRORS = {
  'sin-cuenta': 'Para guardar en Drive entra con tu cuenta de Google.',
  cancelado: 'No se dio el permiso de Google Drive. La copia no se guardó.',
  'sin-api': 'Google Drive no aceptó la copia. Falta activar la API de Google Drive en tu proyecto de Google Cloud (ver docs/cuentas-google.md).',
  red: 'No se pudo subir a Google Drive. Revisa tu internet e inténtalo otra vez.',
} as const;

/** Devuelve si se hizo. Para Drive hay que llamarla directo desde el clic (abre la ventana de Google). */
export async function runBackup(target: 'download' | 'drive'): Promise<boolean> {
  // El permiso se pide primero, dentro del clic, para que el navegador deje abrir la ventana.
  const token = target === 'drive' ? driveToken() : null;
  token?.catch(() => undefined);
  const controller = new AbortController();
  showTask('Preparando la copia…', 'Cancelar', () => controller.abort());
  try {
    const access = token ? await token : null;
    const { createFullBackup } = await import('../../project-format/backup');
    const result = await createFullBackup((done, total) => updateTask(`Preparando la copia… ${done} de ${total}`), controller.signal);
    if (result.projects + result.library === 0) {
      toastErrorText('Todavía no hay nada que copiar.');
      return false;
    }
    if (access) {
      updateTask('Subiendo a Google Drive…');
      await uploadBackup(access, result.blob, result.fileName, (done, total) => updateTask(`Subiendo a Google Drive… ${Math.round((done / total) * 100)} %`));
      toastSuccess('Copia guardada en tu Google Drive, en la carpeta «NOXARA STUDIO - copias».');
    } else {
      downloadBlob(result.blob, result.fileName);
      toastSuccess('Copia lista en tus descargas. Guárdala en una memoria USB o en tu Google Drive.');
    }
    return true;
  } catch (error) {
    if (error instanceof DriveError) toastErrorText(DRIVE_ERRORS[error.kind]);
    else toastError(controller.signal.aborted ? new NoxaraError('export-cancelled') : error);
    return false;
  } finally {
    endTask();
  }
}
