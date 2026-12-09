// Versión 1.2.5: «Hay una nueva actualización». En la app de PC la avisa el programa (se descarga
// sola y se instala al decir que sí); en la web y en Android, el service worker (se activa y recarga).
// Si se dice «No», se sigue con la versión que se tiene y se vuelve a preguntar al abrir.
import { create } from 'zustand';
import { APP_VERSION } from '../../core/app-info';
import { isNewer } from '../../core/release-notes';
import { applyUpdate, checkForUpdate, usePwa } from '../../pwa/register';

export const RELEASES_PAGE = 'https://github.com/pedroeditsgrax1-cell/noxara-studio/releases';
const API = 'https://api.github.com/repos/pedroeditsgrax1-cell/noxara-studio/releases';

export interface UpdateOffer {
  kind: 'desktop' | 'web';
  /** Versión nueva (null si aún no se sabe). */
  version: string | null;
}

interface UpdateState {
  offer: UpdateOffer | null;
  open: boolean;
  /** Se dijo «Sí»: descargando o reiniciando. */
  applying: boolean;
}

export const useUpdate = create<UpdateState>(() => ({ offer: null, open: false, applying: false }));

export function releasePage(version: string | null): string {
  return version ? `${RELEASES_PAGE}/tag/v${version.replace(/^v/, '')}` : `${RELEASES_PAGE}/latest`;
}

export interface ReleaseNotes {
  version: string;
  body: string;
  url: string;
}

/** Las notas de una versión desde GitHub (o las de la más nueva). null si no hay internet. */
export async function fetchReleaseNotes(version: string | null): Promise<ReleaseNotes | null> {
  try {
    const response = await fetch(version ? `${API}/tags/v${version.replace(/^v/, '')}` : `${API}/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: string; body?: string; html_url?: string };
    return { version: (data.tag_name ?? '').replace(/^v/, ''), body: data.body ?? '', url: data.html_url ?? releasePage(version) };
  } catch {
    return null;
  }
}

function offer(next: UpdateOffer): void {
  const { offer: current } = useUpdate.getState();
  // La ventana se abre una vez por sesión; «No» la cierra hasta la próxima vez que se abra Noxara.
  if (current?.kind === next.kind && current.version === next.version) return;
  useUpdate.setState({ offer: next, open: true });
}

async function publishedVersion(): Promise<string | null> {
  try {
    const response = await fetch('/version.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const data = (await response.json()) as { version?: string };
    return typeof data.version === 'string' ? data.version : null;
  } catch {
    return null;
  }
}

/** Escucha al programa de PC y al service worker. Se llama una vez al arrancar. */
export function watchUpdates(): () => void {
  const bridge = typeof window !== 'undefined' ? window.noxaraEscritorio : undefined;
  if (bridge?.alHaberActualizacion) {
    return bridge.alHaberActualizacion((info) => {
      if (isNewer(info.version, APP_VERSION)) offer({ kind: 'desktop', version: info.version });
    });
  }
  const onWaiting = async (waiting: ServiceWorker | null) => {
    if (!waiting) return;
    const version = await publishedVersion();
    // Un arreglo sin número nuevo también se ofrece: solo que sin número.
    offer({ kind: 'web', version: version && isNewer(version, APP_VERSION) ? version : null });
  };
  void onWaiting(usePwa.getState().waiting);
  return usePwa.subscribe((state, previous) => {
    if (state.waiting && state.waiting !== previous.waiting) void onWaiting(state.waiting);
  });
}

/** «Sí, actualizar». */
export async function acceptUpdate(): Promise<void> {
  const { offer: current } = useUpdate.getState();
  if (!current) return;
  useUpdate.setState({ applying: true });
  if (current.kind === 'desktop') await window.noxaraEscritorio?.actualizarAhora?.();
  else await applyUpdate();
}

/** «No, ahora no»: se sigue igual; se vuelve a preguntar la próxima vez que se abra Noxara. */
export function declineUpdate(): void {
  useUpdate.setState({ open: false });
  usePwa.setState({ dismissed: true });
}

/** «Buscar actualizaciones» (Configuración). Devuelve si hay una nueva. */
export async function lookForUpdate(): Promise<'nueva' | 'al-dia' | 'error'> {
  const bridge = window.noxaraEscritorio;
  if (bridge?.buscarActualizacion) {
    const result = await bridge.buscarActualizacion();
    if (result.estado === 'nueva') {
      useUpdate.setState({ offer: { kind: 'desktop', version: result.version }, open: true });
      return 'nueva';
    }
    return result.estado === 'al-dia' || result.estado === 'sin-actualizador' ? 'al-dia' : 'error';
  }
  await checkForUpdate();
  // El service worker tarda un momento en bajar la versión nueva.
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const waiting = usePwa.getState().waiting;
  if (waiting) {
    const version = await publishedVersion();
    useUpdate.setState({ offer: { kind: 'web', version: version && isNewer(version, APP_VERSION) ? version : null }, open: true });
    return 'nueva';
  }
  return 'al-dia';
}
