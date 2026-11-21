// Botón «Ayuda» del asistente (mejora, bloque 8): discreto, en la barra superior de todas las
// pantallas y del editor. Un punto avisa si hay una sugerencia para la pantalla actual.
// También: los anfitriones que descargan el panel, el recorrido y el buzón solo cuando se usan.
import { LifeBuoy } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { contextFor, tipsFor, type AssistantContext } from '../../assistant/tips';
import { startFeedbackSync } from '../../feedback/send';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import { closeAssistant, loadAssistantPrefs, toggleAssistant, useAssistant } from '../../state/assistant';
import { cn } from '../../ui/cn';

const AssistantPanel = lazy(() => import('./AssistantPanel'));
const TourOverlay = lazy(() => import('./TourOverlay'));
const FeedbackDialog = lazy(() => import('../feedback/FeedbackDialog'));

/** En qué parte de la app está la persona (para las sugerencias). */
export function useAssistantContext(): AssistantContext {
  const { pathname } = useLocation();
  const video = useAnimation((state) => state.videoMode || state.open);
  return contextFor(pathname, { video });
}

export function useContextTips() {
  const context = useAssistantContext();
  const tips = useAssistant((state) => state.tips);
  return tipsFor(context, tips);
}

export function AssistantButton({ className }: { className?: string }) {
  const open = useAssistant((state) => state.open);
  const tips = useContextTips();
  const hasTip = tips.length > 0;
  const label = hasTip ? t.asistente.buttonWithTip : t.asistente.button;
  return (
    <button
      type="button"
      aria-label={label}
      title={`${t.asistente.button} (${t.asistente.shortcutHint})`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-keyshortcuts="F1"
      className={cn('assistant-button', className)}
      onClick={toggleAssistant}
      data-asistente-boton=""
      data-sugerencia={hasTip || undefined}
    >
      <LifeBuoy size={17} aria-hidden />
      {hasTip && <span className="assistant-dot" aria-hidden />}
    </button>
  );
}

/** Panel, recorrido y buzón: se montan en la raíz para estar en todas las pantallas. */
export function AssistantHosts() {
  const open = useAssistant((state) => state.open);
  const tour = useAssistant((state) => state.tour);
  const feedback = useAssistant((state) => state.feedbackOpen);

  useEffect(() => {
    void loadAssistantPrefs();
    return startFeedbackSync();
  }, []);

  // F1 abre y cierra el asistente desde cualquier pantalla.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F1' || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      toggleAssistant();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Al cambiar de pantalla el panel se cierra (si sigue abierto, ya no habla de lo que se ve).
  const { pathname } = useLocation();
  useEffect(() => {
    closeAssistant();
  }, [pathname]);

  return (
    <Suspense fallback={null}>
      {open && <AssistantPanel />}
      {tour && <TourOverlay />}
      {feedback && <FeedbackDialog />}
    </Suspense>
  );
}
