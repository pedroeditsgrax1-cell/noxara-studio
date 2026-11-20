// Muestras del catálogo de elementos. Las usan el panel del editor y la biblioteca.
import { Star } from 'lucide-react';
import { useMemo } from 'react';
import { objectFromSeed } from '../../../core/elements/build';
import type { CatalogElement } from '../../../core/elements/catalog';
import { renderObjectSvg, svgDataUrl } from '../../../core/preview/svg';
import { t } from '../../../i18n/es-MX';
import { updateSetting, useSettings } from '../../../state/settings';
import { toastError } from '../../../state/toasts';
import { cn } from '../../../ui/cn';

const SAMPLE_SIDE = 120;
const SAMPLE_BASE = {
  id: 'muestra',
  name: '',
  x: 0,
  y: 0,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  shadow: null,
};

const samples = new Map<string, string>();

function sampleUrl(element: CatalogElement): string {
  const known = samples.get(element.id);
  if (known) return known;
  const { seed } = element;
  const aspect = seed.type === 'vector' ? seed.viewWidth / seed.viewHeight : seed.type === 'line' ? 4 : 1;
  const width = aspect >= 1 ? SAMPLE_SIDE : SAMPLE_SIDE * aspect;
  const height = aspect >= 1 ? SAMPLE_SIDE / aspect : SAMPLE_SIDE;
  const object = objectFromSeed(seed, { ...SAMPLE_BASE, width, height });
  const url = svgDataUrl(renderObjectSvg(object, SAMPLE_SIDE));
  samples.set(element.id, url);
  return url;
}

export async function toggleElementFavorite(id: string): Promise<void> {
  const { favoriteElements } = useSettings.getState();
  const next = favoriteElements.includes(id) ? favoriteElements.filter((other) => other !== id) : [...favoriteElements, id];
  await updateSetting('favoriteElements', next).catch(toastError);
}

interface ElementTileProps {
  element: CatalogElement;
  favorite: boolean;
  /** Sin esta acción la muestra solo se ve: es la biblioteca, fuera de un proyecto. */
  onInsert?: (element: CatalogElement) => void;
}

function ElementTile({ element, favorite, onInsert }: ElementTileProps) {
  const url = useMemo(() => sampleUrl(element), [element]);
  return (
    <li className="tile relative">
      <button
        type="button"
        className="element-tile"
        aria-label={onInsert ? t.elements.insert(element.name) : element.name}
        title={element.name}
        disabled={!onInsert}
        onClick={() => onInsert?.(element)}
      >
        <img src={url} alt="" loading="lazy" decoding="async" draggable={false} className="aspect-square w-full object-contain" />
      </button>
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={favorite ? t.elements.unfavorite(element.name) : t.elements.favorite(element.name)}
        title={favorite ? t.elements.unfavorite(element.name) : t.elements.favorite(element.name)}
        data-idle="true"
        className={cn('element-star', !favorite && 'tile-actions')}
        onClick={() => void toggleElementFavorite(element.id)}
      >
        <Star size={12} aria-hidden fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </li>
  );
}

interface ElementGridProps {
  items: readonly CatalogElement[];
  onInsert?: (element: CatalogElement) => void;
  columns?: string;
}

export function ElementGrid({ items, onInsert, columns = 'grid-cols-3' }: ElementGridProps) {
  const favorites = useSettings((state) => state.favoriteElements);
  return (
    <ul className={cn('grid gap-1', columns)}>
      {items.map((element) => (
        <ElementTile key={element.id} element={element} favorite={favorites.includes(element.id)} onInsert={onInsert} />
      ))}
    </ul>
  );
}
