import { Download } from 'lucide-react';
import { isDesktopApp, RELEASES_URL, WINDOWS_DOWNLOAD_URL } from '../../config/links';
import { t } from '../../i18n/es-MX';
import { SectionLabel } from '../../ui/Bits';
import { cn } from '../../ui/cn';
import { InstallAppButton } from '../pwa/InstallApp';

/** Enlace de descarga del instalador. No se muestra dentro de la propia app de escritorio. */
export function DownloadWindowsLink({ className }: { className?: string }) {
  if (isDesktopApp()) return null;
  return (
    <a
      href={WINDOWS_DOWNLOAD_URL}
      rel="noopener"
      data-guia="windows"
      aria-describedby="descarga-windows-detalle"
      className={cn(
        'inline-flex min-h-10 items-center gap-2 border border-control px-4 text-sm font-medium whitespace-nowrap',
        'text-content transition-colors duration-150 hover:border-highlight',
        className,
      )}
    >
      <Download size={16} aria-hidden />
      {t.desktop.download}
    </a>
  );
}

export function DownloadWindowsDetail({ className }: { className?: string }) {
  if (isDesktopApp()) return null;
  return (
    <span id="descarga-windows-detalle" className={cn('text-xs', className)}>
      {t.desktop.detail}
    </span>
  );
}

/** Sección de Configuración. */
export function DesktopAppSection() {
  if (isDesktopApp()) return null;
  return (
    <section>
      <SectionLabel>{t.desktop.title}</SectionLabel>
      <p className="mt-4 text-sm">{t.desktop.body}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <DownloadWindowsLink />
        <DownloadWindowsDetail className="text-muted" />
        <InstallAppButton />
      </div>
      <p className="mt-3 text-xs text-muted">{t.desktop.smartScreen}</p>
      <a href={RELEASES_URL} target="_blank" rel="noopener" className="mt-2 inline-block text-xs text-muted underline hover:text-content">
        {t.desktop.releases}
      </a>
    </section>
  );
}
