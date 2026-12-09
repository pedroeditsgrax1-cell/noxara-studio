import {
  ArrowRight,
  BadgeCheck,
  Camera,
  Clapperboard,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  MonitorPlay,
  MoreHorizontal,
  PanelTop,
  Presentation,
  RectangleVertical,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Square,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GlobalSearch } from '../../app/GlobalSearch';
import { paths } from '../../app/paths';
import { findPreset } from '../../core/document/sizes';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { SectionLabel } from '../../ui/Bits';
import { useBusy, usePageTitle } from '../../ui/hooks';
import { DownloadWindowsDetail, DownloadWindowsLink } from '../desktop/DownloadWindows';
import { AssetImage } from '../library/AssetImage';
import { InstallAppButton } from '../pwa/InstallApp';
import { activeProjects, inMode, recentProjects } from '../projects/filtering';
import { useAppMode } from '../../state/mode';
import { MODE_HOME_PRESETS, MODE_TEMPLATE_CATEGORIES } from '../../core/modes';
import { createFromPreset, presetDetail, presetLabel } from '../projects/presets';
import { ProjectStrip } from '../projects/ProjectTile';
import { TEMPLATES, type TemplateEntry } from '../templates/catalog';
import { TemplateDialog, TemplateTile } from '../templates/TemplateTile';
import { MODE_ICONS } from '../lobby/LobbyPage';
import { OfficeStart } from '../office/OfficeStart';
import { BackupReminder } from '../settings/BackupReminder';
import { TOOL_STAGES } from '../tools/catalog';

// Las etapas de imagen más recientes y la siguiente: así «Mejorar y ampliar» y el apartado de IA quedan a mano.
const NEXT_STAGES = TOOL_STAGES.filter((stage) => stage.stage >= 5).slice(0, 4);

function SectionHead({ title, to, linkLabel }: { title: string; to: string; linkLabel: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <SectionLabel>{title}</SectionLabel>
      <Link to={to} className="inline-flex items-center gap-1 text-xs text-muted hover:text-content">
        {linkLabel}
        <ArrowRight size={13} aria-hidden />
      </Link>
    </div>
  );
}

/** Icono de cada formato en la fila del inicio. */
const PRESET_ICONS: Record<string, LucideIcon> = {
  'doc-letter': FileText,
  square: Square,
  'post-portrait': RectangleVertical,
  story: Smartphone,
  'poster-a3': ImageIcon,
  'photo-4x6': Camera,
  'video-vertical': Smartphone,
  'video-horizontal': MonitorPlay,
  'youtube-thumb': Clapperboard,
  'channel-cover': PanelTop,
  'slides-16-9': Presentation,
  'slides-4-3': Presentation,
  'roblox-icon': Gamepad2,
  'roblox-thumbnail': MonitorPlay,
  'roblox-badge': BadgeCheck,
  'roblox-shirt': Shirt,
  'roblox-tshirt': Shirt,
};

/**
 * Versión 1.2.3, como Canva: la pregunta grande, el buscador al centro y una fila de formatos
 * con icono que crean el diseño con un clic.
 */
function ModeHero() {
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const mode = useAppMode((state) => state.mode) ?? 'venta';
  const Icon = MODE_ICONS[mode];
  const presets = MODE_HOME_PRESETS[mode].map(findPreset).filter((preset) => preset !== undefined);
  return (
    <section className="home-hero mt-4 mb-6 px-4 pt-10 pb-8 text-center md:mt-6 md:pt-14" data-guia="formatos">
      <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-highlight uppercase">
        <Icon size={15} aria-hidden />
        {t.lobby.modes[mode].title}
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">{t.lobby.questions[mode]}</h1>
      <div className="mt-6 flex justify-center">
        <GlobalSearch large />
      </div>
      {mode !== 'oficina' && (
        <ul className="format-row mx-auto mt-8 flex max-w-5xl flex-wrap justify-center gap-x-2 gap-y-4">
          {presets.map((preset) => {
            const PresetIcon = PRESET_ICONS[preset.id] ?? Square;
            return (
              <li key={preset.id}>
                <button type="button" className="format-icon" disabled={busy} onClick={() => void run(() => createFromPreset(preset, navigate))} title={presetDetail(preset)}>
                  <span className="format-icon-tile" aria-hidden>
                    <PresetIcon size={24} strokeWidth={1.75} />
                  </span>
                  <span className="format-icon-label">{presetLabel(preset)}</span>
                </button>
              </li>
            );
          })}
          <li>
            <Link to={paths.create} className="format-icon">
              <span className="format-icon-tile is-more" aria-hidden>
                <MoreHorizontal size={24} strokeWidth={1.75} />
              </span>
              <span className="format-icon-label">{t.lobby.allFormats}</span>
            </Link>
          </li>
        </ul>
      )}
    </section>
  );
}

/** Descargas de la app, discretas al final del inicio. */
function GetTheApp() {
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-6 text-sm">
      <DownloadWindowsLink className="min-h-9 px-3" />
      <DownloadWindowsDetail />
      <InstallAppButton className="min-h-9 px-3" />
      <Link to={paths.settings} className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted hover:text-content">
        <SlidersHorizontal size={14} aria-hidden />
        {t.home.settingsLink}
      </Link>
    </section>
  );
}

function Recent() {
  const status = useData((state) => state.status);
  const allProjects = useData((state) => state.projects);
  const mode = useAppMode((state) => state.mode);
  const projects = useMemo(() => inMode(allProjects, mode), [allProjects, mode]);
  const recent = useMemo(() => recentProjects(projects, 8), [projects]);
  const favorites = useMemo(() => activeProjects(projects).filter((project) => project.favorite), [projects]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 border-t border-line py-8">
      <section>
        <SectionHead title={t.home.recent} to={paths.projects} linkLabel={t.home.viewAllProjects} />
        {status !== 'loading' && recent.length === 0 && (
          <div className="border-l-2 border-accent py-2 pl-5">
            <p className="text-base font-semibold">{t.home.recentEmptyTitle}</p>
            <p className="mt-1 max-w-md text-sm text-muted">{t.home.recentEmptyBody}</p>
          </div>
        )}
        {recent.length > 0 && <ProjectStrip projects={recent} />}
      </section>
      <section>
        <SectionHead title={t.home.favorites} to={`${paths.projects}?favoritos=1`} linkLabel={t.home.viewAllProjects} />
        {favorites.length === 0 ? (
          <p className="text-sm text-muted">{t.home.favoritesEmpty}</p>
        ) : (
          <ProjectStrip projects={favorites} />
        )}
      </section>
    </div>
  );
}

function Templates() {
  const [selected, setSelected] = useState<TemplateEntry | null>(null);
  const mode = useAppMode((state) => state.mode) ?? 'venta';
  const featured = useMemo(() => {
    const categories = MODE_TEMPLATE_CATEGORIES[mode];
    return TEMPLATES.filter((template) => categories.includes(template.category)).slice(0, 5);
  }, [mode]);
  return (
    <section className="border-t border-line py-8">
      <SectionHead title={t.home.templates} to={paths.templates} linkLabel={t.home.allTemplates} />
      <ul className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {featured.map((template) => (
          <li key={template.id}>
            <TemplateTile template={template} onOpen={() => setSelected(template)} />
          </li>
        ))}
      </ul>
      {selected && <TemplateDialog template={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}

function LibraryAndTools() {
  const assets = useData((state) => state.assets);
  return (
    <div className="grid gap-10 border-t border-line py-8 md:grid-cols-2">
      <section>
        <SectionHead title={t.home.library} to={paths.library} linkLabel={t.home.openLibrary} />
        {assets.length === 0 ? (
          <p className="text-sm text-muted">{t.home.libraryEmpty}</p>
        ) : (
          <>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {assets.slice(0, 6).map((asset) => (
                <li key={asset.id} className="checker aspect-square overflow-hidden border border-line">
                  <AssetImage asset={asset} alt="" className="size-full object-contain" />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">{t.home.libraryCount(assets.length)}</p>
          </>
        )}
      </section>
      <section>
        <SectionHead title={t.home.tools} to={paths.tools} linkLabel={t.home.allTools} />
        <ul className="divide-y divide-line">
          {NEXT_STAGES.map((stage) => {
            const to = stage.tools.find((tool) => tool.to)?.to;
            return (
              <li key={stage.stage} className="py-2 text-sm">
                {to ? (
                  <Link to={to} className="group flex justify-between gap-4">
                    <span className="group-hover:text-soft">{stage.title}</span>
                    <span className="flex flex-none items-center gap-1 text-xs text-highlight">
                      {t.tools.available}
                      <ArrowRight size={13} aria-hidden />
                    </span>
                  </Link>
                ) : (
                  <span className="flex justify-between gap-4">
                    <span className="text-muted">{stage.title}</span>
                    <span className="flex-none text-xs text-muted">{t.tools.notAvailable(stage.stage)}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export function HomePage() {
  usePageTitle(t.nav.home);
  const mode = useAppMode((state) => state.mode) ?? 'venta';
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 md:px-8">
      <ModeHero />
      <BackupReminder />
      {mode === 'oficina' && <OfficeStart />}
      <Recent />
      <Templates />
      {mode === 'venta' && <LibraryAndTools />}
      <GetTheApp />
    </div>
  );
}
