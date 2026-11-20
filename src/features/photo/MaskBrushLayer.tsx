// Capa para pintar la máscara. El trazo se ve al momento en una capa propia; al soltar se
// guarda la máscara y la foto se vuelve a procesar con ella.
import { useEffect, useRef, type PointerEvent } from 'react';
import { outputToSource } from '../../core/photo/geometry';
import type { PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import type { Brush } from '../../state/photo/store';
import { dabsAlong, type Dab, type MaskPainter } from './mask-painter';
import type { Rect } from './view-math';

interface MaskBrushLayerProps {
  rect: Rect;
  edit: PhotoEdit;
  source: { width: number; height: number };
  painter: MaskPainter;
  brush: Brush;
  /** Colores del tema para el trazo en curso. */
  paintColor: string;
  eraseColor: string;
  disabled: boolean;
  /** Cambia cuando llega una vista nueva: el trazo provisional ya está en ella. */
  version: number;
  onStroke: () => Promise<void>;
}

export function MaskBrushLayer({ rect, edit, source, painter, brush, paintColor, eraseColor, disabled, version, onStroke }: MaskBrushLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ pointer: number; last: Dab; screen: [number, number] } | null>(null);
  const pending = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
  }, [rect.width, rect.height]);

  // La vista nueva ya trae los trazos guardados: la capa provisional se limpia.
  useEffect(() => {
    if (stroke.current || pending.current > 0) return;
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }, [version]);

  const screenRadius = () => (brush.size / 100) * Math.max(rect.width, rect.height) * 0.5;

  /** Del punto de la capa al punto de la máscara, con el radio convertido a su escala. */
  const toMask = (x: number, y: number): Dab | null => {
    const size = painter.size;
    if (!size) return null;
    const radius = screenRadius();
    const [u, v] = [x / rect.width, y / rect.height];
    const [sx, sy] = outputToSource(edit, source, u, v);
    const [ex, ey] = outputToSource(edit, source, u + radius / rect.width, v);
    const dx = (ex - sx) * size.width;
    const dy = (ey - sy) * size.height;
    return { x: sx * size.width, y: sy * size.height, radius: Math.max(0.5, Math.hypot(dx, dy)) };
  };

  const drawScreen = (from: [number, number], to: [number, number]) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ratio = canvas.width / rect.width;
    context.save();
    context.scale(ratio, ratio);
    context.globalAlpha = 0.45;
    context.strokeStyle = brush.erase ? eraseColor : paintColor;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = screenRadius() * 2;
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
    const point = local(event);
    const dab = toMask(point[0], point[1]);
    if (!dab) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { pointer: event.pointerId, last: dab, screen: point };
    painter.paint([dab], brush.hardness, brush.erase);
    drawScreen(point, point);
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    const point = local(event);
    const dab = toMask(point[0], point[1]);
    if (!dab) return;
    painter.paint(dabsAlong(current.last, dab), brush.hardness, brush.erase);
    drawScreen(current.screen, point);
    current.last = dab;
    current.screen = point;
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    stroke.current = null;
    pending.current += 1;
    void onStroke().finally(() => {
      pending.current -= 1;
    });
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={t.photo.mask.canvas}
      data-brush="capa"
      className="brush-layer"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
