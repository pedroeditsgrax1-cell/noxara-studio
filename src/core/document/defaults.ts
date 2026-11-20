// Valores iniciales de lo que se dibuja. Son contenido del diseño, no interfaz:
// nunca salen del tema y por eso viven aquí y no en los paneles.
import type { GradientPaint, Shadow } from './model';

export const DESIGN_DEFAULTS = {
  violet: '#7C3AED',
  violetLight: '#A78BFA',
  ink: '#111111',
  white: '#FFFFFF',
  frameFill: '#D4D4D8',
  strokeWidth: 4,
  /** Mejora, bloque 5: caja de fondo de un texto y color de las palabras resaltadas. */
  textBox: '#000000B3',
  highlight: '#FACC15',
};

export const DEFAULT_SHADOW: Shadow = { color: '#00000066', blur: 18, offsetX: 6, offsetY: 8 };

export function defaultGradient(from: string): GradientPaint {
  return { angle: 90, from, to: from.toUpperCase().startsWith('#7C3AED') ? DESIGN_DEFAULTS.ink : DESIGN_DEFAULTS.violet };
}

/** Degradados listos para fondos. */
export const GRADIENT_PRESETS: readonly GradientPaint[] = [
  { angle: 135, from: '#7C3AED', to: '#111111' },
  { angle: 90, from: '#F97316', to: '#DB2777' },
  { angle: 45, from: '#0EA5E9', to: '#22D3EE' },
  { angle: 160, from: '#14532D', to: '#84CC16' },
  { angle: 0, from: '#FDE68A', to: '#FB7185' },
  { angle: 120, from: '#1E293B', to: '#64748B' },
];

/** Colores de partida de patrones y texturas. */
export const TILE_DEFAULTS = { color: '#7C3AED', base: '#F5F3FF' };
export const TEXTURE_DEFAULTS = { color: '#57534E', base: '#F5F5F4' };
