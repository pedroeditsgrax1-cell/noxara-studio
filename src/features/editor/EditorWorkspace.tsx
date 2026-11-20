// Distribución del editor a pantalla completa, fuera del marco general de la app.
import { RotateCcw, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { t } from '../../i18n/es-MX';
import { resetAnimationState, useAnimation } from '../../state/animation';
import { resetInspector } from '../../state/editor/inspector';
import { useEditor, type LeftPanel } from '../../state/editor/store';
import { exitPhotoMode } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { PhotoRail } from '../photo/PhotoRail';
import type { ProjectMeta } from '../../storage/types';
import { Button, IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { restore } from '../projects/actions';
import { CanvasStage } from './CanvasStage';
import { ContextMenu } from './ContextMenu';
import { ConflictDialog, ImagePickerDialog, ShortcutsDialog } from './EditorDialogs';
import { stopPresentation, usePresent } from '../../state/present';
import { EditorTopBar } from './EditorTopBar';
import { InsertPagesDialog } from './InsertPagesDialog';
import { FormatDialog } from './FormatDialog';
import { PageStrip } from './PageStrip';
import { ToolRail } from './ToolRail';
import { SidePanel } from './panels/SidePanel';
import { useShortcuts } from './useShortcuts';

// El catálogo de elementos es lo más pesado del editor: se descarga al abrir su panel.
const ElementsPanel = lazy(() => import('./panels/ElementsPanel'));
const LibraryPanel = lazy(() => import('./panels/LibraryPanel'));
// Mejora, bloque 5: textos listos y kit de marca, también en su propio trozo.
const TextPresetsPanel = lazy(() => import('./panels/TextPresetsPanel'));
const BrandPanel = lazy(() => import('../brand/BrandPanel'));
// La edición de foto se descarga al abrirla por primera vez.
const PhotoStage = lazy(() => import('../photo/PhotoStage').then((module) => ({ default: module.PhotoStage })));
const PhotoPanel = lazy(() => import('../photo/PhotoPanel').then((module) => ({ default: module.PhotoPanel })));
// Etapa 8: la presentación y el diálogo de exportar se descargan al usarlos.
const Presentation = lazy(() => import('../present/Presentation'));
const ExportDialog = lazy(() => import('../export/ExportDialog'));
const Timeline = lazy(() => import('../timeline/Timeline'));

function PresentationHost() {
  const open = usePresent((state) => state.open);
  // Al salir del editor se cierra la presentación.
  useEffect(() => () => stopPresentation(), []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <Presentation />
    </Suspense>
  );
}

/** Etapa 9: la línea de tiempo se descarga al abrirla. */
function TimelineHost() {
  const open = useAnimation((state) => state.open);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <Timeline />
    </Suspense>
  );
}

function ExportHost({ meta }: { meta: ProjectMeta }) {
  const open = useEditor((state) => state.exportOpen);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <ExportDialog meta={meta} />
    </Suspense>
  );
}

const LEFT_TITLES: Record<NonNullable<LeftPanel>, string> = {
  elements: t.elements.title,
  library: t.libraryPanel.title,
  texts: t.redes.panelTexts,
  brand: t.redes.brand.title,
};

function LeftDrawer() {
  const panel = useEditor((state) => state.leftPanel);
  if (!panel) return null;
  const close = () => useEditor.setState({ leftPanel: null });
  return (
    <aside aria-label={LEFT_TITLES[panel]} className="left-panel" data-panel-izquierdo={panel}>
      <div className="panel-heading-bar flex items-center justify-between">
        <h2 className="panel-heading">{LEFT_TITLES[panel]}</h2>
        <IconButton label={t.elements.close} className="size-7! text-content!" onClick={close}>
          <X size={15} aria-hidden />
        </IconButton>
      </div>
      <Suspense fallback={<p role="status" className="p-3 text-xs text-soft">{t.elements.loading}</p>}>
        {panel === 'elements' && <ElementsPanel />}
        {panel === 'library' && <LibraryPanel />}
        {panel === 'texts' && <TextPresetsPanel />}
        {panel === 'brand' && <BrandPanel />}
      </Suspense>
    </aside>
  );
}

function TrashedBanner({ meta }: { meta: ProjectMeta }) {
  return (
    <div role="status" className="flex flex-none flex-wrap items-center gap-3 bg-tint-strong px-3 py-1.5 text-sm">
      <p>{t.editor.trashedNotice}</p>
      <Button variant="invert" className="min-h-8!" onClick={() => void restore(meta.id)}>
        <RotateCcw size={14} aria-hidden />
        {t.editor.restore}
      </Button>
    </div>
  );
}

/**
 * Panel derecho. En escritorio va al lado del lienzo; entre 768 y 1023 px, como cajón encima. Mejora,
 * bloque 4: en el celular (menos de 768 px) es una hoja inferior que ocupa parte del alto y deja ver
 * el lienzo encima (el lienzo se reencuadra en lo que queda), sin velo que lo tape.
 */
function PanelDrawer({ meta }: { meta: ProjectMeta }) {
  const open = useEditor((state) => state.panelOpen);
  const photo = usePhoto((state) => state.target !== null);
  const close = () => useEditor.setState({ panelOpen: false });
  return (
    <>
      {open && <button type="button" aria-label={t.editor.closePanels} className="editor-scrim hidden md:block lg:hidden" onClick={close} />}
      <aside
        aria-label={t.editor.panelsLabel}
        className={cn(
          'editor-panel editor-sheet flex flex-col max-md:order-1 md:fixed md:inset-y-0 md:right-0 md:z-30 md:w-[min(340px,88vw)] lg:static lg:z-auto lg:w-80 lg:flex-none lg:translate-x-0',
          open ? 'md:translate-x-0' : 'max-md:hidden md:translate-x-full',
        )}
        data-hoja-panel={open || undefined}
      >
        <div className="editor-sheet-head flex items-center justify-end lg:hidden">
          <span aria-hidden className="editor-sheet-grip md:hidden" />
          <IconButton label={t.editor.closePanels} className="text-content!" onClick={close}>
            <X size={18} aria-hidden />
          </IconButton>
        </div>
        {photo ? (
          <Suspense fallback={null}>
            <PhotoPanel />
          </Suspense>
        ) : (
          <SidePanel meta={meta} />
        )}
      </aside>
    </>
  );
}

export default function EditorWorkspace({ meta }: { meta: ProjectMeta }) {
  useShortcuts();
  const trashed = meta.trashedAt !== null;
  const saveStatus = useEditor((state) => state.saveStatus);
  const photo = usePhoto((state) => state.target !== null);
  const [conflictHidden, setConflictHidden] = useState(false);

  useEffect(() => {
    if (saveStatus !== 'conflict') setConflictHidden(false);
  }, [saveStatus]);

  // Al salir del editor se sale también del modo foto y de la línea de tiempo.
  useEffect(
    () => () => {
      exitPhotoMode();
      resetAnimationState();
      resetInspector();
    },
    [],
  );
  // Un proyecto en la papelera solo se ve: no se edita su foto.
  useEffect(() => {
    if (trashed) exitPhotoMode();
  }, [trashed]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <EditorTopBar meta={meta} onConflict={() => setConflictHidden(false)} />
      {trashed && <TrashedBanner meta={meta} />}
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        {photo ? <PhotoRail /> : <ToolRail />}
        {!photo && <LeftDrawer />}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col max-md:order-2">
          {/* El lienzo sigue montado debajo: al volver no hay que cargarlo otra vez. */}
          <div className={cn('flex min-h-0 flex-1 flex-col', photo && 'hidden')}>
            <CanvasStage />
            <TimelineHost />
            <PageStrip />
          </div>
          {photo && (
            <Suspense fallback={<p role="status" className="p-3 text-xs text-soft">{t.photo.loading}</p>}>
              <PhotoStage />
            </Suspense>
          )}
        </main>
        <PanelDrawer meta={meta} />
      </div>
      {!photo && <ContextMenu />}
      <ShortcutsDialog />
      <ImagePickerDialog />
      <InsertPagesDialog />
      <FormatDialog />
      <ExportHost meta={meta} />
      <PresentationHost />
      {saveStatus === 'conflict' && !conflictHidden && <ConflictDialog onHide={() => setConflictHidden(true)} />}
    </div>
  );
}
