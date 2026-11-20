// Efectos tipográficos preestablecidos: combinaciones propias de las propiedades del texto.
// Solo cambian campos del modelo, así que después se pueden seguir ajustando a mano.
import type { TextObject } from './model';

export const TEXT_EFFECT_IDS = ['none', 'soft', 'lifted', 'outline', 'hollow', 'retro', 'neon', 'gradient', 'arc'] as const;
export type TextEffectId = (typeof TEXT_EFFECT_IDS)[number];

type EffectPatch = Pick<TextObject, 'shadow' | 'stroke' | 'strokeWidth' | 'gradient' | 'curve' | 'color'>;

function contrasting(color: string): string {
  const value = Number.parseInt(color.slice(1, 7).padEnd(6, '0'), 16);
  const brightness = 0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255);
  return brightness > 140 ? '#111111' : '#FFFFFF';
}

/** Quita lo que traiga la transparencia de un efecto hueco, para no dejar el texto invisible. */
function visibleColor(color: string): string {
  return color.length === 9 ? color.slice(0, 7) : color;
}

export function textEffectPatch(id: TextEffectId, text: Pick<TextObject, 'color' | 'fontSize'>): EffectPatch {
  const color = visibleColor(text.color);
  const unit = text.fontSize / 40;
  const reset: EffectPatch = { shadow: null, stroke: null, strokeWidth: 0, gradient: null, curve: 0, color };
  switch (id) {
    case 'none':
      return reset;
    case 'soft':
      return { ...reset, shadow: { color: '#00000059', blur: 12 * unit, offsetX: 0, offsetY: 4 * unit } };
    case 'lifted':
      return { ...reset, shadow: { color: '#00000099', blur: 2 * unit, offsetX: 4 * unit, offsetY: 4 * unit } };
    case 'outline':
      return { ...reset, stroke: contrasting(color), strokeWidth: 3 * unit };
    case 'hollow':
      return { ...reset, color: `${color}00`, stroke: color, strokeWidth: 2 * unit };
    case 'retro':
      return {
        ...reset,
        stroke: contrasting(color),
        strokeWidth: 1.5 * unit,
        shadow: { color: '#F97316', blur: 0, offsetX: 5 * unit, offsetY: 5 * unit },
      };
    case 'neon':
      return { ...reset, shadow: { color, blur: 24 * unit, offsetX: 0, offsetY: 0 } };
    case 'gradient':
      return { ...reset, gradient: { angle: 0, from: '#7C3AED', to: '#F97316' } };
    case 'arc':
      return { ...reset, curve: 30 };
  }
}
