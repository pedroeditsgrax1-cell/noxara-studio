// Monta el motor y lo mantiene al día con el estado. React no toca lo que hay dentro
// del lienzo: solo este componente habla con el motor.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { EditorEngine, HelperOptions, PageContext } from '../../editor-engine';
import { createEngine } from '../../editor-engine';
import { useAnimation } from '../../state/animation';
import { useSettings } from '../../state/settings';
import { NARROW_EDITOR } from '../../storage/settings';
import { useMediaQuery } from '../../ui/hooks';
import { SafeZoneOverlay } from './SafeZoneOverlay';
import { PinZoneOverlay } from './PinZoneOverlay';
import { RobloxClothingOverlay } from './RobloxClothingOverlay';
import { FloatingBar } from './FloatingBar';
import { DrawOverlay } from './DrawOverlay';
import { adjustFrame, FrameAdjustOverlay } from './FrameAdjustOverlay';
import { commitPatches, insertImage, objectAt, releaseHiddenSelection, removeTextObject, setSelection } from '../../state/editor/actions';
import { t } from '../../i18n/es-MX';
import { topLevelIdOf } from '../../core/document/tree';
import { closeContextMenu, openContextMenu } from '../../state/editor/context-menu';
import { attachEngine, getEngine } from '../../state/editor/session';
import { enterPhotoMode } from '../../state/photo/actions';
import { currentPage, useEditor, useLiveGeometry, useViewport } from '../../state/editor/store';
import { getAsset } from '../../storage/assets';
import { stageColors } from '../../theme/stage-colors';
import { getTheme } from '../../theme/themes';
import { cn } from '../../ui/cn';
import { PreviewOverlay } from '../timeline/PreviewOverlay';
import { GuidesOverlay } from './GuidesOverlay';
import { placeFiles, placePhotoAt } from './importing';
import { ASSET_DRAG_TYPE, DROP_BLOCKED_MESSAGE, dragHasImage, readDrop, resolveDrop, type DroppedData } from './dropped-images';
import { toastErrorText } from '../../state/toasts';
import { Ruler } from './Ruler';

function sameContext(a: PageContext | null, b: PageContext): boolean {
  return a?.page === b.page && a.width === b.width && a.height === b.height;
}

function helperOptions(): HelperOptions {
  const { editorHelpers } = useSettings.getState();
  return {
    grid: editorHelpers.grid,
    gridSize: editorHelpers.gridSize,
    snap: editorHelpers.snap,
    guides: editorHelpers.guides,
  };
}

/** Lleva a la edición de un texto curvo, que se escribe en el inspector. */
function focusTextField(id: string): void {
  setSelection([id]);
  useEditor.setState({ panelOpen: true, panelTab: 'design' });
  requestAnimationFrame(() => document.getElementById(`texto-${id}`)?.focus());
}

/** Tras editar un texto de grupo el lienzo vuelve a mostrar el grupo elegido. */
function reselect(engine: EditorEngine): void {
  engine.select(useEditor.getState().selection);
}

/** Mantener pulsado con el dedo abre el menú si no se mueve más de unos píxeles. */
const LONG_PRESS_MS = 550;
const LONG_PRESS_SLOP = 10;

/**
 * Abre el menú del lienzo en un punto de la pantalla. Si debajo hay un objeto que no está
 * elegido, pasa a ser la selección (como haría un clic); en el lienzo vacío se suelta todo.
 */
export function openMenuAt(host: HTMLElement, clientX: number, clientY: number): void {
  const engine = getEngine();
  const before = useEditor.getState();
  const page = currentPage(before);
  if (!page) return;
  const rect = host.getBoundingClientRect();
  const { zoom, panX, panY } = useViewport.getState();
  const hit = objectAt({ x: (clientX - rect.left - panX) / zoom, y: (clientY - rect.top - panY) / zoom });
  if (engine?.isEditingText()) {
    // Escribiendo: sobre el propio texto se deja el menú del navegador (copiar, pegar…); sobre
    // otro objeto o un hueco, se termina de escribir y el menú es el de lo que hay bajo el dedo
    // (bloque 6: antes salía el menú del texto que estaba elegido).
    const editing = before.selection.length === 1 && hit && (before.selection[0] === hit.id || topLevelIdOf(page.objects, before.selection[0] as string) === hit.id);
    if (editing) return;
    engine.finishTextEditing();
  }
  const state = useEditor.getState();
  if (hit) {
    const inside = state.selection.some((id) => id === hit.id || topLevelIdOf(page.objects, id) === hit.id);
    if (!inside) setSelection([hit.id]);
  } else if (state.selection.length > 0) {
    setSelection([]);
  }
  openContextMenu(clientX, clientY, false);
}

function hasFiles(event: DragEvent): boolean {
  return dragHasImage([...event.dataTransfer.types]) || event.dataTransfer.types.includes(ASSET_DRAG_TYPE);
}

/** Una foto arrastrada desde la Biblioteca: llena el marco o la figura que esté debajo (versión 1.2.2). */
async function placeLibraryAsset(id: string, point?: { x: number; y: number }): Promise<void> {
  const asset = await getAsset(id);
  if (!asset) return;
  if (!point || !placePhotoAt(asset, point)) insertImage(asset, point);
}

/** Archivos o imágenes arrastradas desde otra página (versión 1.2.2). */
async function placeDropped(data: DroppedData, point?: { x: number; y: number }): Promise<void> {
  const { files, failed } = await resolveDrop(data);
  if (failed > 0) toastErrorText(DROP_BLOCKED_MESSAGE);
  if (files.length > 0) await placeFiles(files, point);
}

function connect(engine: EditorEngine): () => void {
  let last: PageContext | null = null;
  const apply = () => {
    const state = useEditor.getState();
    const page = currentPage(state);
    if (!state.doc || !page) return;
    const context = { page, width: state.doc.width, height: state.doc.height };
    if (!sameContext(last, context)) {
      last = context;
      engine.sync(context);
    }
    engine.setReadOnly(state.readOnly);
    engine.select(state.selection);
  };
  let theme = useSettings.getState().theme;
  engine.setColors(stageColors(getTheme(theme)));
  engine.setHelpers(helperOptions());
  apply();
  engine.fit();
  const stopEditor = useEditor.subscribe(apply);
  const stopSettings = useSettings.subscribe((settings) => {
    engine.setHelpers(helperOptions());
    if (settings.theme === theme) return;
    theme = settings.theme;
    engine.setColors(stageColors(getTheme(theme)));
  });
  // Mejora, bloque 4: con la línea de tiempo abierta, el lienzo en modo edición muestra lo que
  // está activo en el cabezal (lo demás se oculta): así no se ven clips encimados.
  const filter = () => {
    const { open, time, previewing } = useAnimation.getState();
    // Durante la vista previa el lienzo queda tapado: no hace falta repintarlo en cada fotograma.
    if (open && previewing) return;
    engine.setTimeFilter(open ? time : null);
  };
  filter();
  const stopAnimation = useAnimation.subscribe(filter);
  return () => {
    stopEditor();
    stopSettings();
    stopAnimation();
    engine.setTimeFilter(null);
  };
}

export function CanvasStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  // Mejora, bloque 4: en el celular las reglas tienen su propia preferencia (ocultas por omisión).
  const narrow = useMediaQuery(NARROW_EDITOR);
  const showRulers = useSettings((state) => (narrow ? state.editorHelpers.rulersNarrow : state.editorHelpers.rulers));
  const [dropping, setDropping] = useState(false);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    if (useEditor.getState().readOnly) return;
    const rect = hostRef.current?.getBoundingClientRect();
    const { zoom, panX, panY } = useViewport.getState();
    const point = rect ? { x: (event.clientX - rect.left - panX) / zoom, y: (event.clientY - rect.top - panY) / zoom } : undefined;
    const assetId = event.dataTransfer.getData(ASSET_DRAG_TYPE);
    if (assetId) void placeLibraryAsset(assetId, point);
    else void placeDropped(readDrop(event.dataTransfer), point);
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine: EditorEngine = createEngine(host, {
      onCommit: commitPatches,
      onRemoveEmptyText: removeTextObject,
      onEditCurvedText: focusTextField,
      // Versión 1.2.2: doble clic en un marco con foto la acomoda (mover y agrandar), como en otros editores.
      onEditPhoto: (id) => {
        const object = currentPage(useEditor.getState())?.objects.find((entry) => entry.id === id);
        if (object?.type === 'frame' && object.src) adjustFrame(id);
        else if (object?.type === 'frame') useEditor.setState({ imagePicker: { mode: 'replace', id } });
        else enterPhotoMode({ kind: 'object', id });
      },
      onChildEditClosed: () => reselect(engine),
      onSelection: setSelection,
      onViewport: (viewport) => useViewport.setState(viewport),
      onLive: (geometry) => useLiveGeometry.setState({ geometry }),
      loadAsset: async (assetId) => (await getAsset(assetId))?.blob,
    });
    attachEngine(engine);
    const disconnect = connect(engine);
    // Al tocar el lienzo se confirma cualquier campo con foco.
    const onPointerDown = () => {
      if (!engine.isEditingText() && document.activeElement instanceof HTMLElement) document.activeElement.blur();
      releaseHiddenSelection();
    };
    host.addEventListener('pointerdown', onPointerDown, true);
    // Menú propio del clic derecho (mejora, bloque 1) y, con el dedo, al mantener pulsado.
    let press: { id: number; x: number; y: number; timer: number } | null = null;
    let suppressUntil = 0;
    const cancelPress = () => {
      if (press) window.clearTimeout(press.timer);
      press = null;
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      // Android también avisa del toque largo: el menú ya se abrió con el temporizador.
      if (Date.now() < suppressUntil) return;
      openMenuAt(host, event.clientX, event.clientY);
    };
    const onTouchDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      if (press) {
        // Un segundo dedo es un pellizco, no un toque largo.
        cancelPress();
        return;
      }
      const { clientX, clientY, pointerId } = event;
      press = {
        id: pointerId,
        x: clientX,
        y: clientY,
        timer: window.setTimeout(() => {
          press = null;
          suppressUntil = Date.now() + 1000;
          openMenuAt(host, clientX, clientY);
        }, LONG_PRESS_MS),
      };
    };
    const onTouchMove = (event: PointerEvent) => {
      if (press && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_SLOP) cancelPress();
    };
    const onTouchEnd = (event: PointerEvent) => {
      if (press && event.pointerId === press.id) cancelPress();
    };
    host.addEventListener('contextmenu', onContextMenu, true);
    host.addEventListener('pointerdown', onTouchDown, true);
    host.addEventListener('pointermove', onTouchMove, true);
    host.addEventListener('pointerup', onTouchEnd, true);
    host.addEventListener('pointercancel', onTouchEnd, true);
    return () => {
      cancelPress();
      host.removeEventListener('contextmenu', onContextMenu, true);
      host.removeEventListener('pointerdown', onTouchDown, true);
      host.removeEventListener('pointermove', onTouchMove, true);
      host.removeEventListener('pointerup', onTouchEnd, true);
      host.removeEventListener('pointercancel', onTouchEnd, true);
      closeContextMenu(false);
      host.removeEventListener('pointerdown', onPointerDown, true);
      disconnect();
      attachEngine(null);
      engine.dispose();
    };
  }, []);

  return (
    <div className={cn('grid min-h-0 flex-1', showRulers ? 'editor-rulers' : 'grid-cols-1')}>
      {showRulers && <div aria-hidden className="ruler-corner" />}
      {showRulers && <Ruler axis="x" stageRef={hostRef} />}
      {showRulers && <Ruler axis="y" stageRef={hostRef} />}
      <div
        className="relative min-h-0 min-w-0 overflow-hidden"
        onDragOver={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={onDrop}
      >
        {/* tabIndex −1: el foco vuelve aquí al cerrar el menú del clic derecho, sin entrar en el orden del tabulador. */}
        <div ref={hostRef} id="lienzo-noxara" tabIndex={-1} className="editor-stage absolute inset-0 touch-none outline-none" />
        <GuidesOverlay stageRef={hostRef} />
        <PreviewOverlay />
        <SafeZoneOverlay />
        <PinZoneOverlay />
        <RobloxClothingOverlay />
        <FloatingBar />
        <DrawOverlay />
        <FrameAdjustOverlay />
        {dropping && <p className="stage-drop">{t.library.dropActive}</p>}
      </div>
    </div>
  );
}
