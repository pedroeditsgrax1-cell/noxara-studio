// Barra superior propia del editor, compacta para dejar el espacio al lienzo.
import { openPrintSheet } from '../print/state';
import { openBulk } from '../bulk/state';
import { openMockup } from '../mockups/state';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clapperboard,
  Copy,
  Download,
  FileDown,
  Grid3x3,
  History,
  Keyboard,
  LifeBuoy,
  LayoutTemplate,
  LoaderCircle,
  Mailbox,
  Magnet,
  Maximize,
  Minus,
  MoreHorizontal,
  Play,
  Plus,
  Proportions,
  Redo2,
  RotateCcw,
  Ruler,
  Rows3,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
  Undo2,
  Printer,
  Smartphone,
  Table,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { flushNow, getEngine, restoreStep, retrySave } from '../../state/editor/session';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { errorMessage } from '../../state/toasts';
import { updateSetting, useSettings } from '../../state/settings';
import { rulersKey, type EditorHelpers } from '../../storage/settings';
import type { ProjectMeta } from '../../storage/types';
import { IconButton } from '../../ui/Button';
import { useBusy } from '../../ui/hooks';
import { Menu, type MenuItem } from '../../ui/Menu';
import { duplicate, exportPagePng, restore, saveEditableFile, sendToTrash, toggleFavorite } from '../projects/actions';
import { startPresentation } from '../../state/present';
import { useAnimation } from '../../state/animation';
import { exitPreview } from '../timeline/controller';
import { saveAsTemplate } from '../templates/mine';
import { ThemeGear } from '../themes/ThemeGear';
import { AssistantButton } from '../assistant/AssistantButton';
import { openAssistant, openFeedback } from '../../state/assistant';
import { ProjectName } from './ProjectName';

const BAR_BUTTON = 'text-on-rail! hover:bg-accent! hover:text-on-accent! disabled:hover:bg-transparent! disabled:hover:text-on-rail!';

function SaveStatusBadge({ onConflict }: { onConflict: () => void }) {
  const status = useEditor((state) => state.saveStatus);
  const error = useEditor((state) => state.saveError);
  if (status === 'error') {
    return (
      <button type="button" className="save-badge save-badge-alert" title={errorMessage(error)} onClick={retrySave} data-guia="guardado">
        <AlertCircle size={14} aria-hidden />
        <span role="alert">{t.editor.save.error}</span>
      </button>
    );
  }
  if (status === 'conflict') {
    return (
      <button type="button" className="save-badge save-badge-alert" onClick={onConflict} data-guia="guardado">
        <AlertCircle size={14} aria-hidden />
        <span role="alert">{t.editor.save.conflict}</span>
      </button>
    );
  }
  const saved = status === 'saved';
  return (
    <span role="status" className="save-badge" data-status={saved ? 'guardado' : 'guardando'} data-guia="guardado">
      {saved ? <Check size={14} aria-hidden /> : <LoaderCircle size={14} aria-hidden className="animate-spin" />}
      <span className="hidden sm:inline">{saved ? t.editor.save.saved : t.editor.save.saving}</span>
    </span>
  );
}

function ZoomControls() {
  const zoom = useViewport((state) => state.zoom);
  const items: MenuItem[] = [
    { label: t.editor.zoom.fit, onSelect: () => getEngine()?.fit(), icon: <Maximize size={15} aria-hidden /> },
    ...[0.5, 1, 2].map((value) => ({
      label: `${value * 100} %`,
      onSelect: () => getEngine()?.setZoom(value),
    })),
  ];
  return (
    <div className="hidden items-center lg:flex">
      <IconButton label={t.editor.zoom.out} className={BAR_BUTTON} onClick={() => getEngine()?.zoomStep(-1)}>
        <Minus size={16} aria-hidden />
      </IconButton>
      <Menu
        label={t.editor.zoom.menu}
        items={items}
        trigger={<span data-zoom={zoom} className="w-14 text-center text-xs font-medium tabular-nums">{Math.round(zoom * 100)} %</span>}
        triggerClassName="h-9 hover:bg-accent hover:text-on-accent"
      />
      <IconButton label={t.editor.zoom.in} className={BAR_BUTTON} onClick={() => getEngine()?.zoomStep(1)}>
        <Plus size={16} aria-hidden />
      </IconButton>
    </div>
  );
}

function HelperToggle({ name, label, icon }: { name: keyof Omit<EditorHelpers, 'gridSize'>; label: string; icon: ReactNode }) {
  const active = useSettings((state) => state.editorHelpers[name]);
  const helpers = useSettings((state) => state.editorHelpers);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      className="helper-toggle"
      onClick={() => void updateSetting('editorHelpers', { ...helpers, [name]: !active })}
    >
      {icon}
    </button>
  );
}

function HelperToggles() {
  return (
    <div role="group" aria-label={t.editor.helpers.label} className="hidden items-center gap-0.5 xl:flex">
      <HelperToggle name="rulers" label={t.editor.helpers.rulers} icon={<Ruler size={16} aria-hidden />} />
      <HelperToggle name="guides" label={t.editor.helpers.guides} icon={<Rows3 size={16} aria-hidden />} />
      <HelperToggle name="grid" label={t.editor.helpers.grid} icon={<Grid3x3 size={16} aria-hidden />} />
      <HelperToggle name="snap" label={t.editor.helpers.snap} icon={<Magnet size={16} aria-hidden />} />
    </div>
  );
}

function helperMenuItems(helpers: EditorHelpers): MenuItem[] {
  const toggle = (name: keyof Omit<EditorHelpers, 'gridSize'>, label: string) => ({
    label: t.editor.helpers.toggle(label, helpers[name]),
    onSelect: () => void updateSetting('editorHelpers', { ...helpers, [name]: !helpers[name] }),
  });
  return [
    // En el celular las reglas tienen su propia preferencia (mejora, bloque 4).
    toggle(rulersKey(), t.editor.helpers.rulers),
    toggle('guides', t.editor.helpers.guides),
    toggle('grid', t.editor.helpers.grid),
    toggle('snap', t.editor.helpers.snap),
    toggle('safeZones', t.editor.helpers.safeZones),
  ];
}

function toggleTimeline(): void {
  const open = useAnimation.getState().open;
  getEngine()?.finishTextEditing();
  if (open) exitPreview();
  useAnimation.setState({ open: !open });
}

/** Abre o cierra la línea de tiempo (Etapa 9). Con nombre visible donde cabe (mejora, bloque 4). */
function TimelineToggle() {
  const open = useAnimation((state) => state.open);
  return (
    <button
      type="button"
      aria-pressed={open}
      aria-label={t.animation.timeline}
      title={open ? t.animation.closeTimeline : t.animation.openTimeline}
      className="helper-toggle bar-labelled max-sm:hidden!"
      data-abrir-linea-tiempo=""
      data-guia="linea-tiempo-boton"
      onClick={toggleTimeline}
    >
      <Clapperboard size={17} aria-hidden />
      <span className="bar-label" aria-hidden>
        {t.animation.timelineShort}
      </span>
    </button>
  );
}

export function EditorTopBar({ meta, onConflict }: { meta: ProjectMeta; onConflict: () => void }) {
  const navigate = useNavigate();
  const canUndo = useEditor((state) => state.canUndo);
  const canRedo = useEditor((state) => state.canRedo);
  const readOnly = useEditor((state) => state.readOnly);
  const helpers = useSettings((state) => state.editorHelpers);
  const trashed = meta.trashedAt !== null;
  const [exporting, runExport] = useBusy();

  const onExport = () =>
    void runExport(async () => {
      await flushNow();
      const state = useEditor.getState();
      const page = currentPage(state);
      if (state.doc && page) await exportPagePng(state.doc, page);
    });
  const openExport = () => {
    getEngine()?.finishTextEditing();
    useEditor.setState({ exportOpen: true });
  };
  const present = (fromStart: boolean) => {
    getEngine()?.finishTextEditing();
    const state = useEditor.getState();
    const index = fromStart ? 0 : Math.max(0, state.doc?.pages.findIndex((item) => item.id === state.pageId) ?? 0);
    startPresentation(index);
  };
  const onSaveTemplate = async () => {
    getEngine()?.finishTextEditing();
    const doc = useEditor.getState().doc;
    if (doc) await saveAsTemplate(doc, null);
  };
  const onSaveEditable = async () => {
    await flushNow();
    await saveEditableFile(meta);
  };
  const onDuplicate = async () => {
    await flushNow();
    const copy = await duplicate(meta);
    if (copy) navigate(paths.project(copy.id));
  };
  const onTrash = async () => {
    await flushNow();
    if (await sendToTrash(meta)) navigate(paths.projects);
  };

  const menu: MenuItem[] = [
    {
      label: t.editor.versions.title,
      icon: <History size={15} aria-hidden />,
      onSelect: () => useEditor.setState({ panelOpen: true, panelTab: 'versions' }),
    },
    ...(trashed
      ? [{ label: t.editor.restore, icon: <RotateCcw size={15} aria-hidden />, onSelect: () => void restore(meta.id) }]
      : [
          {
            label: t.projects.actions.duplicate,
            icon: <Copy size={15} aria-hidden />,
            onSelect: () => void onDuplicate(),
          },
          {
            // Mejora, bloque 5: otro formato como copia adaptada.
            label: t.redes.format.menu,
            icon: <Proportions size={15} aria-hidden />,
            onSelect: () => useEditor.setState({ formatOpen: true }),
          },
          {
            label: meta.favorite ? t.projects.actions.unfavorite : t.projects.actions.favorite,
            icon: <Star size={15} aria-hidden fill={meta.favorite ? 'currentColor' : 'none'} />,
            onSelect: () => void toggleFavorite(meta),
          },
          {
            label: t.projects.actions.export,
            icon: <Download size={15} aria-hidden />,
            onSelect: onExport,
          },
          {
            label: t.editor.exportMore,
            icon: <FileDown size={15} aria-hidden />,
            onSelect: openExport,
          },
          {
            // Versión 1.2.2: una página por renglón de una lista (cartas, etiquetas, gafetes…).
            label: 'Crear en lote desde una lista',
            icon: <Table size={15} aria-hidden />,
            onSelect: () => {
              getEngine()?.finishTextEditing();
              openBulk();
            },
          },
          {
            // Versión 1.2.2: la página en una chapa, carta, sticker, teléfono o cartel, para redes.
            label: 'Crear mockup para redes',
            icon: <Smartphone size={15} aria-hidden />,
            onSelect: () => {
              getEngine()?.finishTextEditing();
              openMockup();
            },
          },
          {
            // Versión 1.2.2: directo a la impresora, sin exportar un PDF antes (Ctrl+P).
            label: 'Imprimir (Ctrl+P)',
            icon: <Printer size={15} aria-hidden />,
            onSelect: () => {
              getEngine()?.finishTextEditing();
              const doc = useEditor.getState().doc;
              if (doc) void import('../print/direct-print').then(({ printDocument }) => printDocument(doc));
            },
          },
          {
            // Versión 1.2.2: cartas, stickers y etiquetas acomodadas en hojas, con marcas de corte.
            label: 'Imprimir varias por hoja',
            icon: <Printer size={15} aria-hidden />,
            onSelect: () => {
              getEngine()?.finishTextEditing();
              openPrintSheet();
            },
          },
          {
            label: t.editor.pages.present,
            icon: <Play size={15} aria-hidden />,
            onSelect: () => present(false),
          },
          {
            label: t.editor.pages.presentFromStart,
            icon: <Play size={15} aria-hidden />,
            onSelect: () => present(true),
          },
          {
            label: t.editor.saveDesignTemplate,
            icon: <LayoutTemplate size={15} aria-hidden />,
            onSelect: () => void onSaveTemplate(),
          },
          {
            label: t.projects.actions.saveEditable,
            icon: <Save size={15} aria-hidden />,
            onSelect: () => void onSaveEditable(),
          },
          {
            label: t.projects.actions.trash,
            icon: <Trash2 size={15} aria-hidden />,
            onSelect: () => void onTrash(),
          },
        ]),
    // Mejora, bloque 4: en el celular la línea de tiempo se abre desde aquí (en la barra no cabe).
    {
      label: t.animation.timeline,
      icon: <Clapperboard size={15} aria-hidden />,
      onSelect: toggleTimeline,
    },
    {
      label: t.editor.zoom.fit,
      icon: <Maximize size={15} aria-hidden />,
      onSelect: () => getEngine()?.fit(),
    },
    ...helperMenuItems(helpers),
    {
      label: t.editor.tools.shortcuts,
      icon: <Keyboard size={15} aria-hidden />,
      onSelect: () => useEditor.setState({ shortcutsOpen: true }),
    },
    // Mejora, bloque 8: asistente y buzón de quejas y sugerencias.
    {
      label: t.asistente.button,
      icon: <LifeBuoy size={15} aria-hidden />,
      onSelect: () => {
        getEngine()?.finishTextEditing();
        openAssistant();
      },
    },
    {
      label: t.asistente.inboxTitle,
      icon: <Mailbox size={15} aria-hidden />,
      onSelect: () => {
        getEngine()?.finishTextEditing();
        openFeedback();
      },
    },
  ];

  return (
    <header className="editor-bar flex h-12 flex-none items-center gap-0.5 px-1 sm:gap-2 sm:px-2">
      <Link
        to={paths.projects}
        aria-label={t.editor.backToProjects}
        title={t.editor.backToProjects}
        className="inline-flex h-9 w-8 flex-none items-center justify-center text-on-rail hover:bg-accent hover:text-on-accent sm:w-9"
      >
        <ArrowLeft size={18} aria-hidden />
      </Link>
      <div className="min-w-0 flex-1 sm:max-w-72">
        <ProjectName id={meta.id} name={meta.name} compact readOnly={trashed} />
      </div>
      <SaveStatusBadge onConflict={onConflict} />
      <div className="ml-auto flex flex-none items-center gap-px sm:gap-1">
        <IconButton
          label={t.editor.undo}
          className={`${BAR_BUTTON} max-sm:w-8!`}
          disabled={!canUndo || readOnly}
          onClick={() => restoreStep('undo')}
        >
          <Undo2 size={17} aria-hidden />
        </IconButton>
        <IconButton
          label={t.editor.redo}
          className={`${BAR_BUTTON} max-sm:w-8!`}
          disabled={!canRedo || readOnly}
          onClick={() => restoreStep('redo')}
        >
          <Redo2 size={17} aria-hidden />
        </IconButton>
        <ZoomControls />
        <HelperToggles />
        {/* Mejora, bloque 4: Exportar siempre a la vista; en el celular abre el diálogo con todos los formatos. */}
        <button
          type="button"
          className="hidden h-9 items-center gap-1.5 bg-invert px-3 text-sm font-medium text-invert-accent hover:bg-invert-hover hover:text-on-invert md:inline-flex"
          disabled={trashed || exporting}
          onClick={onExport}
          data-guia="exportar"
        >
          <Download size={15} aria-hidden />
          {exporting ? t.projects.exporting : t.projects.actions.export}
        </button>
        <button
          type="button"
          className="export-narrow md:hidden"
          disabled={trashed}
          onClick={openExport}
          data-exportar-celular=""
          data-guia="exportar"
        >
          <Download size={15} aria-hidden />
          <span>{t.exporting.start}</span>
        </button>
        <IconButton label={t.editor.exportMore} className={`${BAR_BUTTON} hidden! md:inline-flex!`} disabled={trashed} onClick={openExport} data-guia="exportar-mas">
          <FileDown size={17} aria-hidden />
        </IconButton>
        <IconButton label={t.editor.pages.present} className={`${BAR_BUTTON} bar-labelled max-sm:hidden!`} onClick={() => present(false)}>
          <Play size={17} aria-hidden />
          <span className="bar-label" aria-hidden>
            {t.editor.pages.presentShort}
          </span>
        </IconButton>
        <TimelineToggle />
        <AssistantButton className="text-on-rail hover:bg-accent hover:text-on-accent max-sm:hidden!" />
        <ThemeGear className="text-on-rail hover:bg-accent hover:text-on-accent" labelClassName="bar-label" onClosed={() => getEngine()?.refocusText()} />
        <IconButton
          label={t.editor.openPanels}
          className={`${BAR_BUTTON} max-sm:w-8! lg:hidden`}
          onClick={() => useEditor.setState({ panelOpen: true })}
          data-guia="abrir-panel"
        >
          <SlidersHorizontal size={17} aria-hidden />
        </IconButton>
        <Menu
          label={t.editor.moreActions}
          items={menu}
          trigger={<MoreHorizontal size={18} aria-hidden />}
          triggerClassName="size-9 max-sm:w-8 text-on-rail hover:bg-accent hover:text-on-accent"
          guide="mas-acciones"
        />
      </div>
    </header>
  );
}
