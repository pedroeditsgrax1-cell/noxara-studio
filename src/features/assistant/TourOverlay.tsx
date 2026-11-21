// Recorrido guiado (mejora, bloque 8): un marco señala el botón real y una tarjeta explica el paso,
// con Siguiente, Atrás y Salir siempre a la vista. No tapa la app: se puede pulsar el botón
// señalado y seguir. Si el botón no está a la vista, el paso abre lo que haga falta (la línea de
// tiempo, el panel) o se explica en el centro: nunca deja a nadie atascado.
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { findTour, type TourPrepare, type TourStep } from '../../assistant/tours';
import { t } from '../../i18n/es-MX';
import { endTour, setTourStep, useAssistant } from '../../state/assistant';
import { toastSuccess } from '../../state/toasts';
import { Button, IconButton } from '../../ui/Button';
import { placeCard, splitTargets } from './tour-place';

const copy = t.asistente;
/** Mientras se busca el botón (tras abrir un panel) no se dice todavía que falta. */
const SEARCH_MS = 1500;
const POLL_MS = 250;

function isVisible(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement) || !element.isConnected) return false;
  if (element.closest('[inert]')) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  if (rect.right <= 0 || rect.left >= window.innerWidth) return false;
  return getComputedStyle(element).visibility !== 'hidden';
}

/** El primer botón visible del paso, en el orden de preferencia de sus selectores. */
export function findTarget(target: string | undefined): HTMLElement | null {
  if (!target) return null;
  for (const selector of splitTargets(target)) {
    let found: NodeListOf<Element>;
    try {
      found = document.querySelectorAll(selector);
    } catch {
      continue;
    }
    for (const element of found) if (isVisible(element)) return element;
  }
  return null;
}

function inEditor(pathname: string): boolean {
  return pathname.startsWith('/proyecto/');
}

async function prepare(kind: TourPrepare | undefined): Promise<void> {
  if (!kind || !inEditor(location.pathname)) return;
  if (kind === 'open-timeline') {
    const { useAnimation } = await import('../../state/animation');
    if (!useAnimation.getState().open || useAnimation.getState().collapsed) {
      const { getEngine } = await import('../../state/editor/session');
      getEngine()?.finishTextEditing();
      useAnimation.setState({ open: true, collapsed: false });
    }
  } else if (kind === 'open-panel' && window.innerWidth < 1024) {
    const { useEditor } = await import('../../state/editor/store');
    useEditor.setState({ panelOpen: true });
  }
}

function reducedMotion(): boolean {
  return document.documentElement.dataset.reduceMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Status = 'searching' | 'found' | 'missing';

/** Texto del paso cuando su botón no está a la vista. */
function missingText(step: TourStep, editor: boolean): string {
  if (step.fallback) return step.fallback;
  if (step.where === 'editor' && !editor) return copy.tourEditorOnly;
  return step.target ? copy.tourMissing : step.text;
}

export default function TourOverlay() {
  const tour = useAssistant((state) => state.tour);
  const definition = tour ? findTour(tour.id) : undefined;
  const index = tour?.step ?? 0;
  const step = definition?.steps[index];
  const { pathname } = useLocation();
  const editor = inEditor(pathname);
  const [status, setStatus] = useState<Status>('searching');
  const targetRef = useRef<HTMLElement | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const textId = useId();

  // Busca el botón del paso; sigue mirando por si la persona llega a esa pantalla.
  useEffect(() => {
    if (!step) return;
    let stopped = false;
    let timer = 0;
    const started = performance.now();
    targetRef.current = null;
    setStatus(step.target ? 'searching' : 'missing');
    if (!step.target) return;
    void prepare(step.prepare);
    const look = () => {
      if (stopped) return;
      const element = findTarget(step.target);
      if (element) {
        if (targetRef.current !== element) {
          const first = targetRef.current === null;
          targetRef.current = element;
          if (first) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
        }
        setStatus('found');
      } else {
        targetRef.current = null;
        setStatus(performance.now() - started < SEARCH_MS ? 'searching' : 'missing');
      }
      timer = window.setTimeout(look, performance.now() - started < SEARCH_MS ? POLL_MS : 700);
    };
    look();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [step, pathname]);

  // Al cambiar de paso el foco va al título de la tarjeta (lo leen los lectores de pantalla).
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [index, definition]);

  // Marco y tarjeta siguen al botón cada fotograma (si se desplaza o cambia el tamaño).
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      const card = cardRef.current;
      const ring = ringRef.current;
      const element = status === 'found' ? targetRef.current : null;
      const rect = element && element.isConnected ? element.getBoundingClientRect() : null;
      if (ring) {
        if (rect) {
          ring.style.display = 'block';
          ring.style.left = `${rect.left - 4}px`;
          ring.style.top = `${rect.top - 4}px`;
          ring.style.width = `${rect.width + 8}px`;
          ring.style.height = `${rect.height + 8}px`;
        } else ring.style.display = 'none';
      }
      if (card) {
        const box = rect ? { left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 } : null;
        const spot = placeCard(box, { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
        card.style.left = `${Math.round(spot.left)}px`;
        card.style.top = `${Math.round(spot.top)}px`;
        card.dataset.lado = spot.side;
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [status, index]);

  useEffect(() => {
    if (!definition) endTour();
  }, [definition]);

  if (!definition || !step || !tour) return null;
  const total = definition.steps.length;
  const last = index === total - 1;
  const next = () => {
    if (last) {
      endTour();
      toastSuccess(copy.tourFinished);
    } else setTourStep(index + 1);
  };
  const back = () => setTourStep(Math.max(0, index - 1));
  const runAction = async () => {
    if (step.action?.kind === 'open-export' && editor) {
      const { getEngine } = await import('../../state/editor/session');
      const { useEditor } = await import('../../state/editor/store');
      getEngine()?.finishTextEditing();
      useEditor.setState({ exportOpen: true });
    }
    endTour();
  };
  const text = status === 'missing' ? missingText(step, editor) : step.text;
  const waiting = status === 'missing' && step.target !== undefined && ((step.where === 'editor' && !editor) || (step.where === 'shell' && editor));

  return (
    <>
      <div ref={ringRef} className="tour-ring" aria-hidden data-recorrido-marco="" />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="tour-card animate-rise"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            endTour();
          }
        }}
        data-recorrido-tarjeta={definition.id}
        data-paso={index}
        data-estado={status}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs text-highlight">
            {copy.tourLabel(definition.title)} · {copy.tourProgress(index + 1, total)}
          </p>
          <IconButton label={copy.tourExit} className="-mt-1.5 -mr-1.5 size-8!" onClick={endTour} data-recorrido-salir="">
            <X size={16} aria-hidden />
          </IconButton>
        </div>
        <h2 ref={headingRef} id={titleId} tabIndex={-1} className="mt-1 text-base font-semibold outline-none">
          {step.title}
        </h2>
        <p id={textId} className="mt-1 text-sm">
          {text}
        </p>
        {waiting && <p className="mt-1 text-xs text-muted">{copy.tourWaiting}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" className="min-h-9! px-2!" disabled={index === 0} onClick={back} data-recorrido-atras="">
            <ArrowLeft size={15} aria-hidden />
            {copy.tourBack}
          </Button>
          <div className="flex flex-wrap gap-2">
            {step.action && editor && (
              <Button variant="outline" className="min-h-9! px-3!" onClick={() => void runAction()} data-recorrido-accion={step.action.kind}>
                {step.action.label}
              </Button>
            )}
            <Button variant="primary" className="min-h-9! px-4!" onClick={next} data-recorrido-siguiente="">
              {last ? copy.tourDone : copy.tourNext}
              {!last && <ArrowRight size={15} aria-hidden />}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
