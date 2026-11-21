import '@fontsource-variable/inter';
import '@fontsource-variable/sora';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { startPwa } from './pwa/register';
import { startSettings } from './state/settings';

// App instalable y sin conexión (bloque 6): solo en la versión compilada y fuera de Windows.
startPwa();

function render(): void {
  const root = document.getElementById('root');
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

// Las preferencias se aplican antes de pintar. Si fallan, la app abre con las predeterminadas
// y el aviso de almacenamiento del marco explica el problema.
void startSettings().catch(() => undefined).finally(render);
