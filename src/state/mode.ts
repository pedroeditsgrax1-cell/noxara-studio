// Modo en uso (versión 1.2.3): se elige en el menú principal al entrar. Se recuerda solo durante
// la sesión de la pestaña (al recargar se sigue en el mismo modo; al abrir la app de nuevo, menú).
import { create } from 'zustand';
import { isAppMode, type AppMode } from '../core/modes';
import { setCreationMode } from '../storage/projects';

const KEY = 'noxara:modo';

function readMode(): AppMode | null {
  try {
    const value = sessionStorage.getItem(KEY);
    return isAppMode(value) ? value : null;
  } catch {
    return null;
  }
}

const initial = readMode();
setCreationMode(initial);

export const useAppMode = create<{ mode: AppMode | null }>(() => ({ mode: initial }));

export function setAppMode(mode: AppMode | null): void {
  try {
    if (mode) sessionStorage.setItem(KEY, mode);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento de sesión, el modo vive solo en memoria.
  }
  setCreationMode(mode);
  useAppMode.setState({ mode });
}
