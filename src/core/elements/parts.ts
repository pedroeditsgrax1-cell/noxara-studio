// Piezas para dibujar elementos propios con poco texto.
import type { VectorPart } from '../document/model';

export type { VectorPart };

const BASE: Omit<VectorPart, 'd' | 'fill'> = {
  stroke: null,
  strokeWidth: 0,
  opacity: 1,
  linecap: 'round',
  linejoin: 'round',
  fillRule: 'nonzero',
  transform: null,
};

type Extra = Partial<Omit<VectorPart, 'd'>>;

/** Pieza rellena. */
export function fill(d: string, color: string, extra: Extra = {}): VectorPart {
  return { ...BASE, d, fill: color, ...extra };
}

/** Pieza solo con trazo. */
export function line(d: string, color: string, width: number, extra: Extra = {}): VectorPart {
  return { ...BASE, d, fill: null, stroke: color, strokeWidth: width, ...extra };
}

/** Pieza rellena con contorno. */
export function outlined(d: string, color: string, stroke: string, width: number): VectorPart {
  return { ...BASE, d, fill: color, stroke, strokeWidth: width };
}

/** Borde blanco de pegatina: la misma silueta, engordada, detrás de todo. */
export function dieCut(d: string, width = 12): VectorPart {
  return { ...BASE, d, fill: '#FFFFFF', stroke: '#FFFFFF', strokeWidth: width };
}
