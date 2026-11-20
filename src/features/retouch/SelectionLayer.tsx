// Capa para seleccionar lo que se elimina: pincel, polígono o rectángulo, sobre la foto en su
// espacio original. La selección se ve teñida con el acento del tema; el trazo se ve al momento.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dabsBetween, steadyPoint, type Dab, type SelectionOp } from '../../core/retouch/selection';
import { t } from '../../i18n/es-MX';
import { retouchSelection } from '../../state/retouch/selection';
import { useRetouch } from '../../state/retouch/store';
import type { Rect } from '../photo/view-math';

interface SelectionLayerProps {
  rect: Rect;
  /** Tamaño del original, para que el pincel mida en la foto y no en la pantalla. */
  source: { width: number; height: number };
  /** Color del tinte (acento del tema) en [r, g, b]. */
  tint: [number, number, number];
  disabled: boolean;
}

type Point = { x: number; y: number };

/** Distancia en píxeles de pantalla para cerrar el polígono con un clic en el primer punto. */
const CLOSE_DISTANCE = 10;

/** Pinta el tinte de la selección en el lienzo de la capa (a la resolución de la selección). */
function paintOverlay(canvas: HTMLCanvasElement, tint: [number, number, number], dirty: { x: number; y: number; width: number; height: number } | null): void {
  const image = retouchSelection.image;
  const context = canvas.getContext('2d');
  if (!image || !context) return;
  if (canvas.width !== image.width || canvas.height !== image.height) {
    canvas.width = image.width;
    canvas.height = image.height;
    dirty = null;
  }
  const area = dirty ?? { x: 0, y: 0, width: image.width, height: image.height };
  const pixels = context.createImageData(area.width, area.height);
  for (let y = 0; y < area.height; y += 1) {
    const row = (area.y + y) * image.width + area.x;
    for (let x = 0; x < area.width; x += 1) {
      const value = image.data[row + x] as number;
      if (value === 0) continue;
      const i = (y * area.width + x) * 4;
      pixels.data[i] = tint[0];
      pixels.data[i + 1] = tint[1];
      pixels.data[i + 2] = tint[2];
      pixels.data[i + 3] = Math.round(value * 0.6);
    }
  }
  context.putImageData(pixels, area.x, area.y);
}

export function SelectionLayer({ rect, source, tint, disabled }: SelectionLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tool = useRetouch((state) => state.selectTool);
  const op = useRetouch((state) => state.op);
  const brush = useRetouch((state) => state.brush);
  const show = useRetouch((state) => state.showSelection);
  const stroke = useRef<{ pointer: number; last: Dab; steady: Point; op: SelectionOp } | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [polygon, setPolygon] = useState<Point[]>([]);
  const polygonRef = useRef<Point[]>([]);
  polygonRef.current = polygon;
  const [drag, setDrag] = useState<{ pointer: number; from: Point; to: Point; op: SelectionOp } | null>(null);
  const tintRef = useRef(tint);
  tintRef.current = tint;

  // La selección se pinta entera al montar y al cambiar de tema; luego solo lo que cambia.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintOverlay(canvas, tint, null);
    return retouchSelection.subscribe((dirty) => {
      const current = canvasRef.current;
      if (current) paintOverlay(current, tintRef.current, dirty);
    });
  }, [tint]);

  // Un polígono a medias se descarta al cambiar de herramienta.
  useEffect(() => {
    setPolygon([]);
  }, [tool]);
  useEffect(() => {
    useRetouch.setState({ polygonOpen: polygon.length > 0 });
  }, [polygon.length]);
  useEffect(() => () => useRetouch.setState({ polygonOpen: false }), []);

  // Esc e Intro para el polígono los avisa el teclado global con estos eventos.
  useEffect(() => {
    const onCancel = () => setPolygon([]);
    const onClose = () => {
      closePolygon(polygonRef.current);
      setPolygon([]);
    };
    window.addEventListener('noxara:polygon-cancel', onCancel);
    window.addEventListener('noxara:polygon-close', onClose);
    return () => {
      window.removeEventListener('noxara:polygon-cancel', onCancel);
      window.removeEventListener('noxara:polygon-close', onClose);
    };
  });

  const image = retouchSelection.image;
  const scale = image ? image.width / rect.width : 1;

  /** De la capa (píxeles CSS) a la selección. */
  const toSelection = (point: Point): Point => ({ x: point.x * scale, y: point.y * scale });
  const radius = () => ((brush.size / 100) * Math.max(source.width, source.height) * 0.5 * (image?.width ?? 1)) / source.width;
  const screenRadius = (brush.size / 100) * Math.max(rect.width, rect.height) * 0.5;

  const local = (event: PointerEvent<HTMLElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const opFor = (event: PointerEvent<HTMLElement>): SelectionOp => (event.altKey ? 'subtract' : event.shiftKey ? 'add' : op);

  const closePolygon = (points: Point[]) => {
    if (points.length >= 3) retouchSelection.polygon(points.map(toSelection), useRetouch.getState().op);
  };

  const begin = (event: PointerEvent<HTMLElement>) => {
    if (disabled || event.button !== 0) return;
    const point = local(event);
    event.preventDefault();
    if (tool === 'polygon') {
      const first = polygon[0];
      if (first && polygon.length >= 3 && Math.hypot(point.x - first.x, point.y - first.y) <= CLOSE_DISTANCE) {
        closePolygon(polygon);
        setPolygon([]);
      } else if (event.detail >= 2 && polygon.length >= 2) {
        // Doble clic: cierra con el punto actual.
        closePolygon([...polygon, point]);
        setPolygon([]);
      } else {
        setPolygon([...polygon, point]);
      }
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === 'rect') {
      setDrag({ pointer: event.pointerId, from: point, to: point, op: opFor(event) });
      return;
    }
    const at = toSelection(point);
    const dab = { x: at.x, y: at.y, radius: radius() };
    const strokeOp = opFor(event);
    retouchSelection.beginStroke();
    retouchSelection.paint([dab], brush.hardness, strokeOp);
    stroke.current = { pointer: event.pointerId, last: dab, steady: at, op: strokeOp };
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    const point = local(event);
    setCursor(point);
    if (drag && drag.pointer === event.pointerId) {
      setDrag({ ...drag, to: point });
      return;
    }
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    const steady = steadyPoint(current.steady, toSelection(point), brush.precision);
    const dab = { x: steady.x, y: steady.y, radius: radius() };
    retouchSelection.paint(dabsBetween(current.last, dab), brush.hardness, current.op);
    current.last = dab;
    current.steady = steady;
  };

  const end = (event: PointerEvent<HTMLElement>) => {
    if (drag && drag.pointer === event.pointerId) {
      const from = toSelection(drag.from);
      const to = toSelection(local(event));
      setDrag(null);
      if (Math.abs(to.x - from.x) >= 1 && Math.abs(to.y - from.y) >= 1) retouchSelection.rect(from.x, from.y, to.x, to.y, drag.op);
      return;
    }
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    stroke.current = null;
    retouchSelection.endStroke();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (tool !== 'polygon' || polygon.length === 0) return;
    if (event.key === 'Backspace') {
      event.preventDefault();
      setPolygon(polygon.slice(0, -1));
    }
  };

  const outline = polygon.map((point) => `${point.x},${point.y}`).join(' ');
  const rectShape = drag
    ? { x: Math.min(drag.from.x, drag.to.x), y: Math.min(drag.from.y, drag.to.y), width: Math.abs(drag.to.x - drag.from.x), height: Math.abs(drag.to.y - drag.from.y) }
    : null;

  return (
    <div
      role="img"
      aria-label={t.retouch.layer}
      tabIndex={-1}
      data-retouch="capa"
      className="brush-layer"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={() => setCursor(null)}
      onKeyDown={onKeyDown}
    >
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" style={{ visibility: show ? 'visible' : 'hidden' }} />
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        {polygon.length > 0 && (
          <>
            <polyline className="persp-line-edge" points={cursor ? `${outline} ${cursor.x},${cursor.y}` : outline} />
            <polyline className="persp-line" points={cursor ? `${outline} ${cursor.x},${cursor.y}` : outline} />
            {polygon.map((point, index) => (
              <rect key={index} className="retouch-vertex" x={point.x - 4} y={point.y - 4} width={8} height={8} />
            ))}
          </>
        )}
        {rectShape && (
          <>
            <rect className="persp-line-edge" {...rectShape} />
            <rect className="persp-line" {...rectShape} />
          </>
        )}
        {tool === 'brush' && cursor && !disabled && (
          <>
            <circle className="persp-line-edge" cx={cursor.x} cy={cursor.y} r={screenRadius} />
            <circle className="persp-line" cx={cursor.x} cy={cursor.y} r={screenRadius} />
          </>
        )}
      </svg>
    </div>
  );
}
