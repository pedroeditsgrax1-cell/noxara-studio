// Dibujo a mano libre (versión 1.2.2). Mientras «Dibujar» está encendido, esta capa recibe el
// lápiz, el dedo o el ratón sobre el lienzo; cada trazo se vuelve un dibujo vectorial editable
// (un paso de deshacer cada uno). Esc o «Listo» terminan.
import { Brush, Check, Highlighter, Pencil } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { strokeToVector, type Point } from '../../core/document/freehand';
import type { VectorObject } from '../../core/document/model';
import { insertReadyObjects, newObjectBase, setSelection } from '../../state/editor/actions';
import { getEngine } from '../../state/editor/session';
import { useEditor, useViewport } from '../../state/editor/store';
import { DRAW_TOOLS, setDrawing, useDraw, type DrawTool } from '../../state/draw';
import { rememberColor } from '../../state/recent-colors';

const TOOLS: [DrawTool, string, typeof Pencil][] = [
  ['pencil', 'Lápiz', Pencil],
  ['brush', 'Pincel', Brush],
  ['marker', 'Marcador', Highlighter],
];

function strokeWidth(tool: DrawTool, scale: number): number {
  const doc = useEditor.getState().doc;
  const short = doc ? Math.min(doc.width, doc.height) : 1000;
  return Math.max(1, Math.round(short * DRAW_TOOLS[tool].size * scale * 10) / 10);
}

export function DrawOverlay() {
  const on = useDraw((state) => state.on);
  const { tool, color, scale } = useDraw();
  const viewport = useViewport();
  const layer = useRef<HTMLDivElement>(null);
  const points = useRef<Point[]>([]);
  const [live, setLive] = useState<Point[]>([]);

  useEffect(() => {
    if (!on) return;
    getEngine()?.finishTextEditing();
    setSelection([]);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);

  // Al salir del editor el modo se apaga.
  useEffect(() => () => setDrawing(false), []);

  if (!on) return null;
  const width = strokeWidth(tool, scale);
  const { opacity } = DRAW_TOOLS[tool];

  const toDoc = (event: PointerEvent): Point => {
    const rect = (layer.current as HTMLDivElement).getBoundingClientRect();
    const { zoom, panX, panY } = useViewport.getState();
    return { x: (event.clientX - rect.left - panX) / zoom, y: (event.clientY - rect.top - panY) / zoom };
  };

  const finish = () => {
    const stroke = strokeToVector(points.current, width);
    points.current = [];
    setLive([]);
    if (!stroke || useEditor.getState().readOnly) return;
    const object: VectorObject = {
      ...newObjectBase('Dibujo'),
      type: 'vector',
      x: stroke.x,
      y: stroke.y,
      width: stroke.width,
      height: stroke.height,
      viewWidth: stroke.width,
      viewHeight: stroke.height,
      parts: [{ d: stroke.d, fill: null, stroke: color, strokeWidth: width, opacity, linecap: 'round', linejoin: 'round', fillRule: 'nonzero', transform: null }],
    };
    insertReadyObjects([object], []);
  };

  const path = live.length > 0 ? `M${live.map((point) => `${point.x} ${point.y}`).join('L')}` : '';

  return (
    <>
      <div
        ref={layer}
        className="absolute inset-0 z-10 cursor-crosshair touch-none"
        data-capa-dibujo=""
        onPointerDown={(event) => {
          if (event.button !== 0 && event.pointerType === 'mouse') return;
          event.currentTarget.setPointerCapture(event.pointerId);
          points.current = [toDoc(event)];
          setLive(points.current);
        }}
        onPointerMove={(event) => {
          if (points.current.length === 0) return;
          const events = typeof event.nativeEvent.getCoalescedEvents === 'function' ? event.nativeEvent.getCoalescedEvents() : [];
          const fresh = events.length > 0 ? events.map((item) => toDoc(item as unknown as PointerEvent)) : [toDoc(event)];
          points.current = [...points.current, ...fresh];
          setLive(points.current);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          <g transform={`translate(${viewport.panX} ${viewport.panY}) scale(${viewport.zoom})`}>
            {path && <path d={path} fill="none" stroke={color} strokeWidth={width} strokeOpacity={opacity} strokeLinecap="round" strokeLinejoin="round" />}
          </g>
        </svg>
      </div>
      <div className="draw-bar absolute top-2 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-1 border border-line bg-tint-strong p-1 text-xs" role="toolbar" aria-label="Dibujar">
        {TOOLS.map(([value, label, Icon]) => (
          <button key={value} type="button" className="panel-icon" aria-pressed={tool === value} title={label} aria-label={label} onClick={() => useDraw.setState({ tool: value })}>
            <Icon size={16} aria-hidden />
          </button>
        ))}
        <span className="float-color" title="Color">
          <input
            type="color"
            aria-label="Color del trazo"
            value={color.slice(0, 7).toLowerCase()}
            onChange={(event) => {
              useDraw.setState({ color: event.target.value.toUpperCase() });
              rememberColor(event.target.value);
            }}
          />
        </span>
        <label className="flex items-center gap-1 px-1">
          <span className="sr-only">Grosor</span>
          <input type="range" min={0.25} max={4} step={0.25} value={scale} className="w-20 accent-highlight" aria-label="Grosor" onChange={(event) => useDraw.setState({ scale: Number(event.target.value) })} />
        </label>
        <button type="button" className="panel-action" onClick={() => setDrawing(false)}>
          <Check size={15} aria-hidden />
          Listo
        </button>
      </div>
    </>
  );
}
