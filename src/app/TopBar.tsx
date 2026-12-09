import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AccountChip } from '../account/AccountSection';
import { AssistantButton } from '../features/assistant/AssistantButton';
import { OpenProjectButton } from '../features/projects/OpenProjectButton';
import { ThemeGear } from '../features/themes/ThemeGear';
import { t } from '../i18n/es-MX';
import { NoxaraMark } from '../ui/Bits';
import { ButtonLink } from '../ui/Button';
import { GlobalSearch } from './GlobalSearch';
import { paths } from './paths';

export function TopBar() {
  return (
    <header className="app-bar flex h-14 flex-none items-center gap-3 px-4 md:px-6">
      <Link to={paths.home} aria-label={t.top.homeLink} className="flex-none md:hidden">
        <NoxaraMark size={30} />
      </Link>
      <GlobalSearch />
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
