// Marco general: riel, barra superior y contenido.
import { AlertCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { startOnlineWatch } from '../features/orders/online';
import { AndroidUpdateBanner } from './AndroidUpdateBanner';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { GuestBanner } from '../account/AccountSection';
import { t } from '../i18n/es-MX';
import { refreshData, useData } from '../state/data';
import { useAppMode } from '../state/mode';
import { paths } from './paths';
import { errorMessage } from '../state/toasts';
import { Button } from '../ui/Button';
import { BottomNav, SideNav } from './Navigation';
import { TopBar } from './TopBar';

function StorageBanner() {
  const status = useData((state) => state.status);
  const error = useData((state) => state.error);
  if (status !== 'error') return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2 text-sm md:px-6">
      <AlertCircle size={16} aria-hidden className="text-soft" />
      <p className="flex-1">{errorMessage(error)}</p>
      <Button variant="outline" onClick={() => void refreshData()}>
        {t.storageBanner.retry}
      </Button>
    </div>
  );
}

export function Shell() {
  const mainRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const firstRender = useRef(true);
  const mode = useAppMode((state) => state.mode);

  // Versión 1.2.3: revisa la página de pedidos (si está conectada) para el numerito de Pedidos.
  useEffect(() => {
    if (mode === 'venta') startOnlineWatch();
  }, [mode]);

  // Al cambiar de pantalla: arriba del todo y el foco en el contenido nuevo.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  // Versión 1.2.3: sin modo elegido (por ejemplo, un enlace directo), primero el menú principal.
  if (!mode) return <Navigate to={paths.lobby} replace />;

  return (
    <div className="flex h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-invert focus:px-3 focus:py-2 focus:text-on-invert"
      >
        {t.common.skipToContent}
      </a>
      <SideNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <AndroidUpdateBanner />
        <GuestBanner />
        <StorageBanner />
        <main ref={mainRef} id="contenido" tabIndex={-1} className="app-main flex-1 overflow-y-auto pb-16 md:pb-0">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
