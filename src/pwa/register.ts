// App instalable (mejora, bloque 6): registro del service worker, aviso de versión nueva y
// botón «Instalar app». El service worker solo existe en la versión compilada (`dist/sw.js`):
// no se registra en `npm run dev` ni en el programa de Windows (`app://`).
import { create } from 'zustand';
import { isDesktopApp } from '../config/links';

/** El evento que da el navegador cuando la web se puede instalar (Chrome, Edge, Android). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  /** Hay instalación disponible (el navegador lanzó `beforeinstallprompt`). */
  installEvent: InstallPromptEvent | null;
  /** Abierta como app instalada (ventana propia). */
  installed: boolean;
  /** Versión nueva descargada que espera a «Actualizar». */
  waiting: ServiceWorker | null;
  /** La persona cerró el aviso de versión nueva (vuelve al recargar). */
  dismissed: boolean;
}

export const usePwa = create<PwaState>(() => ({ installEvent: null, installed: false, waiting: null, dismissed: false }));

/** Cada cuánto se busca una versión nueva mientras la app está abierta. */
const UPDATE_CHECK_MS = 30 * 60 * 1000;

/** Se registra el service worker: compilada, con soporte y fuera del programa de Windows. */
export function shouldRegister(env: { prod: boolean; protocol: string; supported: boolean }): boolean {
  return env.prod && env.supported && env.protocol !== 'app:';
}

/** iPhone o iPad (también el iPad que se presenta como Mac): se instala desde Compartir. */
export function isAppleMobile(userAgent: string, platform: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1);
}

export function onAppleMobile(): boolean {
  return typeof navigator !== 'undefined' && isAppleMobile(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
}

let registration: ServiceWorkerRegistration | null = null;
let updateRequested = false;

export function startPwa(): void {
  if (typeof window === 'undefined' || isDesktopApp()) return;
  watchInstall();
  if (!shouldRegister({ prod: import.meta.env.PROD, protocol: location.protocol, supported: 'serviceWorker' in navigator })) return;
  if (document.readyState === 'complete') void register();
  else window.addEventListener('load', () => void register(), { once: true });
}

function watchInstall(): void {
  const standalone = window.matchMedia('(display-mode: standalone)');
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  usePwa.setState({ installed: standalone.matches || iosStandalone });
  standalone.addEventListener('change', (event) => usePwa.setState({ installed: event.matches }));
  window.addEventListener('beforeinstallprompt', (event) => {
    // Se guarda para lanzarlo desde el botón «Instalar app» (y no con el aviso del navegador).
    event.preventDefault();
    usePwa.setState({ installEvent: event as InstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => usePwa.setState({ installEvent: null, installed: true }));
}

async function register(): Promise<void> {
  try {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  } catch {
    return; // Sin service worker la app funciona igual (solo no abre sin conexión).
  }
  const current = registration;
  const offer = (worker: ServiceWorker | null) => {
    // Solo hay «versión nueva» si ya había una controlando la página (la primera vez, no).
    if (worker && navigator.serviceWorker.controller) usePwa.setState({ waiting: worker, dismissed: false });
  };
  offer(current.waiting);
  current.addEventListener('updatefound', () => {
    const worker = current.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') offer(worker);
    });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) window.location.reload();
  });
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < UPDATE_CHECK_MS) return;
    lastCheck = Date.now();
    void current.update().catch(() => undefined);
  });
}

/** Busca una versión nueva ahora (la usan las pruebas y Configuración). */
export async function checkForUpdate(): Promise<void> {
  await registration?.update().catch(() => undefined);
}

/**
 * «Actualizar»: guarda lo pendiente, activa la versión nueva y recarga. Los proyectos
 * (IndexedDB) y los modelos (OPFS) no se tocan; solo cambia el código de la app.
 */
export async function applyUpdate(): Promise<void> {
  const worker = usePwa.getState().waiting;
  if (!worker) return;
  try {
    const session = await import('../state/editor/session');
    await session.flushNow();
  } catch {
    // Sin editor abierto no hay nada pendiente.
  }
  updateRequested = true;
  worker.postMessage({ type: 'NOXARA_ACTIVAR' });
  // Si el navegador no avisa del cambio, se recarga igual.
  window.setTimeout(() => window.location.reload(), 4000);
}

/** Abre el diálogo de instalación del navegador. */
export async function promptInstall(): Promise<void> {
  const event = usePwa.getState().installEvent;
  if (!event) return;
  await event.prompt();
  const choice = await event.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  // El evento solo sirve una vez; si se rechazó, el navegador volverá a ofrecerlo más tarde.
  usePwa.setState({ installEvent: null, ...(choice.outcome === 'accepted' ? { installed: true } : {}) });
}
