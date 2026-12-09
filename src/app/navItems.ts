import { FolderOpen, Home, Images, LayoutGrid, LayoutTemplate, SlidersHorizontal, Trash2, Wrench, type LucideIcon } from 'lucide-react';
import { t } from '../i18n/es-MX';
import { paths } from './paths';

export interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const MAIN_NAV: readonly NavEntry[] = [
  { to: paths.home, label: t.nav.home, icon: Home, end: true },
  { to: paths.projects, label: t.nav.projects, icon: FolderOpen },
  { to: paths.templates, label: t.nav.templates, icon: LayoutTemplate },
  { to: paths.library, label: t.nav.library, icon: Images },
  { to: paths.tools, label: t.nav.tools, icon: Wrench },
];

/** Versión 1.2.3: regresa a los cuatro modos. */
export const MENU_NAV: NavEntry = { to: paths.lobby, label: t.nav.menu, icon: LayoutGrid, end: true };

export const TRASH_NAV: NavEntry = { to: paths.trash, label: t.nav.trash, icon: Trash2 };
export const SETTINGS_NAV: NavEntry = { to: paths.settings, label: t.nav.settings, icon: SlidersHorizontal };
