// Lleva un tema al documento y deja la copia que lee el script de arranque de index.html.
import { DEFAULT_THEME_ID, isThemeId, tokenVariable, type Theme, type ThemeId } from './themes';

export const BOOT_KEY = 'noxara-tema';

/** La misma forma lee el script de index.html: si cambia, hay que cambiarlo también. */
interface BootCopy {
  id: ThemeId;
  ground: string;
  kind: Theme['kind'];
}

/** Tema de la última visita. Un dato raro o un almacén bloqueado dan NOXARA. */
export function readBootThemeId(): ThemeId {
  try {
    const saved = JSON.parse(localStorage.getItem(BOOT_KEY) ?? 'null') as Partial<BootCopy> | null;
    return isThemeId(saved?.id) ? saved.id : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

function writeBootCopy(theme: Theme): void {
  const copy: BootCopy = { id: theme.id, ground: theme.tokens.ground, kind: theme.kind };
  try {
    localStorage.setItem(BOOT_KEY, JSON.stringify(copy));
  } catch {
    // Almacén bloqueado o lleno: se pierde la copia rápida, no la preferencia.
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [token, value] of Object.entries(theme.tokens)) root.style.setProperty(tokenVariable(token), value);
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.kind;
  root.style.backgroundColor = theme.tokens.ground;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.tokens.ground);
  writeBootCopy(theme);
}
