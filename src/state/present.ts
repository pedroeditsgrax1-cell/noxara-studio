// Modo presentación (Etapa 8): si está abierto, desde qué página y con qué vista.
import { create } from 'zustand';

export interface PresentState {
  open: boolean;
  /** Página con la que empieza (índice desde 0). */
  startIndex: number;
  /** Vista del presentador: diapositiva, la siguiente, notas y tiempo. */
  presenter: boolean;
  /** La presentación pidió la pantalla completa y el navegador la concedió. */
  fullscreen: boolean;
}

export const usePresent = create<PresentState>(() => ({ open: false, startIndex: 0, presenter: false, fullscreen: false }));

/**
 * Abre la presentación. La pantalla completa se pide aquí, dentro del clic o la tecla de la
 * persona: el navegador solo la concede durante un gesto suyo.
 */
export function startPresentation(startIndex: number): void {
  usePresent.setState({ open: true, startIndex: Math.max(0, startIndex), fullscreen: false });
  const root = typeof document === 'undefined' ? null : document.documentElement;
  if (root && !document.fullscreenElement && typeof root.requestFullscreen === 'function') {
    root
      .requestFullscreen()
      .then(() => {
        if (usePresent.getState().open) usePresent.setState({ fullscreen: true });
        else void document.exitFullscreen().catch(() => undefined);
      })
      .catch(() => undefined);
  }
}

export function stopPresentation(): void {
  const { fullscreen } = usePresent.getState();
  usePresent.setState({ open: false, fullscreen: false });
  if (fullscreen && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

/** La preferencia del sistema o la de Configuración. */
export function prefersReducedMotion(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.reduceMotion === 'true') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
