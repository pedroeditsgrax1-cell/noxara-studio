// Logo de NOXARA STUDIO en vectores (mejora, bloque 3). Redibujado a mano sobre el logo de la
// persona (`public/marca/logo-noxara.png`, que no se toca): las coordenadas son las de ese PNG
// (1672 × 941), así se comparan directamente. Sin tipografías: cada letra es un trazado.
// Este módulo es puro (sin DOM ni React) y no importa nada: lo usan los componentes de la
// interfaz (`Marks.tsx`, con los colores del tema) y `scripts/generate-logo.mjs`, que escribe los
// archivos SVG de `public/marca/` con los colores fijos de la marca.

/** Dónde cae cada pieza en el PNG original. */
export const SYMBOL_BOX = { x: 666, y: 223, width: 347, height: 232 } as const;
export const LOCKUP_BOX = { x: 384, y: 218, width: 920, height: 480 } as const;
/** Cuadrado para el icono de la pestaña: el símbolo centrado. */
export const ICON_BOX = { x: 663.5, y: 163, width: 352, height: 352 } as const;
/** Icono de app (pantalla de inicio): con margen, porque el sistema redondea las esquinas. */
export const TILE_BOX = { x: 599.5, y: 99, width: 480, height: 480 } as const;

// ---- Símbolo: la N de cinta plegada ----

/** Pata izquierda: su parte de arriba queda bajo la cinta. */
export const LEFT_LEG = 'M667 231 740 280V403L667 453Z';
/** Pata derecha: su parte de abajo queda bajo la cinta. */
export const RIGHT_LEG = 'M936 274.5 1011 224.5V446H936Z';
/** Cinta diagonal; abajo a la derecha se curva al plegarse. */
export const BAND = 'M667 231H778L985 432Q999 446 1012 446H896Z';
/** Sombra que la cinta deja en cada pata: de dónde a dónde se apaga (perpendicular a su borde). */
export const LEFT_SHADOW = { x1: 720, y1: 279, x2: 697, y2: 304 } as const;
export const RIGHT_SHADOW = { x1: 960, y1: 407.5, x2: 978, y2: 389 } as const;
/** Degradados de las patas (verticales) y de la cinta (a lo largo). */
export const LEFT_LEG_AXIS = { x1: 0, y1: 270, x2: 0, y2: 453 } as const;
export const RIGHT_LEG_AXIS = { x1: 0, y1: 224, x2: 0, y2: 446 } as const;
export const BAND_AXIS = { x1: 700, y1: 240, x2: 1000, y2: 445 } as const;

// ---- NOXARA: letras geométricas de trazo grueso (16 px en el original) ----

const roundRect = (x0: number, y0: number, x1: number, y1: number, r: number) =>
  `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;

/** A sin travesaño, con el vértice en punta. */
const peak = (c: number) => `M${c} 524L${c + 65.5} 616H${c + 47.5}L${c} 549.3L${c - 47.5} 616H${c - 65.5}Z`;

/** Cada letra es uno o más trazados rellenos. La O lleva su hueco (relleno par-impar). */
export const NAME_LETTERS: readonly { letter: string; paths: readonly string[]; evenOdd?: boolean }[] = [
  { letter: 'N', paths: ['M389 524H404V529.1L488 592.7V524H503V616H488V611.7L404 548V616H389Z'] },
  { letter: 'O', paths: [`${roundRect(553, 524, 677, 616, 43)}${roundRect(569, 540, 661, 600, 27)}`], evenOdd: true },
  { letter: 'X', paths: ['M710.8 524H733.3L832.2 616H809.7Z', 'M809.7 524H832.2L733.3 616H710.8Z'] },
  { letter: 'A', paths: [peak(932.5)] },
  {
    letter: 'R',
    paths: [
      'M1042 524H1057V616H1042Z',
      'M1042 524H1108A29 29 0 0 1 1108 582H1081.2L1063.1 566H1108A13 13 0 0 0 1108 540H1042Z',
      'M1063.1 566H1084.6L1141.3 616H1119.8Z',
    ],
  },
  { letter: 'A', paths: [peak(1235.5)] },
];

// ---- STUDIO: letras finas espaciadas, de trazo (5 px), y los dos filetes ----

export const STUDIO_STROKE = 5;
export const STUDIO_LETTERS: readonly { letter: string; d: string }[] = [
  { letter: 'S', d: 'M647 663.2H628A6.4 6.4 0 0 0 628 676H640.1A6.9 6.9 0 0 1 640.1 689.8H621' },
  { letter: 'T', d: 'M702 663.2H730.5M716.2 663.2V692' },
  { letter: 'U', d: 'M788.2 661V682.8A7 7 0 0 0 795.2 689.8H806.5A7 7 0 0 0 813.5 682.8V661' },
  { letter: 'D', d: 'M874.2 663.2H889A12 12 0 0 1 901 675.2V677.8A12 12 0 0 1 889 689.8H874.2Z' },
  { letter: 'I', d: 'M962.2 661V692' },
  { letter: 'O', d: 'M1033.2 663.2H1044A9 9 0 0 1 1053 672.2V680.8A9 9 0 0 1 1044 689.8H1033.2A9 9 0 0 1 1024.2 680.8V672.2A9 9 0 0 1 1033.2 663.2Z' },
];
/** Filetes a los lados de STUDIO: más finos hacia fuera. */
export const STUDIO_RULES = ['M390 675.4 568 673.6V678.2L390 677.4Z', 'M1108 673.6 1285 675.4V677.4L1108 678.2Z'] as const;

// ---- Colores fijos de la marca para los archivos (la interfaz usa los del tema) ----

/** Paradas de cada degradado, tomadas del logo original. */
export const BRAND_COLORS = {
  leftLeg: [
    [0, '#33087F'],
    [0.27, '#4C11B3'],
    [0.49, '#621ADA'],
    [0.6, '#7324EC'],
    [0.71, '#8534F8'],
    [0.82, '#9649FB'],
    [1, '#A764FD'],
  ],
  rightLeg: [
    [0, '#AA6CF6'],
    [0.16, '#994EFB'],
    [0.34, '#7D29F6'],
    [0.52, '#6719E2'],
    [0.7, '#5312BF'],
    [0.88, '#3C0A8E'],
    [1, '#300777'],
  ],
  band: [
    [0, '#AE70FC'],
    [0.13, '#964DFC'],
    [0.25, '#863AF8'],
    [0.45, '#7D2CF5'],
    [0.67, '#7D2BF5'],
    [0.82, '#9A4EFA'],
    [0.97, '#B070FB'],
    [1, '#B980F6'],
  ],
  shadow: '#12022E',
  name: '#FFFFFF',
  /** NOXARA sobre fondo claro. */
  nameOnLight: '#111111',
  studio: '#9D55F5',
  rules: '#9444FD',
  /** Una sola tinta: el morado principal se distingue sobre blanco (5.7:1) y sobre negro (3.7:1). */
  ink: '#7C3AED',
  /** Fondo del icono para pantallas de inicio (iOS no admite transparencia). */
  tile: '#000000',
} as const;

export type LogoFileVariant = 'full' | 'full-light' | 'symbol' | 'mono' | 'mono-symbol' | 'favicon' | 'tile';

const box = (b: { x: number; y: number; width: number; height: number }) => `${b.x} ${b.y} ${b.width} ${b.height}`;
const stops = (list: readonly (readonly [number, string])[]) => list.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join('');
const axis = (a: { x1: number; y1: number; x2: number; y2: number }) => `gradientUnits="userSpaceOnUse" x1="${a.x1}" y1="${a.y1}" x2="${a.x2}" y2="${a.y2}"`;

function colorSymbol(): { defs: string; body: string } {
  const c = BRAND_COLORS;
  const shade = (id: string, a: { x1: number; y1: number; x2: number; y2: number }, strength: number) =>
    `<linearGradient id="${id}" ${axis(a)}><stop offset="0" stop-color="${c.shadow}" stop-opacity="${strength}"/><stop offset="1" stop-color="${c.shadow}" stop-opacity="0"/></linearGradient>`;
  return {
    defs:
      `<linearGradient id="nx-l" ${axis(LEFT_LEG_AXIS)}>${stops(c.leftLeg)}</linearGradient>` +
      `<linearGradient id="nx-r" ${axis(RIGHT_LEG_AXIS)}>${stops(c.rightLeg)}</linearGradient>` +
      `<linearGradient id="nx-b" ${axis(BAND_AXIS)}>${stops(c.band)}</linearGradient>` +
      shade('nx-ls', LEFT_SHADOW, 0.78) +
      shade('nx-rs', RIGHT_SHADOW, 0.9),
    body:
      `<path fill="url(#nx-l)" d="${LEFT_LEG}"/><path fill="url(#nx-ls)" d="${LEFT_LEG}"/>` +
      `<path fill="url(#nx-r)" d="${RIGHT_LEG}"/><path fill="url(#nx-rs)" d="${RIGHT_LEG}"/>` +
      `<path fill="url(#nx-b)" d="${BAND}"/>`,
  };
}

/** Una tinta: la cinta se separa de las patas con un hueco transparente para que se lea el pliegue. */
function monoSymbol(ink: string): { defs: string; body: string } {
  return {
    defs: `<mask id="nx-gap" maskUnits="userSpaceOnUse" x="600" y="150" width="480" height="380"><rect x="600" y="150" width="480" height="380" fill="#FFFFFF"/><path d="${BAND}" fill="#000000" stroke="#000000" stroke-width="12" stroke-linejoin="round"/></mask>`,
    body: `<g fill="${ink}"><path d="${LEFT_LEG}" mask="url(#nx-gap)"/><path d="${RIGHT_LEG}" mask="url(#nx-gap)"/><path d="${BAND}"/></g>`,
  };
}

function nameMarkup(fill: string): string {
  const letters = NAME_LETTERS.flatMap(({ paths, evenOdd }) => paths.map((d) => `<path d="${d}"${evenOdd ? ' fill-rule="evenodd"' : ''}/>`)).join('');
  return `<g fill="${fill}">${letters}</g>`;
}

function studioMarkup(letters: string, rules: string): string {
  return (
    `<g fill="none" stroke="${letters}" stroke-width="${STUDIO_STROKE}">${STUDIO_LETTERS.map(({ d }) => `<path d="${d}"/>`).join('')}</g>` +
    `<g fill="${rules}">${STUDIO_RULES.map((d) => `<path d="${d}"/>`).join('')}</g>`
  );
}

/** El archivo SVG de cada variante, listo para guardar en `public/marca/`. */
export function logoSvg(variant: LogoFileVariant): string {
  const c = BRAND_COLORS;
  const mono = variant === 'mono' || variant === 'mono-symbol';
  const symbol = mono ? monoSymbol(c.ink) : colorSymbol();
  const full = variant === 'full' || variant === 'full-light' || variant === 'mono';
  const view = full ? LOCKUP_BOX : variant === 'tile' ? TILE_BOX : variant === 'favicon' ? ICON_BOX : SYMBOL_BOX;
  const width = Math.round(view.width);
  const height = Math.round(view.height);
  const tile = variant === 'tile' ? `<rect x="${view.x}" y="${view.y}" width="${view.width}" height="${view.height}" fill="${c.tile}"/>` : '';
  let text = '';
  if (variant === 'full') text = nameMarkup(c.name) + studioMarkup(c.studio, c.rules);
  if (variant === 'full-light') text = nameMarkup(c.nameOnLight) + studioMarkup(c.ink, c.ink);
  if (variant === 'mono') text = nameMarkup(c.ink) + studioMarkup(c.ink, c.ink);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box(view)}" width="${width}" height="${height}" role="img" aria-label="${full ? 'NOXARA STUDIO' : 'NOXARA'}">` +
    `<title>${full ? 'NOXARA STUDIO' : 'NOXARA'}</title>` +
    `<defs>${symbol.defs}</defs>${tile}${symbol.body}${text}</svg>\n`
  );
}

/** Nombre del archivo de cada variante en `public/marca/`. */
export const LOGO_FILES: Readonly<Record<LogoFileVariant, string>> = {
  full: 'noxara-logo.svg',
  'full-light': 'noxara-logo-fondo-claro.svg',
  symbol: 'noxara-simbolo.svg',
  mono: 'noxara-logo-una-tinta.svg',
  'mono-symbol': 'noxara-simbolo-una-tinta.svg',
  favicon: 'favicon.svg',
  tile: 'icono-app.svg',
};
