// Colores que el motor del lienzo dibuja por su cuenta. Todo lo de aquí son ayudas de edición:
// nada llega a las miniaturas ni a lo exportado.
import { withAlpha } from './color';
import type { Theme } from './themes';

export interface StageColors {
  /** Asas, marcos y líneas: dos tonos para verse sobre cualquier color de la página. */
  accent: string;
  edge: string;
  /** Relleno del recuadro de selección. */
  selectionWash: string;
  /** Texto en edición. */
  textSelection: string;
  textBorder: string;
  /** Cuadrícula: línea y filo a contratono. */
  grid: string;
  gridEdge: string;
  /** Filo a contratono del borde de la página. */
  frameEdge: string;
  /** Hueco de una imagen que no se pudo leer. */
  holeFill: string;
  holeLine: string;
}

export function stageColors(theme: Theme): StageColors {
  const { accent, onAccent, surface, muted } = theme.tokens;
  return {
    accent,
    edge: onAccent,
    selectionWash: withAlpha(accent, 0.18),
    textSelection: withAlpha(accent, 0.3),
    textBorder: withAlpha(accent, 0.6),
    grid: withAlpha(accent, 0.4),
    gridEdge: withAlpha(onAccent, 0.22),
    frameEdge: withAlpha(onAccent, 0.45),
    holeFill: surface,
    holeLine: muted,
  };
}
