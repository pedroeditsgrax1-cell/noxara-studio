// Distribución del editor a pantalla completa, fuera del marco general de la app.
import { enEditor } from '../../i18n/pedidos.es-MX';
import { usePrintSheet } from '../print/state';
import { useBulk } from '../bulk/state';
import { useQr } from '../qr/state';
import { useDataDialog } from '../data/state';
import { useMockup } from '../mockups/state';
import { useSticker } from '../sticker/state';
import { RotateCcw, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { isVideoProject } from '../../core/video/video-mode';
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
// Mejora, bloque 7: música y efectos de sonido propios.
const AudioLibraryPanel = lazy(() => import('../audio/AudioLibraryPanel'));
const OrdersEditorPanel = lazy(() => import('../orders/OrdersEditorPanel'));
// La edición de foto se descarga al abrirla por primera vez.
const PhotoStage = lazy(() => import('../photo/PhotoStage').then((module) => ({ default: module.PhotoStage })));
const PhotoPanel = lazy(() => import('../photo/PhotoPanel').then((module) => ({ default: module.PhotoPanel })));
// Etapa 8: la presentación y el diálogo de exportar se descargan al usarlos.
const Presentation = lazy(() => import('../present/Presentation'));
const ExportDialog = lazy(() => import('../export/ExportDialog'));
// Versión 1.2.2: imprimir varias por hoja.
const PrintSheetDialog = lazy(() => import('../print/PrintSheetDialog'));
const BulkDialog = lazy(() => import('../bulk/BulkDialog'));
const QrDialog = lazy(() => import('../qr/QrDialog'));
const DataDialog = lazy(() => import('../data/DataDialog'));
const MockupDialog = lazy(() => import('../mockups/MockupDialog'));
const StickerDialog = lazy(() => import('../sticker/StickerDialog'));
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

function PrintSheetHost() {
  const open = usePrintSheet((state) => state.open);
  const doc = useEditor((state) => state.doc);
  useEffect(() => () => usePrintSheet.setState({ open: false }), []);
  if (!open || !doc) return null;
  return (
    <Suspense fallback={null}>
      <PrintSheetDialog doc={doc} />
    </Suspense>
  );
}

function BulkHost() {
  const open = useBulk((state) => state.open);
  useEffect(() => () => useBulk.setState({ open: false }), []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <BulkDialog />
    </Suspense>
  );
}

function DataHost() {
  const mode = useDataDialog((state) => state.mode);
  useEffect(() => () => useDataDialog.setState({ mode: null }), []);
  if (!mode) return null;
  return (
    <Suspense fallback={null}>
      <DataDialog key={mode} />
    </Suspense>
  );
}

function QrHost() {
  const open = useQr((state) => state.open);
  useEffect(() => () => useQr.setState({ open: false }), []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <QrDialog />
    </Suspense>
  );
}

function MockupHost() {
  const open = useMockup((state) => state.open);
  useEffect(() => () => useMockup.setState({ open: false }), []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <MockupDialog />
    </Suspense>
  );
}

function StickerHost() {
  const objectId = useSticker((state) => state.objectId);
  useEffect(() => () => useSticker.setState({ objectId: null }), []);
  if (!objectId) return null;
  return (
    <Suspense fallback={null}>
      <StickerDialog objectId={objectId} />
    </Suspense>
  );
}

const LEFT_TITLES: Record<NonNullable<LeftPanel>, string> = {
  elements: t.elements.title,
  library: t.libraryPanel.title,
  texts: t.redes.panelTexts,
  brand: t.redes.brand.title,
  audio: t.pro.audioTitle,
  orders: enEditor.title,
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
        {panel === 'audio' && <AudioLibraryPanel />}
        {panel === 'orders' && <OrdersEditorPanel />}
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
        data-guia="panel"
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

/**
 * Mejora, bloque 7, «modo video»: al abrir un proyecto de video (formato de video o con clips de
 * video o audio), la línea de tiempo se abre amplia y, en pantallas anchas, la música y los sonidos
 * quedan a mano. Solo al abrirlo: después cada quien lo acomoda como quiera.
 */
function useVideoMode(projectId: string): void {
  const ready = useEditor((state) => state.doc?.id === projectId);
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || done.current === projectId) return;
    done.current = projectId;
    const doc = useEditor.getState().doc;
    if (!doc || !isVideoProject(doc)) return;
    const tall = Math.round(window.innerHeight * (window.innerWidth < 768 ? 0.3 : 0.4));
    useAnimation.setState((state) => ({ open: true, collapsed: false, height: state.height ?? tall, videoMode: true }));
    if (window.innerWidth >= 1280) useEditor.setState((state) => ({ leftPanel: state.leftPanel ?? 'audio' }));
    // En desarrollo React monta, desmonta y vuelve a montar: al desmontar se reinicia la línea de
    // tiempo, así que la marca se quita para volver a abrirla en el segundo montaje.
    return () => {
      done.current = null;
    };
  }, [ready, projectId]);
}

export default function EditorWorkspace({ meta }: { meta: ProjectMeta }) {
  useShortcuts();
  useVideoMode(meta.id);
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
    <div className="editor-shell flex h-dvh flex-col overflow-hidden">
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
      <PrintSheetHost />
      <BulkHost />
      <QrHost />
      <DataHost />
      <MockupHost />
      <StickerHost />
      <PresentationHost />
      {saveStatus === 'conflict' && !conflictHidden && <ConflictDialog onHide={() => setConflictHidden(true)} />}
    </div>
  );
}
