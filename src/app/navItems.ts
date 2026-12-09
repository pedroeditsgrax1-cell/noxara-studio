import { ClipboardList, FolderOpen, Home, Images, LayoutGrid, LayoutTemplate, SlidersHorizontal, Trash2, Wrench, type LucideIcon } from 'lucide-react';
import type { AppMode } from '../core/modes';
import { pedidos } from '../i18n/pedidos.es-MX';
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

/** Versión 1.2.3: pedidos, precios y catálogo; solo en Diseño y venta. */
export const ORDERS_NAV: NavEntry = { to: paths.orders, label: pedidos.nav, icon: ClipboardList };

/** El menú del modo: en Diseño y venta lleva Pedidos después de Proyectos. */
export function mainNavFor(mode: AppMode | null): readonly NavEntry[] {
  if (mode !== 'venta') return MAIN_NAV;
  return [...MAIN_NAV.slice(0, 2), ORDERS_NAV, ...MAIN_NAV.slice(2)];
}

/** Versión 1.2.3: regresa a los cuatro modos. */
export const MENU_NAV: NavEntry = { to: paths.lobby, label: t.nav.menu, icon: LayoutGrid, end: true };

export const TRASH_NAV: NavEntry = { to: paths.trash, label: t.nav.trash, icon: Trash2 };
export const SETTINGS_NAV: NavEntry = { to: paths.settings, label: t.nav.settings, icon: SlidersHorizontal };
