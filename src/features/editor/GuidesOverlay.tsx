// Guías sobre el lienzo. Son elementos de la interfaz, no del lienzo: así nunca pueden
// colarse en una miniatura ni en lo exportado, y se manejan también con teclado.
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import type { Guide } from '../../core/document/model';
import { toScreen } from '../../editor-engine/viewport';
import { t } from '../../i18n/es-MX';
import { moveGuide, removeGuide } from '../../state/editor/actions';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { useSettings } from '../../state/settings';
import { isOverStage, pointerToDocument, useGuideDraft } from './guideDrag';

const KEY_STEP = 1;
const KEY_STEP_FAST = 10;

interface GuideLineProps {
  guide: Pick<Guide, 'axis' | 'position'> & { id?: string };
  stageRef: RefObject<HTMLDivElement | null>;
  preview?: boolean;
}

function GuideLine({ guide, stageRef, preview }: GuideLineProps) {
  const { axis, position, id } = guide;
  const zoom = useViewport((state) => state.zoom);
  const pan = useViewport((state) => (axis === 'x' ? state.panX : state.panY));
  const offset = toScreen(position, pan, zoom);
  const readOnly = useEditor((state) => state.readOnly);
  const style = axis === 'x' ? { transform: `translateX(${offset}px)` } : { transform: `translateY(${offset}px)` };
  const className = `guide guide-${axis}${preview ? ' guide-preview' : ''}`;

  if (preview || !id) return <div className={className} style={style} aria-hidden />;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || readOnly) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    useGuideDraft.setState({ draft: { axis, position, id } });
  };
  const onPointerMove = (event: PointerEvent) => {
    if (useGuideDraft.getState().draft?.id === id) {
      useGuideDraft.setState({ draft: { axis, position: pointerToDocument(event, axis, stageRef.current), id } });
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (useGuideDraft.getState().draft?.id !== id) return;
    useGuideDraft.setState({ draft: null });
    // Soltarla fuera del lienzo, sobre la regla, la elimina.
    if (isOverStage(event, stageRef.current)) moveGuide(id, pointerToDocument(event, axis, stageRef.current));
    else removeGuide(id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? KEY_STEP_FAST : KEY_STEP;
    const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
    const forward = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
    if (event.key === 'Delete' || event.key === 'Backspace') removeGuide(id);
    else if (event.key === back) moveGuide(id, position - step);
    else if (event.key === forward) moveGuide(id, position + step);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      role="slider"
      tabIndex={readOnly ? -1 : 0}
      aria-label={axis === 'x' ? t.editor.guides.vertical : t.editor.guides.horizontal}
      aria-orientation={axis === 'x' ? 'horizontal' : 'vertical'}
      aria-valuenow={Math.round(position)}
      title={t.editor.guides.hint}
      className={className}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={onKeyDown}
    />
  );
}

export function GuidesOverlay({ stageRef }: { stageRef: RefObject<HTMLDivElement | null> }) {
  const guides = useEditor((state) => currentPage(state)?.guides);
  const show = useSettings((state) => state.editorHelpers.guides);
  const draft = useGuideDraft((state) => state.draft);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* La guía que se arrastra sigue montada: si no, perdería la captura del puntero. */}
      {show &&
        guides?.map((guide) => (
          <GuideLine
            key={guide.id}
            guide={draft?.id === guide.id ? { ...guide, position: draft.position } : guide}
            stageRef={stageRef}
          />
        ))}
      {draft && !draft.id && <GuideLine guide={draft} stageRef={stageRef} preview />}
    </div>
  );
}
