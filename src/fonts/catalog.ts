// Tipografías libres incluidas en la app. Cada una se carga la primera vez que se usa, así
// que ninguna pesa al abrir: solo Inter y Sora, que usa la interfaz, van desde el arranque.

import { GOOGLE_FONTS } from './google';

export type FontCategory = 'sans' | 'serif' | 'display' | 'script' | 'mono';

export interface CatalogFont {
  family: string;
  label: string;
  category: FontCategory;
  load?: () => Promise<unknown>;
  /** Versión 1.2.2: se descarga de Google Fonts la primera vez que se usa (necesita internet). */
  remote?: boolean;
}

const both = (normal: () => Promise<unknown>, italic: () => Promise<unknown>) => () => Promise.all([normal(), italic()]);

const INCLUDED: readonly CatalogFont[] = [
  { family: 'Inter Variable', label: 'Inter', category: 'sans' },
  { family: 'Sora Variable', label: 'Sora', category: 'sans' },
  {
    family: 'Montserrat Variable',
    label: 'Montserrat',
    category: 'sans',
    load: both(() => import('@fontsource-variable/montserrat/wght.css'), () => import('@fontsource-variable/montserrat/wght-italic.css')),
  },
  {
    family: 'Nunito Variable',
    label: 'Nunito',
    category: 'sans',
    load: both(() => import('@fontsource-variable/nunito/wght.css'), () => import('@fontsource-variable/nunito/wght-italic.css')),
  },
  { family: 'Space Grotesk Variable', label: 'Space Grotesk', category: 'sans', load: () => import('@fontsource-variable/space-grotesk/wght.css') },
  { family: 'Oswald Variable', label: 'Oswald', category: 'display', load: () => import('@fontsource-variable/oswald/wght.css') },
  { family: 'Bebas Neue', label: 'Bebas Neue', category: 'display', load: () => import('@fontsource/bebas-neue/400.css') },
  { family: 'Anton', label: 'Anton', category: 'display', load: () => import('@fontsource/anton/400.css') },
  { family: 'Abril Fatface', label: 'Abril Fatface', category: 'display', load: () => import('@fontsource/abril-fatface/400.css') },
  {
    family: 'Playfair Display Variable',
    label: 'Playfair Display',
    category: 'serif',
    load: both(() => import('@fontsource-variable/playfair-display/wght.css'), () => import('@fontsource-variable/playfair-display/wght-italic.css')),
  },
  {
    family: 'Lora Variable',
    label: 'Lora',
    category: 'serif',
    load: both(() => import('@fontsource-variable/lora/wght.css'), () => import('@fontsource-variable/lora/wght-italic.css')),
  },
  { family: 'Pacifico', label: 'Pacifico', category: 'script', load: () => import('@fontsource/pacifico/400.css') },
  { family: 'Lobster', label: 'Lobster', category: 'script', load: () => import('@fontsource/lobster/400.css') },
  { family: 'Dancing Script Variable', label: 'Dancing Script', category: 'script', load: () => import('@fontsource-variable/dancing-script/wght.css') },
  { family: 'Caveat Variable', label: 'Caveat', category: 'script', load: () => import('@fontsource-variable/caveat/wght.css') },
  {
    family: 'JetBrains Mono Variable',
    label: 'JetBrains Mono',
    category: 'mono',
    load: both(() => import('@fontsource-variable/jetbrains-mono/wght.css'), () => import('@fontsource-variable/jetbrains-mono/wght-italic.css')),
  },
];

/** Las incluidas primero y después «Más fuentes», que se descargan al usarlas. */
export const FONT_CATALOG: readonly CatalogFont[] = [...INCLUDED, ...GOOGLE_FONTS];

export function catalogFont(family: string): CatalogFont | undefined {
  return FONT_CATALOG.find((font) => font.family === family);
}
