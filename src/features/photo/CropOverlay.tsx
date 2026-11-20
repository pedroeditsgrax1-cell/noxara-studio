// Recorte directamente sobre la foto: el recuadro se mueve y sus ocho asas lo redimensionan,
// con el ratón, el dedo o el teclado. Lo de fuera se oscurece.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { CROP_HANDLES, dragCrop, keyDelta, type CropHandle } from '../../core/photo/crop-drag';
import type { CropRect } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import type { Rect } from './view-math';

interface CropOverlayProps {
  rect: Rect;
  crop: CropRect;
  /** Ancho entre alto en fracciones si la proporción está fija. */
  ratio: number | null;
  disabled: boolean;
  onLive: (crop: CropRect) => void;
  onCommit: (crop: CropRect, fromKeyboard: boolean) => void;
  /** Textos para lectores de pantalla; por defecto, los del recorte del modo foto. */
  labels?: { area: string; handles: Record<string, string> };
}

const HANDLE_POSITION: Record<Exclude<CropHandle, 'move'>, [number, number]> = {
  nw: [0, 0],
  n: [0.5, 0],
  ne: [1, 0],
  e: [1, 0.5],
  se: [1, 1],
  s: [0.5, 1],
  sw: [0, 1],
  w: [0, 0.5],
};

const CURSORS: Record<Exclude<CropHandle, 'move'>, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

export function CropOverlay({ rect, crop, ratio, disabled, onLive, onCommit, labels = { area: t.photo.crop.area, handles: t.photo.crop.handles } }: CropOverlayProps) {
  const drag = useRef<{ handle: CropHandle; x: number; y: number; start: CropRect; last: CropRect; pointer: number } | null>(null);

  const box = {
    left: rect.x + crop.x * rect.width,
    top: rect.y + crop.y * rect.height,
    width: crop.width * rect.width,
    height: crop.height * rect.height,
  };

  const begin = (event: PointerEvent<HTMLElement>, handle: CropHandle) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { handle, x: event.clientX, y: event.clientY, start: crop, last: crop, pointer: event.pointerId };
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const dx = (event.clientX - current.x) / rect.width;
    const dy = (event.clientY - current.y) / rect.height;
    current.last = dragCrop(current.start, current.handle, dx, dy, ratio);
    onLive(current.last);
  };

  const end = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    onCommit(current.last, false);
  };

  const onKey = (event: KeyboardEvent<HTMLElement>, handle: CropHandle) => {
    if (disabled) return;
    const delta = keyDelta(handle, event.key, event.shiftKey ? 0.1 : 0.01);
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    onCommit(dragCrop(crop, handle, delta.dx, delta.dy, ratio), true);
  };

  const shades = [
    { left: rect.x, top: rect.y, width: rect.width, height: box.top - rect.y },
    { left: rect.x, top: box.top + box.height, width: rect.width, height: rect.y + rect.height - box.top - box.height },
    { left: rect.x, top: box.top, width: box.left - rect.x, height: box.height },
    { left: box.left + box.width, top: box.top, width: rect.x + rect.width - box.left - box.width, height: box.height },
  ];

  return (
    <>
      {shades.map((shade, index) => (
        <div key={index} aria-hidden className="crop-shade" style={shade} />
      ))}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={labels.area}
        aria-disabled={disabled}
        data-crop="area"
        className="crop-box"
        style={box}
        onPointerDown={(event) => begin(event, 'move')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(event) => onKey(event, 'move')}
      >
        <div className="crop-thirds" aria-hidden />
      </div>
      {CROP_HANDLES.map((handle) => {
        const [fx, fy] = HANDLE_POSITION[handle];
        return (
          <button
            key={handle}
            type="button"
            aria-label={labels.handles[handle]}
            data-crop={handle}
            disabled={disabled}
            className="photo-handle"
            style={{ left: box.left + box.width * fx, top: box.top + box.height * fy, cursor: CURSORS[handle] }}
            onPointerDown={(event) => begin(event, handle)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(event) => onKey(event, handle)}
          />
        );
      })}
    </>
  );
}
