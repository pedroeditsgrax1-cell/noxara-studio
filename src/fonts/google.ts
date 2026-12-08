// «Más fuentes» (versión 1.2.2): más de 100 tipografías libres de Google Fonts (licencias OFL o
// Apache). No pesan nada en la app: cada una se descarga la primera vez que se usa en un diseño.
// Se pide el CSS y se agrega como estilo propio de la página, así la exportación a SVG puede
// incrustar la fuente igual que las incluidas.
import type { CatalogFont, FontCategory } from './catalog';

/** [familia, categoría, pesos]. Solo pesos que la fuente tiene de verdad. */
const LIST: readonly (readonly [string, FontCategory, string])[] = [
  // Sin remates
  ['Poppins', 'sans', '400;600;700;800'],
  ['Roboto', 'sans', '400;500;700;900'],
  ['Open Sans', 'sans', '400;600;700;800'],
  ['Lato', 'sans', '400;700;900'],
  ['Raleway', 'sans', '400;600;700;800'],
  ['Rubik', 'sans', '400;500;700;900'],
  ['Work Sans', 'sans', '400;600;700'],
  ['Outfit', 'sans', '400;600;700;800'],
  ['Manrope', 'sans', '400;600;700;800'],
  ['DM Sans', 'sans', '400;500;700'],
  ['Plus Jakarta Sans', 'sans', '400;600;700;800'],
  ['Quicksand', 'sans', '400;500;700'],
  ['Josefin Sans', 'sans', '400;600;700'],
  ['Kanit', 'sans', '400;600;800'],
  ['Barlow', 'sans', '400;600;800'],
  ['Archivo', 'sans', '400;600;800'],
  ['Fredoka', 'sans', '400;500;600;700'],
  ['Lexend', 'sans', '400;600;700'],
  ['Urbanist', 'sans', '400;600;800'],
  ['Mulish', 'sans', '400;700;900'],
  ['Exo 2', 'sans', '400;600;800'],
  ['Titillium Web', 'sans', '400;600;700;900'],
  ['Ubuntu', 'sans', '400;500;700'],
  ['Cabin', 'sans', '400;600;700'],
  ['Karla', 'sans', '400;600;800'],
  ['Heebo', 'sans', '400;600;800'],
  ['Hind', 'sans', '400;600;700'],
  ['Varela Round', 'sans', '400'],
  ['Comfortaa', 'sans', '400;600;700'],
  ['Baloo 2', 'sans', '400;600;800'],
  ['Chakra Petch', 'sans', '400;600;700'],
  ['Saira', 'sans', '400;600;800'],
  ['Rajdhani', 'sans', '400;600;700'],
  ['League Spartan', 'sans', '400;700;900'],
  // Con remates
  ['Merriweather', 'serif', '400;700;900'],
  ['Roboto Slab', 'serif', '400;600;800'],
  ['Libre Baskerville', 'serif', '400;700'],
  ['EB Garamond', 'serif', '400;600;800'],
  ['Cormorant Garamond', 'serif', '400;600;700'],
  ['Crimson Text', 'serif', '400;600;700'],
  ['DM Serif Display', 'serif', '400'],
  ['Bitter', 'serif', '400;600;800'],
  ['Noto Serif', 'serif', '400;700'],
  ['PT Serif', 'serif', '400;700'],
  ['Cinzel', 'serif', '400;600;800'],
  ['Arvo', 'serif', '400;700'],
  ['Zilla Slab', 'serif', '400;600;700'],
  ['Prata', 'serif', '400'],
  ['Yeseva One', 'serif', '400'],
  ['Bodoni Moda', 'serif', '400;600;800'],
  ['Spectral', 'serif', '400;600;800'],
  ['Bree Serif', 'serif', '400'],
  // Para títulos
  ['Bangers', 'display', '400'],
  ['Luckiest Guy', 'display', '400'],
  ['Titan One', 'display', '400'],
  ['Archivo Black', 'display', '400'],
  ['Alfa Slab One', 'display', '400'],
  ['Passion One', 'display', '400;700;900'],
  ['Lilita One', 'display', '400'],
  ['Bowlby One', 'display', '400'],
  ['Fjalla One', 'display', '400'],
  ['Staatliches', 'display', '400'],
  ['Chewy', 'display', '400'],
  ['Creepster', 'display', '400'],
  ['Monoton', 'display', '400'],
  ['Bungee', 'display', '400'],
  ['Bungee Shade', 'display', '400'],
  ['Rubik Mono One', 'display', '400'],
  ['Shrikhand', 'display', '400'],
  ['Paytone One', 'display', '400'],
  ['Carter One', 'display', '400'],
  ['Ultra', 'display', '400'],
  ['Sigmar One', 'display', '400'],
  ['Righteous', 'display', '400'],
  ['Russo One', 'display', '400'],
  ['Audiowide', 'display', '400'],
  ['Orbitron', 'display', '400;700;900'],
  ['Black Ops One', 'display', '400'],
  ['Press Start 2P', 'display', '400'],
  ['Teko', 'display', '400;600;700'],
  ['Squada One', 'display', '400'],
  ['Changa One', 'display', '400'],
  // Manuscritas
  ['Great Vibes', 'script', '400'],
  ['Sacramento', 'script', '400'],
  ['Satisfy', 'script', '400'],
  ['Kaushan Script', 'script', '400'],
  ['Yellowtail', 'script', '400'],
  ['Courgette', 'script', '400'],
  ['Cookie', 'script', '400'],
  ['Parisienne', 'script', '400'],
  ['Allura', 'script', '400'],
  ['Alex Brush', 'script', '400'],
  ['Amatic SC', 'script', '400;700'],
  ['Indie Flower', 'script', '400'],
  ['Shadows Into Light', 'script', '400'],
  ['Gloria Hallelujah', 'script', '400'],
  ['Patrick Hand', 'script', '400'],
  ['Architects Daughter', 'script', '400'],
  ['Handlee', 'script', '400'],
  ['Kalam', 'script', '400;700'],
  ['Rock Salt', 'script', '400'],
  ['Permanent Marker', 'script', '400'],
  ['Marck Script', 'script', '400'],
  ['Tangerine', 'script', '400;700'],
  ['Playball', 'script', '400'],
  ['Damion', 'script', '400'],
  ['Grand Hotel', 'script', '400'],
  ['Leckerli One', 'script', '400'],
  ['Pinyon Script', 'script', '400'],
  // Monoespaciadas
  ['Space Mono', 'mono', '400;700'],
  ['IBM Plex Mono', 'mono', '400;600;700'],
  ['Fira Code', 'mono', '400;600;700'],
  ['Source Code Pro', 'mono', '400;600;800'],
];

/** Dirección del CSS de una familia con sus pesos. */
export function googleCssUrl(family: string, weights: string): string {
  const name = family.replace(/ /g, '+');
  const axis = weights === '400' ? '' : `:wght@${weights}`;
  return `https://fonts.googleapis.com/css2?family=${name}${axis}&display=swap`;
}

const loading = new Map<string, Promise<void>>();

async function loadGoogleFont(family: string, weights: string): Promise<void> {
  const response = await fetch(googleCssUrl(family, weights), { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`font-${response.status}`);
  const css = await response.text();
  const style = document.createElement('style');
  style.dataset.fuenteGoogle = family;
  style.textContent = css;
  document.head.append(style);
  await Promise.all(weights.split(';').map((weight) => document.fonts.load(`${weight} 1em "${family}"`)));
}

export const GOOGLE_FONTS: readonly CatalogFont[] = LIST.map(([family, category, weights]) => ({
  family,
  label: family,
  category,
  remote: true,
  load: () => {
    let work = loading.get(family);
    if (!work) {
      work = loadGoogleFont(family, weights).catch((error: unknown) => {
        // Sin internet: se puede intentar otra vez después.
        loading.delete(family);
        throw error;
      });
      loading.set(family, work);
    }
    return work;
  },
}));
