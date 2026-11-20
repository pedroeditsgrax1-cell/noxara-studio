// Reglas. Se dibujan en un <canvas> propio y de ellas salen las guías al arrastrar.
import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { rulerTicks } from '../../editor-engine/viewport';
import { t } from '../../i18n/es-MX';
import { addGuide } from '../../state/editor/actions';
import { useViewport } from '../../state/editor/store';
import { useSettings } from '../../state/settings';
import { getTheme, type ThemeId } from '../../theme/themes';
import { useGuideDraft, pointerToDocument, isOverStage } from './guideDrag';

const THICKNESS = 22;

interface RulerProps {
  axis: 'x' | 'y';
  stageRef: RefObject<HTMLDivElement | null>;
}

function drawRuler(canvas: HTMLCanvasElement, axis: 'x' | 'y', pan: number, zoom: number, theme: ThemeId): void {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, width, height);
  const length = axis === 'x' ? width : height;
  const { step, ticks } = rulerTicks(pan, zoom, length);
  const { highlight, content } = getTheme(theme).tokens;
  ctx.strokeStyle = highlight;
  ctx.fillStyle = content;
  ctx.font = '10px "Inter Variable", "Segoe UI", sans-serif';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const { offset, value } of ticks) {
    const at = Math.round(offset) + 0.5;
    for (let index = 1; index < 5; index += 1) {
      const minor = Math.round(offset + (index * step * zoom) / 5) + 0.5;
      if (axis === 'x') {
        ctx.moveTo(minor, THICKNESS - 5);
        ctx.lineTo(minor, THICKNESS);
      } else {
        ctx.moveTo(THICKNESS - 5, minor);
        ctx.lineTo(THICKNESS, minor);
      }
    }
    if (axis === 'x') {
      ctx.moveTo(at, 0);
      ctx.lineTo(at, THICKNESS);
      ctx.fillText(String(Math.round(value)), at + 3, 10);
    } else {
      ctx.moveTo(0, at);
      ctx.lineTo(THICKNESS, at);
      ctx.save();
      ctx.translate(10, at + 3);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(value)), 0, 0);
      ctx.restore();
    }
  }
  ctx.stroke();
}

export function Ruler({ axis, stageRef }: RulerProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const zoom = useViewport((state) => state.zoom);
  const panX = useViewport((state) => state.panX);
  const panY = useViewport((state) => state.panY);
  // El ancho también cambia sin que cambie el zoom: al abrir un panel, por ejemplo.
  const span = useViewport((state) => (axis === 'x' ? state.width : state.height));
  const pan = axis === 'x' ? panX : panY;
  const theme = useSettings((state) => state.theme);

  useLayoutEffect(() => {
    if (ref.current) drawRuler(ref.current, axis, pan, zoom, theme);
  }, [axis, pan, zoom, span, theme]);

  // Una regla horizontal crea guías horizontales, que se miden en y.
  const guideAxis = axis === 'x' ? 'y' : 'x';
  const position = (event: PointerEvent) => pointerToDocument(event, guideAxis, stageRef.current);

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    useGuideDraft.setState({ draft: { axis: guideAxis, position: position(event) } });
  };

  const onPointerMove = (event: PointerEvent) => {
    if (useGuideDraft.getState().draft) useGuideDraft.setState({ draft: { axis: guideAxis, position: position(event) } });
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!useGuideDraft.getState().draft) return;
    useGuideDraft.setState({ draft: null });
    if (isOverStage(event, stageRef.current)) addGuide(guideAxis, position(event));
  };

  return (
    <canvas
      ref={ref}
      role="presentation"
      title={t.editor.guides.rulerHint}
      className={axis === 'x' ? 'ruler ruler-x' : 'ruler ruler-y'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => useGuideDraft.setState({ draft: null })}
    />
  );
}
