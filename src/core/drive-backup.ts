// Versión 1.2.5: copia de seguridad en Google Drive. Qué copias viejas se borran. Puro.

export const DRIVE_FOLDER = 'NOXARA STUDIO - copias';
/** Cuántas copias se guardan en Drive (las más nuevas). */
export const DRIVE_KEEP = 4;

export interface DriveFile {
  id: string;
  name: string;
  createdTime: string;
}

/** Las copias que sobran: todas menos las `keep` más nuevas. */
export function backupsToDelete(files: readonly DriveFile[], keep = DRIVE_KEEP): DriveFile[] {
  return [...files].sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime)).slice(keep);
}
