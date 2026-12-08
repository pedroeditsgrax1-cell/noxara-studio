// Acomodar la foto dentro de un marco (versión 1.2.2). Doble clic en un marco con foto: la foto
// completa se ve de fondo, transparente, y se puede mover arrastrando y agrandar con la rueda del
// ratón, las esquinas o la barra. Siempre llena el marco. Esc, Enter o «Listo» terminan.
import { Check, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { create } from 'zustand';
import { assetIdFromRef, type FrameObject } from '../../core/document/model';
import { cropForFraming, framingForCrop, MAX_FRAME_ZOOM, panFraming, type Framing } from '../../core/photo/framing';
import { FULL_CROP, isNeutralEdit, neutralEdit } from '../../core/photo/types';
import { findObject } from '../../core/document/tree';
import { patchObject } from '../../state/editor/actions';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { getAsset } from '../../storage/assets';

export const useFrameAdjust = create<{ id: string | null }>(() => ({ id: null }));
export const adjustFrame = (id: string | null) => useFrameAdjust.setState({ id });

type Size = { width: number; height: number };

/** Lo que mide la foto ya girada (los giros de 90° cambian ancho por alto). */
function turned(size: Size, quarterTurns: number): Size {
  return quarterTurns % 2 === 0 ? size : { width: size.height, height: size.width };
}

export function FrameAdjustOverlay() {
  const id = useFrameAdjust((state) => state.id);
  const frame = useEditor((state) => {
    const found = id ? findObject(currentPage(state)?.objects ?? [], id) : undefined;
    return found?.type === 'frame' && found.src ? found : null;
  });
  const viewport = useViewport();
  const [photo, setPhoto] = useState<{ url: string; size: Size } | null>(null);
  const drag = useRef<{ x: number; y: number; framing: Framing; mode: 'move' | 'zoom'; startDistance: number } | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const src = frame?.src ?? null;

  // Cargar la foto (tamaño real y una vista para el fantasma).
  useEffect(() => {
    const assetId = src ? assetIdFromRef(src) : null;
    if (!assetId) return;
    let url = '';
    let alive = true;
    void getAsset(assetId).then((asset) => {
      if (!alive || !asset) return;
      url = URL.createObjectURL(asset.blob);
      const done = (size: Size) => alive && setPhoto({ url, size });
      if (asset.width && asset.height) done({ width: asset.width, height: asset.height });
      else {
        const image = new Image();
        image.onload = () => done({ width: image.naturalWidth, height: image.naturalHeight });
        image.src = url;
      }
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
      setPhoto(null);
    };
  }, [src]);

  // Salir con Esc o Enter; también si el marco ya no está.
  useEffect(() => {
    if (!id) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        adjustFrame(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id]);
  useEffect(() => {
    if (id && !frame) adjustFrame(null);
  }, [id, frame]);
  useEffect(() => () => adjustFrame(null), []);

  const edit = frame?.edit ?? null;
  const size = photo ? turned(photo.size, edit?.quarterTurns ?? 0) : null;
  const box = frame ? { width: frame.width, height: frame.height } : null;
  const framing = useMemo<Framing | null>(() => (size && box ? framingForCrop(size, box, edit?.crop ?? FULL_CROP) : null), [size?.width, size?.height, box?.width, box?.height, edit?.crop]);

  if (!id || !frame || !photo || !size || !box || !framing) return null;

  const apply = (next: Framing) => {
    const crop = cropForFraming(size, box, next);
    const base = frame.edit ?? neutralEdit();
    const nextEdit = { ...base, crop, aspect: 'free' as const };
    patchObject(frame.id, { edit: isNeutralEdit(nextEdit) ? null : nextEdit, fit: 'cover' } as Partial<FrameObject>, { id: `acomodar:${frame.id}` });
  };

  const crop = cropForFraming(size, box, framing);
  // La foto completa, en coordenadas de la caja del marco (sin girar).
  const scale = box.width / (crop.width * size.width);
  const ghost = { x: -crop.x * size.width * scale, y: -crop.y * size.height * scale, width: size.width * scale, height: size.height * scale };
  const { zoom, panX, panY } = viewport;
  const centerX = (frame.x + frame.width / 2) * zoom + panX;
  const centerY = (frame.y + frame.height / 2) * zoom + panY;
  const angle = (frame.rotation * Math.PI) / 180;

  /** Pasa un movimiento en pantalla a píxeles de la caja del marco (quitando su giro). */
  const toLocal = (dx: number, dy: number) => ({
    x: (dx * Math.cos(-angle) - dy * Math.sin(-angle)) / zoom,
    y: (dx * Math.sin(-angle) + dy * Math.cos(-angle)) / zoom,
  });

  const start = (event: PointerEvent, mode: 'move' | 'zoom') => {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, framing, mode, startDistance: Math.max(1, Math.hypot(event.clientX - centerScreen().x, event.clientY - centerScreen().y)) };
  };

  const centerScreen = () => {
    const rect = layer.current?.getBoundingClientRect();
    return { x: (rect?.left ?? 0) + centerX, y: (rect?.top ?? 0) + centerY };
  };

  const move = (event: PointerEvent) => {
    const current = drag.current;
    if (!current) return;
    if (current.mode === 'move') {
      const delta = toLocal(event.clientX - current.x, event.clientY - current.y);
      apply(panFraming(size, box, current.framing, delta.x, delta.y));
    } else {
      const center = centerScreen();
      const distance = Math.max(1, Math.hypot(event.clientX - center.x, event.clientY - center.y));
      apply({ ...current.framing, zoom: Math.min(MAX_FRAME_ZOOM, Math.max(1, (current.framing.zoom * distance) / current.startDistance)) });
    }
  };

  const end = () => {
    drag.current = null;
  };

  const corners = [
    [ghost.x, ghost.y],
    [ghost.x + ghost.width, ghost.y],
    [ghost.x, ghost.y + ghost.height],
    [ghost.x + ghost.width, ghost.y + ghost.height],
  ] as const;

  return (
    <>
      <div
        ref={layer}
        className="absolute inset-0 z-10 cursor-move touch-none bg-scrim/40"
        data-acomodar-foto=""
        onPointerDown={(event) => start(event, 'move')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onWheel={(event) => apply({ ...framing, zoom: Math.min(MAX_FRAME_ZOOM, Math.max(1, framing.zoom * Math.exp(-event.deltaY * 0.002))) })}
      >
        <div
          className="pointer-events-none absolute"
          style={{ left: centerX, top: centerY, width: 0, height: 0, transform: `rotate(${frame.rotation}deg)` }}
        >
          <div className="absolute" style={{ left: (-box.width / 2) * zoom, top: (-box.height / 2) * zoom, width: box.width * zoom, height: box.height * zoom }}>
            <img
              src={photo.url}
              alt=""
              draggable={false}
              className="absolute max-w-none opacity-45"
              style={{ left: ghost.x * zoom, top: ghost.y * zoom, width: ghost.width * zoom, height: ghost.height * zoom }}
            />
            {/* El marco: aquí se ve la foto completa, sin transparencia. */}
            <div className={`absolute inset-0 overflow-hidden outline-2 outline-highlight ${frame.shape === 'circle' ? 'rounded-full' : ''}`}>
              <img
                src={photo.url}
                alt=""
                draggable={false}
                className="absolute max-w-none"
                style={{ left: ghost.x * zoom, top: ghost.y * zoom, width: ghost.width * zoom, height: ghost.height * zoom }}
              />
            </div>
            {corners.map(([x, y], index) => (
              <span
                key={index}
                className="pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize rounded-full border-2 border-highlight bg-ground"
                style={{ left: x * zoom, top: y * zoom }}
                aria-hidden
                onPointerDown={(event) => start(event, 'zoom')}
                onPointerMove={move}
                onPointerUp={end}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="absolute top-2 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 border border-line bg-tint-strong p-1.5 text-xs" role="toolbar" aria-label="Acomodar la foto">
        <span className="px-1 text-soft">Arrastra para mover · rueda o esquinas para agrandar</span>
        <label className="flex items-center gap-1">
          <span className="sr-only">Tamaño de la foto</span>
          <input
            type="range"
            min={1}
            max={MAX_FRAME_ZOOM}
            step={0.01}
            value={framing.zoom}
            aria-label="Tamaño de la foto"
            className="w-28 accent-highlight"
            onChange={(event) => apply({ ...framing, zoom: Number(event.target.value) })}
          />
          <span className="w-10 text-right tabular-nums">{Math.round(framing.zoom * 100)}%</span>
        </label>
        <button type="button" className="panel-icon" title="Centrar y quitar el zoom" aria-label="Centrar y quitar el zoom" onClick={() => apply({ zoom: 1, cx: 0.5, cy: 0.5 })}>
          <RotateCcw size={15} aria-hidden />
        </button>
        <button type="button" className="panel-action" onClick={() => adjustFrame(null)}>
          <Check size={15} aria-hidden />
          Listo
        </button>
      </div>
    </>
  );
}
