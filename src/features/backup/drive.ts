// Versión 1.2.5: guardar la copia de seguridad en Google Drive de la persona. Con el permiso
// `drive.file`, Noxara solo ve y cambia los archivos que ella misma crea (su carpeta de copias).
// Se sube por partes (las copias pueden pesar cientos de MB) y se dejan solo las 4 más nuevas.
import { prepareDrive, requestDriveAccess } from '../../account/google';
import { readSession } from '../../account/session';
import { GOOGLE_CLIENT_ID } from '../../config/google';
import { backupsToDelete, DRIVE_FOLDER, type DriveFile } from '../../core/drive-backup';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const CHUNK = 8 * 1024 * 1024;

export type DriveFailure = 'sin-cuenta' | 'cancelado' | 'sin-api' | 'red';

export class DriveError extends Error {
  constructor(readonly kind: DriveFailure) {
    super(kind);
  }
}

/** Solo con cuenta de Google (en la web o en la app de PC). */
export function driveAvailable(): boolean {
  return readSession()?.kind === 'google';
}

/** Llamar al mostrar el botón, para que el clic pueda abrir la ventana de Google sin esperar. */
export function warmDrive(): void {
  if (!window.noxaraEscritorio?.permisoDrive && driveAvailable()) {
    const session = readSession();
    void prepareDrive(session?.kind === 'google' ? session.email : undefined).catch(() => undefined);
  }
}

/** El permiso de Drive (pide la cuenta la primera vez). Llamar desde un clic. */
export async function driveToken(): Promise<string> {
  if (!driveAvailable()) throw new DriveError('sin-cuenta');
  try {
    const bridge = window.noxaraEscritorio;
    if (bridge?.permisoDrive) return await bridge.permisoDrive(GOOGLE_CLIENT_ID);
    return await requestDriveAccess();
  } catch {
    throw new DriveError('cancelado');
  }
}

async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  } catch {
    throw new DriveError('red');
  }
  if (response.status === 401) throw new DriveError('cancelado');
  if (response.status === 403) throw new DriveError('sin-api');
  if (!response.ok) throw new DriveError('red');
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function folderId(token: string): Promise<string> {
  const query = encodeURIComponent(`name='${DRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const found = await call<{ files: { id: string }[] }>(token, `${API}/files?q=${query}&fields=files(id)&spaces=drive`);
  if (found.files[0]) return found.files[0].id;
  const created = await call<{ id: string }>(token, `${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return created.id;
}

/** Sube la copia a la carpeta de Noxara y borra las que sobran. */
export async function uploadBackup(token: string, blob: Blob, name: string, onProgress?: (done: number, total: number) => void): Promise<void> {
  const parent = await folderId(token);
  let start: Response;
  try {
    start = await fetch(`${UPLOAD}?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/zip',
        'X-Upload-Content-Length': String(blob.size),
      },
      body: JSON.stringify({ name, parents: [parent], mimeType: 'application/zip' }),
    });
  } catch {
    throw new DriveError('red');
  }
  const session = start.headers.get('Location');
  if (!start.ok || !session) throw new DriveError(start.status === 403 ? 'sin-api' : 'red');
  for (let offset = 0; offset < blob.size || offset === 0; offset += CHUNK) {
    const end = Math.min(blob.size, offset + CHUNK);
    let response: Response;
    try {
      response = await fetch(session, {
        method: 'PUT',
        headers: { 'Content-Range': `bytes ${offset}-${Math.max(offset, end - 1)}/${blob.size}` },
        body: blob.slice(offset, end),
      });
    } catch {
      throw new DriveError('red');
    }
    if (!(response.ok || response.status === 308)) throw new DriveError('red');
    onProgress?.(end, blob.size);
    if (end >= blob.size) break;
  }
  const query = encodeURIComponent(`'${parent}' in parents and trashed=false and mimeType='application/zip'`);
  const list = await call<{ files: DriveFile[] }>(token, `${API}/files?q=${query}&fields=files(id,name,createdTime)&pageSize=100`);
  for (const file of backupsToDelete(list.files)) await call(token, `${API}/files/${file.id}`, { method: 'DELETE' }).catch(() => undefined);
}

