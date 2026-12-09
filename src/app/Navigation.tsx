import { Link, NavLink } from 'react-router-dom';
import { t } from '../i18n/es-MX';
import { useData } from '../state/data';
import { useAppMode } from '../state/mode';
import { cn } from '../ui/cn';
import { NoxaraMark } from '../ui/Bits';
import { mainNavFor, MENU_NAV, SETTINGS_NAV, TRASH_NAV, type NavEntry } from './navItems';
import { paths } from './paths';

function RailLink({ entry, ariaLabel }: { entry: NavEntry; ariaLabel?: string }) {
  const Icon = entry.icon;
  return (
    <NavLink
      to={entry.to}
      end={entry.end}
      aria-label={ariaLabel}
      className="nav-item w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium"
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden />
      {entry.label}
    </NavLink>
  );
}

/** Riel lateral compacto para pantallas medianas y grandes. */
export function SideNav() {
  const trashed = useData((state) => state.projects.filter((project) => project.trashedAt !== null).length);
  const nav = mainNavFor(useAppMode((state) => state.mode));
  return (
    <aside className="rail hidden w-[84px] flex-none flex-col md:flex">
      <Link to={paths.home} aria-label={t.top.homeLink} className="flex h-14 flex-none items-center justify-center bg-ground">
        <NoxaraMark size={34} />
      </Link>
      <nav aria-label={t.nav.label} className="flex flex-1 flex-col justify-between gap-1 overflow-y-auto pb-3">
        <div className="flex flex-col gap-1">
          <RailLink entry={MENU_NAV} />
          {nav.map((entry) => (
            <RailLink key={entry.to} entry={entry} />
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <RailLink entry={TRASH_NAV} ariaLabel={trashed > 0 ? t.nav.trashCount(trashed) : undefined} />
          <RailLink entry={SETTINGS_NAV} />
        </div>
      </nav>
    </aside>
  );
}

/** En móvil la navegación pasa a una barra inferior. */
export function BottomNav() {
  const nav = mainNavFor(useAppMode((state) => state.mode));
  return (
    <nav
      aria-label={t.nav.label}
      className={cn('rail fixed inset-x-0 bottom-0 z-20 grid pb-[env(safe-area-inset-bottom)] md:hidden', nav.length > 5 ? 'grid-cols-6' : 'grid-cols-5')}
    >
      {nav.map((entry) => {
        const Icon = entry.icon;
        return (
          <NavLink
            key={entry.to}
            to={entry.to}
            end={entry.end}
            className="nav-item min-w-0 flex-col items-center gap-0.5 py-2 text-[10px] font-medium"
          >
            <Icon size={20} strokeWidth={1.75} aria-hidden />
            <span className="max-w-full truncate">{entry.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
