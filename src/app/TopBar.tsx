import { ChevronLeft, Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { AccountChip } from '../account/AccountSection';
import { AssistantButton } from '../features/assistant/AssistantButton';
import { OpenProjectButton } from '../features/projects/OpenProjectButton';
import { ThemeGear } from '../features/themes/ThemeGear';
import { t } from '../i18n/es-MX';
import { NoxaraMark } from '../ui/Bits';
import { ButtonLink } from '../ui/Button';
import { useAppMode } from '../state/mode';
import { GlobalSearch } from './GlobalSearch';
import { paths } from './paths';

/** Versión 1.2.3: en qué modo se está y la flecha para volver al menú principal. */
function ModeChip() {
  const mode = useAppMode((state) => state.mode);
  if (!mode) return null;
  return (
    <Link to={paths.lobby} className="mode-chip" title={t.nav.menu} data-volver-menu="">
      <ChevronLeft size={15} aria-hidden />
      <span className="sr-only">{t.nav.menu}: </span>
      <span>{t.lobby.modes[mode].short}</span>
    </Link>
  );
}

export function TopBar() {
  // En el inicio el buscador grande ya está al centro (versión 1.2.3).
  const onHome = useLocation().pathname === paths.home;
  return (
    <header className="app-bar flex h-14 flex-none items-center gap-3 px-4 md:px-6">
      <Link to={paths.home} aria-label={t.top.homeLink} className="flex-none md:hidden">
        <NoxaraMark size={30} />
      </Link>
      <ModeChip />
      {onHome ? <span className="flex-1" /> : <GlobalSearch />}
      <div className="ml-auto flex flex-none items-center gap-2">
        <AssistantButton className="text-muted hover:text-content" />
        <ThemeGear className="px-1.5 text-muted hover:text-content" labelClassName="hidden text-sm lg:inline" />
        <div className="hidden sm:block">
          <OpenProjectButton />
        </div>
        <ButtonLink variant="primary" to={paths.create} aria-label={t.top.create} className="px-3! sm:px-5!" data-guia="crear">
          <Plus size={16} aria-hidden />
          <span className="hidden sm:inline">{t.top.create}</span>
        </ButtonLink>
        <AccountChip />
      </div>
    </header>
  );
}
