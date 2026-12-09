// Menú principal (versión 1.2.3): al entrar se elige para qué se va a usar NOXARA STUDIO. Cada
// modo tiene sus proyectos, sus tamaños y sus plantillas. El logo de arriba lleva al inicio del
// modo y «Menú principal» regresa aquí.
import { BriefcaseBusiness, Clapperboard, Gamepad2, Palette, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccountChip } from '../../account/AccountSection';
import { readSession } from '../../account/session';
import { paths } from '../../app/paths';
import { APP_MODES, modeOfProject, type AppMode } from '../../core/modes';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { setAppMode } from '../../state/mode';
import { NoxaraMark } from '../../ui/Bits';
import { usePageTitle } from '../../ui/hooks';

export const MODE_ICONS: Record<AppMode, LucideIcon> = { venta: Palette, video: Clapperboard, oficina: BriefcaseBusiness, roblox: Gamepad2 };

export function LobbyPage() {
  usePageTitle(t.lobby.pageTitle);
  const navigate = useNavigate();
  const projects = useData((state) => state.projects);
  const counts = useMemo(() => {
    const result: Record<AppMode, number> = { venta: 0, video: 0, oficina: 0, roblox: 0 };
    for (const project of projects) if (project.trashedAt === null) result[modeOfProject(project)] += 1;
    return result;
  }, [projects]);
  const session = readSession();
  const name = session?.kind === 'google' ? session.name.split(' ')[0] : null;

  const choose = (mode: AppMode) => {
    setAppMode(mode);
    navigate(paths.home);
  };

  return (
    <div className="lobby min-h-dvh" data-menu-principal="">
      <header className="mx-auto flex w-full max-w-5xl items-center gap-3 px-5 pt-6 md:px-8 md:pt-10">
        <NoxaraMark size={36} />
        <span className="text-sm font-semibold tracking-[0.2em]">NOXARA STUDIO</span>
        <span className="ml-auto" />
        <AccountChip />
      </header>
      <main className="mx-auto w-full max-w-5xl px-5 pt-10 pb-16 md:px-8 md:pt-16">
        <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{name ? t.lobby.greeting(name) : t.lobby.title}</h1>
        <p className="mt-3 max-w-xl text-base text-muted">{t.lobby.lead}</p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {APP_MODES.map((mode) => {
            const Icon = MODE_ICONS[mode];
            return (
              <li key={mode}>
                <button type="button" className={`lobby-card lobby-${mode}`} onClick={() => choose(mode)} data-modo={mode}>
                  <span className="lobby-icon" aria-hidden>
                    <Icon size={26} strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-xl font-semibold">{t.lobby.modes[mode].title}</span>
                    <span className="mt-1 block text-sm text-muted">{t.lobby.modes[mode].body}</span>
                    {counts[mode] > 0 && <span className="mt-3 block text-xs text-soft">{t.lobby.count(counts[mode])}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
