// Filtros propios: cada uno es una combinación de los mismos ajustes que mueve la persona,
// más un virado de color opcional. La intensidad escala la combinación entera.
// Los colores de aquí son contenido de la foto, no de la interfaz.
import { ADJUSTMENT_KEYS, ADJUSTMENT_RANGES, type Adjustments, type PhotoFilter } from './types';

export interface FilterRecipe {
  adjust: Partial<Adjustments>;
  /** Virado: los grises toman este color. */
  tone?: { color: string; amount: number };
}

export const FILTER_IDS = [
  'alba',
  'ambar',
  'glaciar',
  'polvo',
  'neon',
  'tierra',
  'bruma',
  'cobre',
  'medianoche',
  'lavanda',
  'jade',
  'obsidiana',
  'ceniza',
] as const;
export type FilterId = (typeof FILTER_IDS)[number];

export const FILTERS: Record<FilterId, FilterRecipe> = {
  alba: { adjust: { exposure: 12, contrast: -10, highlights: -20, shadows: 25, temperature: 12, vibrance: 15 } },
  ambar: { adjust: { temperature: 45, tint: 8, contrast: 12, saturation: 10, vignette: -20 } },
  glaciar: { adjust: { temperature: -45, tint: -6, contrast: 8, highlights: 10, saturation: -15 } },
  polvo: { adjust: { fade: 45, contrast: -25, saturation: -30, temperature: 10, shadows: 15 } },
  neon: { adjust: { saturation: 35, vibrance: 30, contrast: 25, tint: 20 }, tone: { color: '#7C3AED', amount: 0.15 } },
  tierra: { adjust: { temperature: 25, saturation: -25, contrast: 15, fade: 15 }, tone: { color: '#8B5A2B', amount: 0.2 } },
  bruma: { adjust: { contrast: -35, fade: 30, highlights: 20, temperature: -15, saturation: -10 } },
  cobre: { adjust: { saturation: -100, contrast: 12 }, tone: { color: '#B07040', amount: 0.75 } },
  medianoche: { adjust: { exposure: -25, contrast: 20, temperature: -35, highlights: -15, vignette: -40 } },
  lavanda: { adjust: { tint: 30, temperature: -10, fade: 20, contrast: -10 }, tone: { color: '#C4B5FD', amount: 0.25 } },
  jade: { adjust: { tint: -30, temperature: -15, contrast: 10, saturation: 5 }, tone: { color: '#2DD4BF', amount: 0.2 } },
  obsidiana: { adjust: { saturation: -100, contrast: 45, shadows: -20, vignette: -25 } },
  ceniza: { adjust: { saturation: -100, contrast: -15, fade: 25, highlights: -10 } },
};

export function isFilterId(value: string): value is FilterId {
  return (FILTER_IDS as readonly string[]).includes(value);
}

function clampAdjustment(key: keyof Adjustments, value: number): number {
  const { min, max } = ADJUSTMENT_RANGES[key];
  return Math.min(max, Math.max(min, value));
}

/** Ajustes que de verdad se aplican: los de la persona más el filtro a su intensidad. */
export function combineFilter(adjust: Adjustments, filter: PhotoFilter | null): { adjust: Adjustments; tone: FilterRecipe['tone'] | null } {
  if (!filter || filter.amount === 0 || !isFilterId(filter.id)) return { adjust, tone: null };
  const recipe = FILTERS[filter.id];
  const k = filter.amount / 100;
  const combined = { ...adjust };
  for (const key of ADJUSTMENT_KEYS) {
    const extra = recipe.adjust[key];
    if (extra !== undefined) combined[key] = clampAdjustment(key, combined[key] + extra * k);
  }
  return { adjust: combined, tone: recipe.tone ? { color: recipe.tone.color, amount: recipe.tone.amount * k } : null };
}
