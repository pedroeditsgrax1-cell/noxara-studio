// Modo «Dibujar» (versión 1.2.2): lápiz, pincel y marcador a mano libre sobre la página.
import { create } from 'zustand';
import { DESIGN_DEFAULTS } from '../core/document/defaults';

export type DrawTool = 'pencil' | 'brush' | 'marker';

/** Grosor como fracción del lado corto de la página, y transparencia del trazo. */
export const DRAW_TOOLS: Record<DrawTool, { size: number; opacity: number }> = {
  pencil: { size: 0.004, opacity: 1 },
  brush: { size: 0.012, opacity: 1 },
  marker: { size: 0.03, opacity: 0.5 },
};

interface DrawState {
  on: boolean;
  tool: DrawTool;
  color: string;
  /** Multiplica el grosor de la herramienta (de 0.25 a 4). */
  scale: number;
}

export const useDraw = create<DrawState>(() => ({ on: false, tool: 'brush', color: DESIGN_DEFAULTS.ink, scale: 1 }));

export const setDrawing = (on: boolean) => useDraw.setState({ on });
