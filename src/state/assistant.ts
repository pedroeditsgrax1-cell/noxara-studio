// Estado del asistente, de los recorridos guiados y del buzón (mejora, bloque 8). Lo pesado (la
// ayuda, los recorridos y el formulario) se descarga al abrirlo; aquí solo vive lo que se ve siempre.
import { create } from 'zustand';
import { DEFAULT_TIP_PREFS, loadTipPrefs, saveTipPrefs, type TipPrefs } from '../storage/assistant';

export type AssistantTab = 'ask' | 'tours' | 'inbox';

interface AssistantState {
  open: boolean;
  tab: AssistantTab;
  /** Pregunta escrita (se conserva al cerrar y volver a abrir). */
  query: string;
  /** Artículo abierto en «Preguntar». */
  article: string | null;
  /** Ventana del buzón abierta (desde Configuración o el menú «⋯»). */
  feedbackOpen: boolean;
  /** Recorrido en marcha. */
  tour: { id: string; step: number } | null;
  tips: TipPrefs;
  /** Mensajes del buzón a la espera de conexión. */
  pending: number;
}

export const useAssistant = create<AssistantState>(() => ({
  open: false,
  tab: 'ask',
  query: '',
  article: null,
  feedbackOpen: false,
  tour: null,
  tips: DEFAULT_TIP_PREFS,
  pending: 0,
}));

export function openAssistant(tab: AssistantTab = 'ask', options: { article?: string | null } = {}): void {
  useAssistant.setState((state) => ({
    open: true,
    tab,
    article: options.article !== undefined ? options.article : state.article,
    feedbackOpen: false,
  }));
}

export function closeAssistant(): void {
  useAssistant.setState({ open: false });
}

export function toggleAssistant(): void {
  if (useAssistant.getState().open) closeAssistant();
  else openAssistant(useAssistant.getState().tab);
}

export function openFeedback(): void {
  useAssistant.setState({ feedbackOpen: true, open: false });
}

export function closeFeedback(): void {
  useAssistant.setState({ feedbackOpen: false });
}

/** Empieza un recorrido: el asistente se cierra para dejar ver la pantalla. */
export function startTour(id: string): void {
  useAssistant.setState({ tour: { id, step: 0 }, open: false, feedbackOpen: false });
}

export function setTourStep(step: number): void {
  useAssistant.setState((state) => (state.tour ? { tour: { ...state.tour, step } } : {}));
}

export function endTour(): void {
  useAssistant.setState({ tour: null });
}

let tipsLoaded = false;

export async function loadAssistantPrefs(): Promise<void> {
  if (tipsLoaded) return;
  tipsLoaded = true;
  try {
    useAssistant.setState({ tips: await loadTipPrefs() });
  } catch {
    // Sin IndexedDB se usan las de siempre; nada se rompe.
  }
}

async function saveTips(tips: TipPrefs): Promise<void> {
  useAssistant.setState({ tips });
  try {
    await saveTipPrefs(tips);
  } catch {
    // Se queda en memoria durante esta visita.
  }
}

export function dismissTip(id: string): Promise<void> {
  const tips = useAssistant.getState().tips;
  if (tips.dismissed.includes(id)) return Promise.resolve();
  return saveTips({ ...tips, dismissed: [...tips.dismissed, id] });
}

export function setTipsEnabled(enabled: boolean): Promise<void> {
  return saveTips({ ...useAssistant.getState().tips, enabled });
}

export function resetTips(): Promise<void> {
  return saveTips({ ...useAssistant.getState().tips, dismissed: [] });
}
