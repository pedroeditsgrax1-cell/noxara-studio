// Capa del Borrador sobre la vista de la foto. Manual: el trazo va directo al lienzo de la capa
// y se guarda al soltar. Semiautomático: el trazo se dibuja aproximado y al soltar se ajusta a los
// colores de la foto. Automático por color: un clic (o toque) elige la zona.
import { useEffect, useRef, type PointerEvent } from 'react';
import type { Dab } from '../../core/erase/region';
import { outputToSource } from '../../core/photo/geometry';
import type { PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { useErase } from '../../state/erase/store';
import { dabsAlong, type MaskPainter } from '../photo/mask-painter';
import type { Rect } from '../photo/view-math';
import { commitManualStroke, eraseColorAt, eraseSmartStroke } from './actions';

interface EraseLayerProps {
  rect: Rect;
  edit: PhotoEdit;
  source: { width: number; height: number };
  painter: MaskPainter;
  disabled: boolean;
  /** Colores del tema para el trazo en curso. */
  eraseColor: string;
  restoreColor: string;
  /** Cambia cuando llega una vista nueva: el trazo provisional ya está en ella. */
  version: number;
}

/** Un toque con lápiz cambia de tamaño con la presión (entre un cuarto y el tamaño entero). */
function pressureScale(event: PointerEvent<HTMLCanvasElement>, enabled: boolean): number {
  if (!enabled || event.pointerType !== 'pen' || !(event.pressure > 0)) return 1;
  return 0.25 + 0.75 * Math.min(1, event.pressure);
}

/** Un clic se distingue de un trazo: casi no se mueve. */
const CLICK_SLOP = 6;

export function EraseLayer({ rect, edit, source, painter, disabled, eraseColor, restoreColor, version }: EraseLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ pointer: number; last: Dab; screen: [number, number]; start: [number, number]; dabs: Dab[]; moved: boolean } | null>(null);
  const pending = useRef(0);
  const mode = useErase((state) => state.mode);
  const autoKind = useErase((state) => state.autoKind);
  const restore = useErase((state) => state.restore);
  const size = useErase((state) => state.size);
  const hardness = useErase((state) => state.hardness);
  const pressure = useErase((state) => state.pressure);
  const clickMode = mode === 'auto';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
  }, [rect.width, rect.height]);

  // La vista nueva ya trae lo guardado: la capa provisional se limpia.
  useEffect(() => {
    if (stroke.current || pending.current > 0) return;
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }, [version]);

  const screenRadius = () => (size / 100) * Math.max(rect.width, rect.height) * 0.5;

  /** Del punto de la capa al punto de la capa de lo borrado, con el radio a su escala. */
  const toLayer = (x: number, y: number, scale: number): Dab | null => {
    const layer = painter.size;
    if (!layer) return null;
    const radius = screenRadius() * scale;
    const [u, v] = [x / rect.width, y / rect.height];
    const [sx, sy] = outputToSource(edit, source, u, v);
    const [ex, ey] = outputToSource(edit, source, u + radius / rect.width, v);
    const dx = (ex - sx) * layer.width;
    const dy = (ey - sy) * layer.height;
    return { x: sx * layer.width, y: sy * layer.height, radius: Math.max(0.5, Math.hypot(dx, dy)) };
  };

  const drawScreen = (from: [number, number], to: [number, number], scale: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ratio = canvas.width / rect.width;
    context.save();
    context.scale(ratio, ratio);
    context.globalAlpha = 0.45;
    context.strokeStyle = restore ? restoreColor : eraseColor;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = screenRadius() * 2 * scale;
    context.beginPath();
    context.moveTo(from[0], from[1]);
    context.lineTo(to[0] + 0.01, to[1]);
    context.stroke();
    context.restore();
  };

  const local = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [event.clientX - bounds.left, event.clientY - bounds.top];
  };

  const begin = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || event.button !== 0) return;
    if (clickMode && autoKind === 'background') return;
    const point = local(event);
    const scale = pressureScale(event, pressure);
    const dab = toLayer(point[0], point[1], scale);
    if (!dab) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { pointer: event.pointerId, last: dab, screen: point, start: point, dabs: [dab], moved: false };
    if (clickMode) return;
    // Manual: borrar pinta blanco en la capa; recuperar, negro.
    if (mode === 'manual') painter.paint([dab], hardness, restore);
    drawScreen(point, point, scale);
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    const point = local(event);
    if (Math.hypot(point[0] - current.start[0], point[1] - current.start[1]) > CLICK_SLOP) current.moved = true;
    if (clickMode) return;
    const scale = pressureScale(event, pressure);
    const dab = toLayer(point[0], point[1], scale);
    if (!dab) return;
    const along = dabsAlong(current.last, dab);
    if (mode === 'manual') painter.paint(along, hardness, restore);
    else current.dabs.push(...along);
    drawScreen(current.screen, point, scale);
    current.last = dab;
    current.screen = point;
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    stroke.current = null;
    if (event.type === 'pointercancel' && clickMode) return;
    pending.current += 1;
    let work: Promise<void>;
    if (clickMode) {
      if (current.moved) {
        pending.current -= 1;
        return;
      }
      const [u, v] = [current.start[0] / rect.width, current.start[1] / rect.height];
      const [fx, fy] = outputToSource(edit, source, u, v);
      work = eraseColorAt(fx, fy);
    } else if (mode === 'smart') {
      work = eraseSmartStroke(current.dabs);
    } else {
      work = commitManualStroke();
    }
    void work.finally(() => {
      pending.current -= 1;
    });
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={t.erase.canvas}
      data-erase="capa"
      className="brush-layer"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, cursor: clickMode ? 'crosshair' : undefined }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
