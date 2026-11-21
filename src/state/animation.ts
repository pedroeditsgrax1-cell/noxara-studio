// Estado de la línea de tiempo (Etapa 9): si está abierta, el instante del cabezal, si se
// reproduce y qué fotograma clave o pista de audio está elegido. No forma parte del documento.
import { create } from 'zustand';

export interface AnimationState {
  /** La línea de tiempo se ve bajo el lienzo. */
  open: boolean;
  /** Milisegundos desde el inicio de la página actual. */
  time: number;
  playing: boolean;
  /** El lienzo muestra el fotograma del cabezal (encima del editor) en lugar del diseño quieto. */
  previewing: boolean;
  keyframe: { objectId: string; id: string } | null;
  audioClip: string | null;
  /** Mejora, bloque 2: acercamiento de la línea de tiempo (1 = la página cabe entera). */
  zoom: number;
  /** Imán entre clips y con el cabezal al arrastrar. */
  magnet: boolean;
  /** Ventana de subtítulos abierta. */
  subtitles: boolean;
  /** Mejora, bloque 3: plegada, solo queda la barra de reproducción (el lienzo gana el alto). */
  collapsed: boolean;
  /** Alto elegido arrastrando su borde, en píxeles (null: el de siempre). */
  height: number | null;
  /** Mejora, bloque 4: subtítulo recién añadido cuyo campo recibe el foco en la ventana. */
  focusCue: string | null;
  /** Dónde va el próximo medio elegido: al final de su pista o en el cabezal. */
  placeAt: 'end' | 'playhead';
  /** Pista cuyo nombre se está escribiendo. */
  renameTrack: string | null;
  /** Mejora, bloque 7: el imán también pega a los golpes de la música. */
  beatSnap: boolean;
  /** Ventana de momentos recomendados abierta. */
  moments: boolean;
  /** Se abrió en «modo video» (proyecto de video). */
  videoMode: boolean;
}

/** Límites del alto de la línea de tiempo al redimensionarla. */
export const MIN_TIMELINE_HEIGHT = 120;
export const maxTimelineHeight = (viewport: number) => Math.max(MIN_TIMELINE_HEIGHT, Math.round(viewport * 0.75));

export function setTimelineHeight(height: number | null, viewport = typeof window === 'undefined' ? 900 : window.innerHeight): void {
  useAnimation.setState({ height: height === null ? null : Math.round(Math.min(maxTimelineHeight(viewport), Math.max(MIN_TIMELINE_HEIGHT, height))) });
}

export const MIN_TIMELINE_ZOOM = 1;
export const MAX_TIMELINE_ZOOM = 40;

export const INITIAL_ANIMATION_STATE: AnimationState = {
  open: false,
  time: 0,
  playing: false,
  previewing: false,
  keyframe: null,
  audioClip: null,
  zoom: 1,
  magnet: true,
  subtitles: false,
  collapsed: false,
  height: null,
  focusCue: null,
  placeAt: 'end',
  renameTrack: null,
  beatSnap: true,
  moments: false,
  videoMode: false,
};

export function setTimelineZoom(zoom: number): void {
  useAnimation.setState({ zoom: Math.min(MAX_TIMELINE_ZOOM, Math.max(MIN_TIMELINE_ZOOM, Math.round(zoom * 100) / 100)) });
}

export const useAnimation = create<AnimationState>(() => INITIAL_ANIMATION_STATE);

/** Lleva el cabezal a un instante y muestra ese fotograma en el lienzo. */
export function seekTo(time: number): void {
  useAnimation.setState({ time: Math.max(0, time), previewing: true });
}

/** Vuelve a editar el diseño quieto. */
export function stopPreview(): void {
  useAnimation.setState({ playing: false, previewing: false });
}

export function resetAnimationState(): void {
  useAnimation.setState(INITIAL_ANIMATION_STATE);
}
