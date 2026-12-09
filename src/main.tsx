import '@fontsource-variable/inter';
import '@fontsource-variable/sora';
import './styles/global.css';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { startPwa } from './pwa/register';
import { showBootTheme, startSettings } from './state/settings';
import { readBridgeFlagFromUrl } from './bridge/bridge-state';
import { startMcpBridge } from './bridge/mcp-bridge';
import { DesktopLoginPage } from './account/DesktopLoginPage';
import { WelcomeScreen } from './account/WelcomeScreen';
import { desktopLoginRequest } from './account/google';
import { databaseFor, readSession } from './account/session';
import { googleConfigured } from './config/google';
import { isAndroidApp, isDesktopApp } from './config/links';
import { setDatabaseName } from './storage/db';

// App instalable y sin conexión (bloque 6): solo en la versión compilada y fuera de Windows.
startPwa();

function mount(node: ReactNode): void {
  const root = document.getElementById('root');
  if (root) createRoot(root).render(<StrictMode>{node}</StrictMode>);
}

function startApp(): void {
  // Conexión con apps de IA por MCP (opcional): solo se activa si la persona la enciende.
  readBridgeFlagFromUrl();
  startMcpBridge();
  // Las preferencias se aplican antes de pintar. Si fallan, la app abre con las predeterminadas
  // y el aviso de almacenamiento del marco explica el problema.
  void startSettings()
    .catch(() => undefined)
    .finally(() => mount(<App />));
}

// Versión 1.2.2: cuentas de Google e invitado. Sin ID de cliente configurado, todo sigue como antes.
const desktopLogin = isDesktopApp() ? null : desktopLoginRequest(window.location.search);
if (isAndroidApp()) {
  // Versión 1.2.3: en la app de Android, directo a Noxara con los datos del teléfono.
  startApp();
} else if (desktopLogin && googleConfigured()) {
  showBootTheme();
  mount(<DesktopLoginPage request={desktopLogin} />);
} else if (googleConfigured()) {
  const session = readSession();
  if (session) {
    setDatabaseName(databaseFor(session));
    startApp();
  } else {
    showBootTheme();
    mount(<WelcomeScreen />);
  }
} else {
  startApp();
}
