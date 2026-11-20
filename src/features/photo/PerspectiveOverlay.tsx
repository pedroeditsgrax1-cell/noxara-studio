// Cuatro esquinas sobre la foto: el cuadrilátero que marcan pasa a ser la foto entera.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { isValidQuad } from '../../core/photo/geometry';
import { FULL_QUAD, type Quad } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import type { Rect } from './view-math';

interface PerspectiveOverlayProps {
  rect: Rect;
  quad: Quad | null;
  disabled: boolean;
  onLive: (quad: Quad) => void;
  onCommit: (quad: Quad, fromKeyboard: boolean) => void;
  onInvalid: (invalid: boolean) => void;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function moveCorner(quad: Quad, corner: number, x: number, y: number): Quad {
  const next = [...quad] as Quad;
  next[corner * 2] = Math.round(clamp01(x) * 1e5) / 1e5;
  next[corner * 2 + 1] = Math.round(clamp01(y) * 1e5) / 1e5;
  return next;
}

export function PerspectiveOverlay({ rect, quad, disabled, onLive, onCommit, onInvalid }: PerspectiveOverlayProps) {
  const points = quad ?? FULL_QUAD;
  const drag = useRef<{ corner: number; pointer: number; last: Quad } | null>(null);

  const toScreen = (index: number): [number, number] => [
    rect.x + (points[index * 2] as number) * rect.width,
    rect.y + (points[index * 2 + 1] as number) * rect.height,
  ];

  /** Solo se acepta una forma convexa: si no, se avisa y la esquina se queda donde estaba. */
  const accept = (next: Quad): boolean => {
    const valid = isValidQuad(next);
    onInvalid(!valid);
    return valid;
  };

  const begin = (event: PointerEvent<HTMLButtonElement>, corner: number) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { corner, pointer: event.pointerId, last: points };
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const parent = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!parent) return;
    const x = (event.clientX - parent.left - rect.x) / rect.width;
    const y = (event.clientY - parent.top - rect.y) / rect.height;
    const next = moveCorner(current.last, current.corner, x, y);
    if (!accept(next)) return;
    current.last = next;
    onLive(next);
  };

  const end = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    onCommit(current.last, false);
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, corner: number) => {
    const step = event.shiftKey ? 0.05 : 0.005;
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const offset = offsets[event.key];
    if (!offset || disabled) return;
    event.preventDefault();
    event.stopPropagation();
    const next = moveCorner(points, corner, (points[corner * 2] as number) + offset[0], (points[corner * 2 + 1] as number) + offset[1]);
    if (accept(next)) onCommit(next, true);
  };

  const outline = [0, 1, 2, 3].map((index) => toScreen(index).join(',')).join(' ');
  return (
    <>
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
        <polygon points={outline} className="persp-line-edge" />
        <polygon points={outline} className="persp-line" />
      </svg>
      {[0, 1, 2, 3].map((corner) => {
        const [left, top] = toScreen(corner);
        return (
          <button
            key={corner}
            type="button"
            data-corner={corner}
            aria-label={t.photo.perspective.corners[corner]}
            disabled={disabled}
            className="photo-handle cursor-move"
            style={{ left, top }}
            onPointerDown={(event) => begin(event, corner)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(event) => onKey(event, corner)}
          />
        );
      })}
    </>
  );
}
