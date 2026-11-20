// Zona de trabajo del modo foto: la vista previa procesada y, encima, los controles de la
// herramienta (recorte, perspectiva o pincel). El lienzo del diseño queda intacto debajo.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { findObject } from '../../core/document/tree';
import { aspectValue, isFullQuad } from '../../core/photo/geometry';
import { editKey } from '../../core/photo/keys';
import { viewEdit, type PhotoView } from '../../core/photo/pipeline';
import { neutralEdit, retouchOf, type CropRect, type Quad } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor } from '../../state/editor/store';
import { commitEdit, exitPhotoMode, photoKey, setLiveEdit, visibleEdit } from '../../state/photo/actions';
import { resolveTarget, usePhoto } from '../../state/photo/store';
import { retouchSelection } from '../../state/retouch/selection';
import { resetRetouchWork, useRetouch } from '../../state/retouch/store';
import { useSettings } from '../../state/settings';
import { toastErrorText } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { getTheme } from '../../theme/themes';
import { cancelRetouch, discardPreview, disposeRetouchRuntime, setRetouchRenderer } from '../retouch/actions';
import { SelectionLayer } from '../retouch/SelectionLayer';
import { PhotoUpscaleStage } from '../upscale/PhotoUpscale';
import { PhotoExpandStage } from '../expand/PhotoExpand';
import { attachEraser } from '../erase/actions';
import { EraseLayer } from '../erase/EraseLayer';
import { CropOverlay } from './CropOverlay';
import { cropSpaceAspect } from './GeometryFields';
import { MaskBrushLayer } from './MaskBrushLayer';
import { MaskPainter } from './mask-painter';
import { PerspectiveOverlay } from './PerspectiveOverlay';
import { PhotoRenderer } from './renderer';
import { PhotoToolbar, usePhotoKeys } from './PhotoToolbar';
import { fitRect, parseColor, type Rect } from './view-math';

const loadAsset = async (assetId: string) => (await getAsset(assetId))?.blob;

function useArea(ref: RefObject<HTMLDivElement | null>): { width: number; height: number } {
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setArea({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    setArea({ width: element.clientWidth, height: element.clientHeight });
    return () => observer.disconnect();
  }, [ref]);
  return area;
}

function viewFor(tool: string): PhotoView {
  if (tool === 'retouch') return 'retouch';
  return tool === 'crop' ? 'crop' : tool === 'perspective' ? 'perspective' : 'final';
}

interface DrawOptions {
  hold: boolean;
  split: boolean;
  splitAt: number;
  opacity: number;
  /** Resultado de «Eliminar objetos» en revisión: la foto ya compuesta (puede tener transparencia). */
  patch: ImageBitmap | null;
  /** Con el resultado: a la izquierda de la división se ve el antes. */
  patchSplit: boolean;
}

function draw(canvas: HTMLCanvasElement, renderer: PhotoRenderer, rect: Rect | null, options: DrawOptions) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  context.imageSmoothingQuality = 'high';
  const area = { width: canvas.clientWidth, height: canvas.clientHeight };
  if (options.hold && renderer.original) {
    const original = renderer.original;
    const placed = fitRect(original.width / original.height, area);
    context.drawImage(original, placed.x, placed.y, placed.width, placed.height);
    return;
  }
  const image = renderer.image;
  if (!image || !rect) return;
  // Una vista vieja con otra proporción se dibuja sin deformar hasta que llegue la nueva.
  const aspect = image.width / image.height;
  const placed = Math.abs(aspect - rect.width / rect.height) > 0.01 ? fitRect(aspect, area) : rect;
  context.globalAlpha = options.opacity;
  if (options.patch) {
    // Antes a la izquierda de la división, después a la derecha. Cada uno solo en su lado: el
    // después puede ser transparente donde el antes no lo era.
    const from = options.patchSplit ? placed.x + placed.width * options.splitAt : placed.x;
    if (options.patchSplit) {
      context.save();
      context.beginPath();
      context.rect(placed.x, placed.y, from - placed.x, placed.height);
      context.clip();
      context.drawImage(image.bitmap, placed.x, placed.y, placed.width, placed.height);
      context.restore();
    }
    context.save();
    context.beginPath();
    context.rect(from, placed.y, placed.x + placed.width - from, placed.height);
    context.clip();
    context.drawImage(options.patch, placed.x, placed.y, placed.width, placed.height);
    context.restore();
  } else {
    context.drawImage(image.bitmap, placed.x, placed.y, placed.width, placed.height);
  }
  const compare = renderer.compareImage;
  if (options.split && compare) {
    context.save();
    context.beginPath();
    context.rect(placed.x, placed.y, placed.width * options.splitAt, placed.height);
    context.clip();
    context.drawImage(compare.bitmap, placed.x, placed.y, placed.width, placed.height);
    context.restore();
  }
  context.globalAlpha = 1;
}

function SplitGrip({ rect, before = t.photo.compare.before, after = t.photo.compare.after }: { rect: Rect; before?: string; after?: string }) {
  const splitAt = usePhoto((state) => state.splitAt);
  const x = rect.x + rect.width * splitAt;
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const parent = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!parent) return;
    usePhoto.setState({ splitAt: Math.min(1, Math.max(0, (event.clientX - parent.left - rect.x) / rect.width)) });
  };
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    usePhoto.setState({ splitAt: Math.min(1, Math.max(0, splitAt + (event.key === 'ArrowRight' ? step : -step))) });
  };
  return (
    <>
      <div aria-hidden className="split-divider" style={{ left: x, top: rect.y, height: rect.height }} />
      <span className="photo-badge" style={{ left: rect.x + 4, top: rect.y + 4 }}>
        {before}
      </span>
      <span className="photo-badge" style={{ left: rect.x + rect.width - 4, top: rect.y + 4, transform: 'translateX(-100%)' }}>
        {after}
      </span>
      <button
        type="button"
        aria-label={t.photo.compare.splitPosition}
        className="split-grip"
        style={{ left: x, top: rect.y + rect.height / 2 }}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={move}
        onKeyDown={onKey}
      />
    </>
  );
}

export function PhotoStage() {
  usePhotoKeys();
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const area = useArea(hostRef);
  const target = usePhoto((state) => state.target);
  const tool = usePhoto((state) => state.tool);
  const live = usePhoto((state) => state.live);
  const hold = usePhoto((state) => state.holdOriginal);
  const split = usePhoto((state) => state.split);
  const splitAt = usePhoto((state) => state.splitAt);
  const showMask = usePhoto((state) => state.showMask);
  const brush = usePhoto((state) => state.brush);
  const source = usePhoto((state) => state.source);
  const status = usePhoto((state) => state.status);
  const liveOpacity = usePhoto((state) => state.liveOpacity);
  const retouchPhase = useRetouch((state) => state.phase);
  const preview = useRetouch((state) => state.preview);
  const compare = useRetouch((state) => state.compare);
  const theme = useSettings((state) => state.theme);
  const readOnly = useEditor((state) => state.readOnly);
  const src = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.src ?? null);
  const stored = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.edit ?? null);
  const opacity = useEditor((state) => {
    if (target?.kind !== 'object') return 1;
    return findObject(currentPage(state)?.objects ?? [], target.id)?.opacity ?? 1;
  });
  const [renderer, setRenderer] = useState<PhotoRenderer | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const painter = useMemo(() => new MaskPainter(), []);
  const [painterReady, setPainterReady] = useState(false);
  // Borrador: su capa se pinta con el mismo lienzo de máscara, aparte de la máscara.
  const erasePainter = useMemo(() => new MaskPainter({ readable: true }), []);
  const [eraseReady, setEraseReady] = useState(false);
  const strokes = useRef<Promise<void>>(Promise.resolve());

  const committed = useMemo(() => stored ?? neutralEdit(), [stored]);
  const edit = live ?? committed;
  const view = viewFor(tool);
  const tokens = getTheme(theme).tokens;
  const tint = useMemo(() => parseColor(tokens.accent), [tokens.accent]);
  const overlay = useMemo(
    () => (tool === 'mask' && showMask ? parseColor(tokens.accent) : null),
    [tool, showMask, tokens.accent],
  );

  // La foto desapareció (deshacer, otra pestaña): se vuelve al diseño.
  useEffect(() => {
    if (target && src === null) {
      exitPhotoMode();
      toastErrorText(t.photo.gone);
    }
  }, [target, src]);

  // Un Worker por foto abierta: al salir se cierra y su memoria se libera.
  useEffect(() => {
    if (!src) return;
    const next = new PhotoRenderer(loadAsset);
    next.onChange = () => {
      setVersion((value) => value + 1);
      setBusy(next.busy);
    };
    next.onError = () => usePhoto.setState({ status: 'error' });
    usePhoto.setState({ status: 'loading', source: null });
    let cancelled = false;
    void next
      .open(src)
      .then((size) => {
        if (cancelled) return;
        usePhoto.setState({ source: size, status: 'ready' });
        setRenderer(next);
        setRetouchRenderer(next);
      })
      .catch(() => {
        if (!cancelled) usePhoto.setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
      // Lo que se eliminaba en esta foto se para y se olvida: la selección es de esta foto.
      setRetouchRenderer(null);
      disposeRetouchRuntime();
      retouchSelection.reset();
      resetRetouchWork();
      next.dispose();
      setRenderer(null);
    };
  }, [src]);

  // La selección de «Eliminar objetos» vive en el espacio del original, con su proporción.
  useEffect(() => {
    if (tool === 'retouch' && source) retouchSelection.ensure(source.width / source.height);
  }, [tool, source]);

  // Si lo eliminado cambia mientras se revisa un resultado (deshacer, otra pestaña), ya no vale.
  const storedRetouch = retouchOf(stored)?.src ?? null;
  useEffect(() => {
    const current = useRetouch.getState().preview;
    if (current && current.baseSrc !== storedRetouch) discardPreview();
  }, [storedRetouch]);

  // Al cambiar de herramienta se para lo que estaba en marcha y se descarta la vista previa.
  useEffect(() => {
    if (tool === 'retouch') return;
    cancelRetouch();
    if (useRetouch.getState().preview) discardPreview();
  }, [tool]);

  useEffect(() => () => painter.dispose(), [painter]);
  useEffect(() => () => erasePainter.dispose(), [erasePainter]);

  // El Borrador usa la vista (para leer colores) y su lienzo mientras está abierto.
  useEffect(() => {
    if (tool !== 'erase' || !renderer) return;
    attachEraser(renderer, erasePainter);
    return () => attachEraser(null, null);
  }, [tool, renderer, erasePainter]);

  // Deja lista la capa de lo borrado del documento para pintar encima (también tras deshacer).
  const eraseSrc = stored?.erase?.src ?? null;
  useEffect(() => {
    if (tool !== 'erase' || !source) return;
    let current = true;
    setEraseReady(false);
    void erasePainter
      .ensure(eraseSrc, source.width / source.height)
      .then(() => current && setEraseReady(true))
      .catch(() => current && toastErrorText(t.errors['photo-failed']));
    return () => {
      current = false;
    };
  }, [tool, eraseSrc, source, erasePainter]);

  // Pide la vista: reducida mientras se arrastra algo que cambia los píxeles, completa al soltar.
  useEffect(() => {
    if (!renderer) return;
    const draft = live !== null && editKey(viewEdit(live, view)) !== editKey(viewEdit(committed, view));
    renderer.request({ edit, view, draft, overlay });
    setBusy(renderer.busy);
    if (split && view === 'final') renderer.requestCompare(edit);
  }, [renderer, edit, committed, live, view, overlay, split]);

  // Deja lista la máscara del documento para pintar encima.
  const maskSrc = stored?.mask?.src ?? null;
  useEffect(() => {
    if (tool !== 'mask' || !source) return;
    let current = true;
    setPainterReady(false);
    const aspect = source.width / source.height;
    void painter
      .ensure(maskSrc, aspect)
      .then(() => current && setPainterReady(true))
      .catch(() => current && toastErrorText(t.errors['photo-failed']));
    return () => {
      current = false;
    };
  }, [tool, maskSrc, source, painter]);

  const aspect = renderer?.expectedAspect(edit, view) ?? null;
  const rect = aspect && area.width > 0 && area.height > 0 ? fitRect(aspect, area) : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderer) return;
    const patch = tool === 'retouch' && preview ? preview.bitmap : null;
    draw(canvas, renderer, rect, {
      hold,
      split: split && view === 'final',
      splitAt,
      opacity: liveOpacity ?? opacity,
      patch,
      patchSplit: patch !== null && compare,
    });
  });

  const disabled = readOnly || status !== 'ready';

  const commitCrop = (crop: CropRect, keyboard: boolean) => {
    const current = visibleEdit();
    commitEdit({ ...current, crop }, keyboard ? photoKey('recorte') : undefined);
  };
  const commitQuad = (quad: Quad, keyboard: boolean) => {
    const current = visibleEdit();
    commitEdit({ ...current, perspective: isFullQuad(quad) ? null : quad }, keyboard ? photoKey('perspectiva') : undefined);
  };
  const onStroke = () => {
    const run = async () => {
      usePhoto.setState({ savingMask: true });
      try {
        const projectId = useEditor.getState().projectId;
        if (!projectId) return;
        const saved = await painter.save(projectId);
        const current = visibleEdit();
        commitEdit({ ...current, mask: { src: saved, inverted: current.mask?.inverted ?? false, mode: current.mask?.mode ?? 'hide' } });
      } catch {
        toastErrorText(t.errors['photo-failed']);
      } finally {
        usePhoto.setState({ savingMask: false });
      }
    };
    strokes.current = strokes.current.then(run);
    return strokes.current;
  };

  const space = source ? cropSpaceAspect(edit, source) : 1;
  const ratio = aspectValue(edit.aspect, space);

  // «Mejorar y ampliar» tiene su propia vista: resultado a tamaño real y antes y después.
  if (tool === 'upscale') return <PhotoUpscaleStage />;
  // «Expandir» también: el lienzo nuevo con la foto en su sitio y, después, el resultado.
  if (tool === 'expand') return <PhotoExpandStage />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PhotoToolbar />
      <div ref={hostRef} className="photo-stage min-h-0 flex-1 overflow-hidden" aria-label={t.photo.viewLabel} role="region">
        {/* Mejora, bloque 4: tablero claro, así lo transparente no parece una mancha negra. */}
        {rect && !hold && <div aria-hidden className="checker-paper absolute" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} data-photo="tablero" />}
        <canvas ref={canvasRef} data-photo="vista" className="absolute inset-0 h-full w-full" />
        {rect && !hold && tool === 'crop' && (
          <CropOverlay
            rect={rect}
            crop={edit.crop}
            ratio={ratio === null ? null : ratio / space}
            disabled={disabled}
            onLive={(crop) => setLiveEdit({ ...visibleEdit(), crop })}
            onCommit={commitCrop}
          />
        )}
        {rect && !hold && tool === 'perspective' && (
          <PerspectiveOverlay
            rect={rect}
            quad={edit.perspective}
            disabled={disabled}
            onLive={(quad) => setLiveEdit({ ...visibleEdit(), perspective: quad })}
            onCommit={commitQuad}
            onInvalid={(invalid) => usePhoto.setState({ perspectiveInvalid: invalid })}
          />
        )}
        {rect && !hold && tool === 'mask' && source && (
          <MaskBrushLayer
            rect={rect}
            edit={edit}
            source={source}
            painter={painter}
            brush={brush}
            paintColor={tokens.accent}
            eraseColor={tokens.content}
            disabled={disabled || !painterReady}
            version={version}
            onStroke={onStroke}
          />
        )}
        {rect && !hold && tool === 'erase' && source && (
          <EraseLayer
            rect={rect}
            edit={edit}
            source={source}
            painter={erasePainter}
            disabled={disabled || !eraseReady}
            eraseColor={tokens.accent}
            restoreColor={tokens.content}
            version={version}
          />
        )}
        {rect && !hold && tool === 'retouch' && source && retouchPhase === 'select' && (
          <SelectionLayer rect={rect} source={source} tint={tint} disabled={disabled} />
        )}
        {rect && !hold && split && view === 'final' && <SplitGrip rect={rect} />}
        {rect && !hold && tool === 'retouch' && preview && compare && <SplitGrip rect={rect} before={t.retouch.before} after={t.retouch.after} />}
        {hold && <span className="photo-badge left-2">{t.photo.compare.showingOriginal}</span>}
        {status === 'loading' && (
          <p role="status" className="photo-status">
            {t.photo.loading}
          </p>
        )}
        {status === 'error' && (
          <p role="alert" className="photo-status">
            {t.photo.failed}
          </p>
        )}
        {status === 'ready' && busy && live === null && (
          <p role="status" className="photo-status">
            {t.photo.processing}
          </p>
        )}
      </div>
    </div>
  );
}
