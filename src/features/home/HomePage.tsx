import { ArrowRight, PenLine, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { paths } from '../../app/paths';
import { findPreset, presetPixels } from '../../core/document/sizes';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { SectionLabel } from '../../ui/Bits';
import { ButtonLink } from '../../ui/Button';
import { useBusy, usePageTitle } from '../../ui/hooks';
import { DownloadWindowsDetail, DownloadWindowsLink } from '../desktop/DownloadWindows';
import { AssetImage } from '../library/AssetImage';
import { InstallAppButton } from '../pwa/InstallApp';
import { activeProjects, inMode, recentProjects } from '../projects/filtering';
import { useAppMode } from '../../state/mode';
import { MODE_HOME_PRESETS, MODE_TEMPLATE_CATEGORIES } from '../../core/modes';
import { OpenProjectButton } from '../projects/OpenProjectButton';
import { createFromPreset, presetDetail, presetLabel } from '../projects/presets';
import { ProjectStrip } from '../projects/ProjectTile';
import { SheetButton } from '../projects/SheetButton';
import { TEMPLATES, type TemplateEntry } from '../templates/catalog';
import { TemplateDialog, TemplateTile } from '../templates/TemplateTile';
import { MODE_ICONS } from '../lobby/LobbyPage';
import { OfficeStart } from '../office/OfficeStart';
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

/** Versión 1.2.3: encabezado del modo, más limpio que la portada grande de antes. */
function ModeHeader() {
  const mode = useAppMode((state) => state.mode) ?? 'venta';
  const Icon = MODE_ICONS[mode];
  return (
    <section className="mode-header mt-6 mb-2 flex flex-wrap items-end gap-6 md:mt-10">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="lobby-icon" aria-hidden>
          <Icon size={26} strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t.lobby.modes[mode].title}</h1>
          <p className="mt-1 text-sm text-muted">{t.lobby.modes[mode].body}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mode !== 'oficina' && (
          <ButtonLink variant="primary" to={paths.create}>
            <PenLine size={16} aria-hidden />
            {t.top.create}
          </ButtonLink>
        )}
        <OpenProjectButton />
      </div>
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

function Formats() {
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const mode = useAppMode((state) => state.mode) ?? 'venta';
  const presets = MODE_HOME_PRESETS[mode].map(findPreset).filter((preset) => preset !== undefined);
  return (
    <section className="border-t border-line py-8" data-guia="formatos">
      <SectionHead title={t.home.formats} to={paths.create} linkLabel={t.home.allFormats} />
      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pt-1 pb-2 md:mx-0 md:px-0">
        {presets.map((preset) => (
          <SheetButton
            key={preset.id}
            {...presetPixels(preset)}
            label={presetLabel(preset)}
            detail={presetDetail(preset)}
            disabled={busy}
            onClick={() => void run(() => createFromPreset(preset, navigate))}
          />
        ))}
        <Link to={`${paths.create}#personalizado`} className="sheet-button flex w-36 flex-none flex-col items-start gap-3">
          <span className="flex h-[108px] items-end">
            <span aria-hidden className="sheet block size-[84px] border-dashed! bg-transparent!" />
          </span>
          <span>
            <span className="block text-sm leading-tight font-medium">{t.home.customFormat}</span>
            <span className="mt-0.5 block text-xs text-muted">{t.home.customFormatHint}</span>
          </span>
        </Link>
      </div>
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
      <ModeHeader />
      {mode === 'oficina' && <OfficeStart />}
      <Formats />
      <Recent />
      <Templates />
      {mode === 'venta' && <LibraryAndTools />}
      <GetTheApp />
    </div>
  );
}
