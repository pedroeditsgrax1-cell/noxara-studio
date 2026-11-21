// Botón «Instalar app» y aviso de versión nueva (mejora, bloque 6).
import { MonitorSmartphone, RefreshCw, X } from 'lucide-react';
import { useId, useState } from 'react';
import { isDesktopApp } from '../../config/links';
import { t } from '../../i18n/es-MX';
import { applyUpdate, onAppleMobile, promptInstall, usePwa } from '../../pwa/register';
import { IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';

const LINK_CLASS = cn(
  'inline-flex min-h-10 items-center gap-2 border border-control px-4 text-sm font-medium whitespace-nowrap',
  'text-content transition-colors duration-150 hover:border-highlight',
);

/**
 * Solo aparece si el navegador deja instalar (Chrome, Edge, Android) o en iPhone/iPad, donde
 * explica cómo hacerlo desde Compartir. Oculto si ya está instalada o en el programa de Windows.
 */
export function InstallAppButton({ className }: { className?: string }) {
  const installEvent = usePwa((state) => state.installEvent);
  const installed = usePwa((state) => state.installed);
  const [open, setOpen] = useState(false);
  const stepsId = useId();
  if (isDesktopApp() || installed) return null;
  // En iPhone/iPad ningún navegador instala por su cuenta: siempre las instrucciones.
  if (installEvent && !onAppleMobile()) {
    return (
      <button type="button" className={cn(LINK_CLASS, className)} onClick={() => void promptInstall()} title={t.pwa.installDetail} data-instalar-app="">
        <MonitorSmartphone size={16} aria-hidden />
        {t.pwa.install}
      </button>
    );
  }
  if (!onAppleMobile()) return null;
  return (
    <span className="inline-flex flex-col items-start gap-2">
      <button type="button" className={cn(LINK_CLASS, className)} aria-expanded={open} aria-controls={stepsId} onClick={() => setOpen((value) => !value)} data-instalar-app="ios">
        <MonitorSmartphone size={16} aria-hidden />
        {t.pwa.install}
      </button>
      <span id={stepsId} hidden={!open} className="max-w-xs text-xs" role="note" aria-label={t.pwa.iosTitle}>
        {t.pwa.iosSteps}
      </span>
    </span>
  );
}

/** Aviso fijo abajo cuando hay una versión nueva descargada. */
export function UpdateBanner() {
  const waiting = usePwa((state) => state.waiting);
  const dismissed = usePwa((state) => state.dismissed);
  const [busy, setBusy] = useState(false);
  if (!waiting || dismissed) return null;
  // Mismos colores que los avisos (Toasts), ya medidos en los 12 temas; a la izquierda para no
  // pisarlos en computadora.
  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-rise fixed right-4 bottom-20 left-4 z-50 flex items-center gap-3 border border-accent bg-tint-strong py-2 pr-1 pl-3 text-sm sm:right-auto sm:w-96 md:bottom-4"
      data-version-nueva=""
    >
      <RefreshCw size={16} aria-hidden className="flex-none text-highlight" />
      <p className="min-w-0 flex-1 py-1">
        <span className="font-medium">{t.pwa.updateReady}</span>
        <span className="block text-xs">{t.pwa.updateDetail}</span>
      </p>
      <button
        type="button"
        className="min-h-9 border border-accent px-3 font-medium text-highlight hover:text-content disabled:opacity-60"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void applyUpdate();
        }}
        data-actualizar-app=""
      >
        {t.pwa.updateAction}
      </button>
      <IconButton label={t.pwa.updateLater} className="size-9!" onClick={() => usePwa.setState({ dismissed: true })}>
        <X size={14} aria-hidden />
      </IconButton>
    </div>
  );
}
