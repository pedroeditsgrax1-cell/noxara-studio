// Los temas de la interfaz. Es la fuente de verdad: cada token se convierte en una variable
// CSS `--color-<token>` y en una clase de Tailwind (`bg-tint-strong`, `text-on-accent`...).
// Solo afectan a la interfaz: nunca al diseño, a la página del lienzo ni a lo exportado.
// Cómo añadir un tema: CONSTRUCCION.md, sección «Sistema visual».

export interface ThemeTokens {
  // Fondos
  /** Fondo general de la app. */
  ground: string;
  /** Capa apenas elevada: fondos de miniaturas. */
  raised: string;
  /** Superficies neutras: avisos, botones desactivados. */
  surface: string;
  /** Fondo de los campos de texto. */
  field: string;
  /** Superficie teñida suave: diálogos, buscador, final de degradados. */
  tint: string;
  /** Superficie teñida fuerte: menús, avisos, paneles, reglas. */
  tintStrong: string;

  // Texto sobre esos fondos
  /** Texto principal. */
  content: string;
  /** Texto secundario. */
  muted: string;
  /** Acento suave: texto de paneles y errores. */
  soft: string;
  /** Acento claro: enlaces, etiquetas e iconos activos. */
  highlight: string;
  /** Texto de lo que está desactivado. */
  disabled: string;

  // Líneas
  /** Separadores decorativos. */
  line: string;
  /** Borde de controles: debe distinguirse (3:1). */
  control: string;
  /** Anillo de foco (3:1). */
  focus: string;

  // Acento
  /** Relleno de la acción principal y de lo seleccionado. */
  accent: string;
  /** Texto e iconos sobre el acento. */
  onAccent: string;
  /** Relleno del acento al pasar el puntero. */
  accentHover: string;
  onAccentHover: string;

  // Inversión: botones que contrastan con todo lo demás
  invert: string;
  onInvert: string;
  /** Texto con acento sobre `invert`. */
  invertAccent: string;
  /** Al pasar el puntero; el texto pasa a `onInvert`. */
  invertHover: string;

  // Barras: riel, barra del editor y portada comparten degradado
  railFrom: string;
  railTo: string;
  /** Último tramo del degradado de la portada. */
  heroEnd: string;
  onRail: string;
  /** Iconos en reposo sobre las barras. */
  railSoft: string;
  railHover: string;
  railActive: string;
  onRailActive: string;

  // Marca y ambiente
  /** Extremos del degradado del símbolo. */
  markA: string;
  markB: string;
  /** Tono hondo del símbolo: el pliegue y la sombra de la cinta sobre las patas (bloque 3). */
  markDeep: string;
  /** Resplandor de la zona de contenido (con alfa). */
  glow: string;
  /** Resplandor alrededor de la página del lienzo (con alfa). */
  stageGlow: string;
  /** Velo detrás de diálogos y paneles. */
  scrim: string;
  /**
   * Mejora, bloque 4: tablero de cuadros claro que se ve donde una foto es transparente (Borrador,
   * eliminar objetos). Igual en todos los temas: lo transparente no debe parecer negro.
   */
  checkLight: string;
  checkDark: string;
}

/** El tablero de transparencia es claro en todos los temas (mejora, bloque 4). */
const TRANSPARENCY_CHECKS = { checkLight: '#FFFFFF', checkDark: '#D4D4D8' } as const;

export const THEME_IDS = [
  'noxara',
  'grafito',
  'cielo',
  'vintage',
  'bosque',
  'oceano',
  'atardecer',
  'vino',
  'papel',
  'menta',
  'rosa',
  'alto-contraste',
  'abismo',
  'eclipse',
  'medianoche',
  'obsidiana',
  'brasa',
  'cafe',
  'moca',
  'madera',
  'malva',
  'lavanda',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export interface Theme {
  id: ThemeId;
  /** Nombre visible en español de México. */
  name: string;
  kind: 'dark' | 'light';
  tokens: ThemeTokens;
}

export const DEFAULT_THEME_ID: ThemeId = 'noxara';

export const THEMES: readonly Theme[] = [
  {
    // Los 9 colores de la ficha. tint y tintStrong son #7C3AED al 16 % y 32 % sobre negro.
    id: 'noxara',
    name: 'NOXARA',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#111111', surface: '#181818', field: '#000000', tint: '#140926', tintStrong: '#28134C',
      content: '#FFFFFF', muted: '#A1A1AA', soft: '#DDD6FE', highlight: '#A78BFA', disabled: '#A1A1AA',
      line: '#292929', control: '#A78BFA', focus: '#DDD6FE',
      accent: '#7C3AED', onAccent: '#FFFFFF', accentHover: '#A78BFA', onAccentHover: '#000000',
      invert: '#FFFFFF', onInvert: '#000000', invertAccent: '#7C3AED', invertHover: '#DDD6FE',
      railFrom: '#7C3AED', railTo: '#28134C', heroEnd: '#140926', onRail: '#FFFFFF', railSoft: '#DDD6FE',
      railHover: '#28134C', railActive: '#FFFFFF', onRailActive: '#7C3AED',
      markA: '#A78BFA', markB: '#7C3AED', markDeep: '#33087F', glow: '#7C3AED6B', stageGlow: '#7C3AED85', scrim: '#28134C',
    },
  },
  {
    // Sin color: la jerarquía la llevan las luces. El acento es plata con texto oscuro.
    id: 'grafito',
    name: 'Grafito',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#0B0C0E', raised: '#141518', surface: '#1C1D21', field: '#0F1012', tint: '#17181C', tintStrong: '#24262B',
      content: '#F4F4F5', muted: '#ABAEB6', soft: '#D4D6DC', highlight: '#C3C6CE', disabled: '#A0A3AB',
      line: '#2E3036', control: '#8D9099', focus: '#E4E4E7',
      accent: '#D4D4D8', onAccent: '#0B0C0E', accentHover: '#FFFFFF', onAccentHover: '#0B0C0E',
      invert: '#F4F4F5', onInvert: '#0B0C0E', invertAccent: '#3F4147', invertHover: '#D4D4D8',
      railFrom: '#3A3C43', railTo: '#17181C', heroEnd: '#0F1012', onRail: '#F4F4F5', railSoft: '#C9CBD1',
      railHover: '#4A4D55', railActive: '#D4D4D8', onRailActive: '#0B0C0E',
      markA: '#E4E4E7', markB: '#8D9099', markDeep: '#3A3C43', glow: '#8D909926', stageGlow: '#8D909933', scrim: '#000000',
    },
  },
  {
    // Blanco luminoso con azul despejado: barras en azul y contenido casi blanco.
    id: 'cielo',
    name: 'Cielo',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F5F9FF', raised: '#FFFFFF', surface: '#EAF2FD', field: '#FFFFFF', tint: '#E3EEFC', tintStrong: '#D3E4FA',
      content: '#0B2545', muted: '#3F5877', soft: '#174C8C', highlight: '#0F52B0', disabled: '#476080',
      line: '#C8DBF3', control: '#4F7BB5', focus: '#0B4FAE',
      accent: '#1667D9', onAccent: '#FFFFFF', accentHover: '#0E4FAB', onAccentHover: '#FFFFFF',
      invert: '#0B2545', onInvert: '#FFFFFF', invertAccent: '#BFDBFF', invertHover: '#1B3F6E',
      railFrom: '#1667D9', railTo: '#0B3F8F', heroEnd: '#0B2F6B', onRail: '#FFFFFF', railSoft: '#DCEAFE',
      railHover: '#0B3F8F', railActive: '#FFFFFF', onRailActive: '#0F5BC4',
      markA: '#1667D9', markB: '#0B3F8F', markDeep: '#061F4A', glow: '#1667D91F', stageGlow: '#1667D926', scrim: '#0B2545',
    },
  },
  {
    // Azul de tinta antigua con dorado envejecido y texto color pergamino.
    id: 'vintage',
    name: 'Vintage',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#0E1726', raised: '#131E30', surface: '#1A273C', field: '#0B1320', tint: '#142035', tintStrong: '#1F2F49',
      content: '#F4EAD5', muted: '#BDB6A4', soft: '#E8D5A3', highlight: '#D9B55B', disabled: '#B0A998',
      line: '#2C3D59', control: '#B8963E', focus: '#F0D78C',
      accent: '#C9A227', onAccent: '#0E1726', accentHover: '#E4C158', onAccentHover: '#0E1726',
      invert: '#F4EAD5', onInvert: '#0E1726', invertAccent: '#7A5A0B', invertHover: '#E8D5A3',
      railFrom: '#2F4670', railTo: '#142035', heroEnd: '#0E1726', onRail: '#F4EAD5', railSoft: '#E8D5A3',
      railHover: '#3E5A8C', railActive: '#C9A227', onRailActive: '#0E1726',
      markA: '#E4C158', markB: '#B8963E', markDeep: '#5C4410', glow: '#C9A2271F', stageGlow: '#C9A2272B', scrim: '#08101C',
    },
  },
  {
    // Negro de sotobosque con verde profundo en las barras y verde brote en los acentos.
    id: 'bosque',
    name: 'Bosque',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#060A07', raised: '#0D130F', surface: '#141C16', field: '#070C08', tint: '#0C1A11', tintStrong: '#15301E',
      content: '#EEF7F0', muted: '#A3B7AA', soft: '#C4E8CF', highlight: '#5FD38A', disabled: '#9AAEA1',
      line: '#233328', control: '#4FA873', focus: '#A7F0C1',
      accent: '#1B8046', onAccent: '#FFFFFF', accentHover: '#5FD38A', onAccentHover: '#04140A',
      invert: '#EEF7F0', onInvert: '#060A07', invertAccent: '#14633A', invertHover: '#C4E8CF',
      railFrom: '#1B8046', railTo: '#0F3D23', heroEnd: '#0A2114', onRail: '#FFFFFF', railSoft: '#C4E8CF',
      railHover: '#0F3D23', railActive: '#EEF7F0', onRailActive: '#14633A',
      markA: '#5FD38A', markB: '#2FA862', markDeep: '#0F4A2A', glow: '#1B80464D', stageGlow: '#1B804666', scrim: '#050B07',
    },
  },
  {
    // Azul de alta mar con turquesa encendido; el acento lleva texto oscuro.
    id: 'oceano',
    name: 'Océano',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#04142B', raised: '#071C3A', surface: '#0B2545', field: '#031022', tint: '#08203F', tintStrong: '#0E3056',
      content: '#E8F7FA', muted: '#A3BFCE', soft: '#B5ECEC', highlight: '#3FD6CF', disabled: '#98B4C4',
      line: '#1B3F63', control: '#2FA7A8', focus: '#8FF0E8',
      accent: '#14B8B0', onAccent: '#04202B', accentHover: '#5EE6DC', onAccentHover: '#04202B',
      invert: '#E8F7FA', onInvert: '#04142B', invertAccent: '#0B6F75', invertHover: '#B5ECEC',
      railFrom: '#0E5A7E', railTo: '#08264A', heroEnd: '#04142B', onRail: '#E8F7FA', railSoft: '#B5ECEC',
      railHover: '#12719C', railActive: '#14B8B0', onRailActive: '#04202B',
      markA: '#5EE6DC', markB: '#14B8B0', markDeep: '#0A4F58', glow: '#14B8B026', stageGlow: '#14B8B033', scrim: '#020C1A',
    },
  },
  {
    // Berenjena de último sol con naranja vivo; la luz cálida se queda en acentos y textos.
    id: 'atardecer',
    name: 'Atardecer',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#1A0F1E', raised: '#21132A', surface: '#2A1A33', field: '#150B19', tint: '#24142C', tintStrong: '#34203F',
      content: '#FFF1E6', muted: '#C9B6C3', soft: '#FFD2B0', highlight: '#FF9F5A', disabled: '#BDAAB7',
      line: '#43304F', control: '#D9793B', focus: '#FFC79A',
      accent: '#F2792B', onAccent: '#2A1204', accentHover: '#FFA763', onAccentHover: '#2A1204',
      invert: '#FFF1E6', onInvert: '#1A0F1E', invertAccent: '#A8440B', invertHover: '#FFD2B0',
      railFrom: '#5C2A6E', railTo: '#2D1636', heroEnd: '#1A0F1E', onRail: '#FFF1E6', railSoft: '#FFD2B0',
      railHover: '#733A87', railActive: '#F2792B', onRailActive: '#2A1204',
      markA: '#FFA763', markB: '#F2792B', markDeep: '#7A3510', glow: '#F2792B26', stageGlow: '#F2792B2E', scrim: '#12081A',
    },
  },
  {
    // Burdeos de bodega con crema: elegante y cálido, sin rojos chillones.
    id: 'vino',
    name: 'Vino',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#1C0509', raised: '#25080E', surface: '#300C15', field: '#160408', tint: '#2A0A12', tintStrong: '#40111D',
      content: '#FBF1E3', muted: '#D1BBB1', soft: '#F1DEC3', highlight: '#E8C8A0', disabled: '#C5AFA5',
      line: '#521D2A', control: '#C4A083', focus: '#F7E7CE',
      accent: '#9B1C3A', onAccent: '#FFF6E9', accentHover: '#E8C8A0', onAccentHover: '#2A0A12',
      invert: '#FBF1E3', onInvert: '#1C0509', invertAccent: '#8E1B35', invertHover: '#F1DEC3',
      railFrom: '#7A1530', railTo: '#33091A', heroEnd: '#1C0509', onRail: '#FBF1E3', railSoft: '#F1DEC3',
      railHover: '#5A0F24', railActive: '#FBF1E3', onRailActive: '#7A1530',
      markA: '#E8C8A0', markB: '#C08A7A', markDeep: '#6A2E2E', glow: '#9B1C3A59', stageGlow: '#9B1C3A66', scrim: '#12030A',
    },
  },
  {
    // Papel crema con tinta café: la interfaz de un cuaderno, barras color madera.
    id: 'papel',
    name: 'Papel',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F6EFE2', raised: '#FBF6EC', surface: '#EFE5D2', field: '#FFFBF3', tint: '#EDE1CC', tintStrong: '#E2D2B6',
      content: '#2E1F12', muted: '#54412E', soft: '#52341A', highlight: '#6F4214', disabled: '#5F4B37',
      line: '#D6C6A9', control: '#8A6B47', focus: '#6B3F15',
      accent: '#6F4518', onAccent: '#FFF8EC', accentHover: '#8A5A25', onAccentHover: '#FFF8EC',
      invert: '#2E1F12', onInvert: '#FBF6EC', invertAccent: '#E8CFA0', invertHover: '#4A3420',
      railFrom: '#6F4518', railTo: '#4A2E10', heroEnd: '#38220B', onRail: '#FFF8EC', railSoft: '#EEDCBE',
      railHover: '#4A2E10', railActive: '#FFF8EC', onRailActive: '#6F4518',
      markA: '#8A5A25', markB: '#6F4518', markDeep: '#3E250B', glow: '#6F45181A', stageGlow: '#6F451820', scrim: '#2E1F12',
    },
  },
  {
    // Blanco fresco con verde hoja: el verde claro de Bosque, pero a pleno día.
    id: 'menta',
    name: 'Menta',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F4FBF7', raised: '#FFFFFF', surface: '#E8F6EE', field: '#FFFFFF', tint: '#E2F4EA', tintStrong: '#CFEBDB',
      content: '#0C2A1C', muted: '#375747', soft: '#12583A', highlight: '#0A6340', disabled: '#456556',
      line: '#C3E3D1', control: '#4C8A6C', focus: '#0A5C3B',
      accent: '#0E7C52', onAccent: '#FFFFFF', accentHover: '#0A5C3B', onAccentHover: '#FFFFFF',
      invert: '#0C2A1C', onInvert: '#FFFFFF', invertAccent: '#A7F3D0', invertHover: '#1C4A34',
      railFrom: '#0E7C52', railTo: '#0A4F35', heroEnd: '#083D29', onRail: '#FFFFFF', railSoft: '#D6F5E4',
      railHover: '#0A4F35', railActive: '#FFFFFF', onRailActive: '#0B6B45',
      markA: '#0E7C52', markB: '#0A5C3B', markDeep: '#063A26', glow: '#0E7C521A', stageGlow: '#0E7C5226', scrim: '#0C2A1C',
    },
  },
  {
    // Blanco rosado con frambuesa: dulce en las superficies, firme en las barras.
    id: 'rosa',
    name: 'Rosa',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#FFF7FA', raised: '#FFFFFF', surface: '#FDECF3', field: '#FFFFFF', tint: '#FCE7F0', tintStrong: '#F9D6E5',
      content: '#3B0A22', muted: '#663750', soft: '#7F1A4E', highlight: '#9C1458', disabled: '#704259',
      line: '#F3CFE0', control: '#B0527F', focus: '#9C1458',
      accent: '#C2185B', onAccent: '#FFFFFF', accentHover: '#9C1458', onAccentHover: '#FFFFFF',
      invert: '#3B0A22', onInvert: '#FFFFFF', invertAccent: '#FFC2DC', invertHover: '#5A1836',
      railFrom: '#C2185B', railTo: '#7F0F45', heroEnd: '#5E0B33', onRail: '#FFFFFF', railSoft: '#FFE0EE',
      railHover: '#7F0F45', railActive: '#FFFFFF', onRailActive: '#B01353',
      markA: '#C2185B', markB: '#8F1250', markDeep: '#4E0A2C', glow: '#C2185B1A', stageGlow: '#C2185B26', scrim: '#3B0A22',
    },
  },
  {
    // Máxima legibilidad: negro, blanco y amarillo. Todo el texto llega a 7:1.
    id: 'alto-contraste',
    name: 'Alto contraste',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#000000', surface: '#0A0A0A', field: '#000000', tint: '#000000', tintStrong: '#141414',
      content: '#FFFFFF', muted: '#E6E6E6', soft: '#FFFFFF', highlight: '#FFE600', disabled: '#D0D0D0',
      line: '#6E6E6E', control: '#FFFFFF', focus: '#FFE600',
      accent: '#FFE600', onAccent: '#000000', accentHover: '#FFFFFF', onAccentHover: '#000000',
      invert: '#FFFFFF', onInvert: '#000000', invertAccent: '#000000', invertHover: '#FFE600',
      railFrom: '#262626', railTo: '#141414', heroEnd: '#000000', onRail: '#FFFFFF', railSoft: '#FFE600',
      railHover: '#3A3A3A', railActive: '#FFE600', onRailActive: '#000000',
      markA: '#FFE600', markB: '#FFFFFF', markDeep: '#6B6000', glow: '#FFE60014', stageGlow: '#FFE6001F', scrim: '#000000',
    },
  },
  {
    // Versión 1.2.2 · «Más oscuro que el negro»: Negro total con violeta tenue, hasta en las barras. Para pantallas OLED y trabajar de noche.
    id: 'abismo',
    name: 'Abismo',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#050505', surface: '#0A0A0A', field: '#000000', tint: '#0B0614', tintStrong: '#0F0F0F',
      content: '#F5F5F5', muted: '#A1A1AA', soft: '#DDD6FE', highlight: '#A78BFA', disabled: '#A1A1AA',
      line: '#1C1C1C', control: '#A78BFA', focus: '#DDD6FE',
      accent: '#A78BFA', onAccent: '#000000', accentHover: '#DDD6FE', onAccentHover: '#000000',
      invert: '#F5F5F5', onInvert: '#000000', invertAccent: '#5B21B6', invertHover: '#DDD6FE',
      railFrom: '#0A0A0A', railTo: '#000000', heroEnd: '#000000', onRail: '#F5F5F5', railSoft: '#A78BFA',
      railHover: '#1C1C1C', railActive: '#A78BFA', onRailActive: '#000000',
      markA: '#DDD6FE', markB: '#A78BFA', markDeep: '#5B21B6', glow: '#A78BFA14', stageGlow: '#A78BFA1F', scrim: '#000000',
    },
  },
  {
    // Versión 1.2.2 · «Más oscuro que el negro»: Negro total con rojo, como un eclipse. Para pantallas OLED y trabajar de noche.
    id: 'eclipse',
    name: 'Eclipse',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#050505', surface: '#0A0A0A', field: '#000000', tint: '#140606', tintStrong: '#0F0F0F',
      content: '#F5F5F5', muted: '#A1A1AA', soft: '#FECACA', highlight: '#F87171', disabled: '#A1A1AA',
      line: '#1C1C1C', control: '#F87171', focus: '#FECACA',
      accent: '#F87171', onAccent: '#000000', accentHover: '#FECACA', onAccentHover: '#000000',
      invert: '#F5F5F5', onInvert: '#000000', invertAccent: '#991B1B', invertHover: '#FECACA',
      railFrom: '#0A0A0A', railTo: '#000000', heroEnd: '#000000', onRail: '#F5F5F5', railSoft: '#F87171',
      railHover: '#1C1C1C', railActive: '#F87171', onRailActive: '#000000',
      markA: '#FECACA', markB: '#F87171', markDeep: '#991B1B', glow: '#F8717114', stageGlow: '#F871711F', scrim: '#000000',
    },
  },
  {
    // Versión 1.2.2 · «Más oscuro que el negro»: Negro total con azul nocturno. Para pantallas OLED y trabajar de noche.
    id: 'medianoche',
    name: 'Medianoche',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#050505', surface: '#0A0A0A', field: '#000000', tint: '#050B16', tintStrong: '#0F0F0F',
      content: '#F5F5F5', muted: '#A1A1AA', soft: '#BFDBFE', highlight: '#60A5FA', disabled: '#A1A1AA',
      line: '#1C1C1C', control: '#60A5FA', focus: '#BFDBFE',
      accent: '#60A5FA', onAccent: '#000000', accentHover: '#BFDBFE', onAccentHover: '#000000',
      invert: '#F5F5F5', onInvert: '#000000', invertAccent: '#1E40AF', invertHover: '#BFDBFE',
      railFrom: '#0A0A0A', railTo: '#000000', heroEnd: '#000000', onRail: '#F5F5F5', railSoft: '#60A5FA',
      railHover: '#1C1C1C', railActive: '#60A5FA', onRailActive: '#000000',
      markA: '#BFDBFE', markB: '#60A5FA', markDeep: '#1E40AF', glow: '#60A5FA14', stageGlow: '#60A5FA1F', scrim: '#000000',
    },
  },
  {
    // Versión 1.2.2 · «Más oscuro que el negro»: Negro total con verde esmeralda. Para pantallas OLED y trabajar de noche.
    id: 'obsidiana',
    name: 'Obsidiana',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#050505', surface: '#0A0A0A', field: '#000000', tint: '#03110C', tintStrong: '#0F0F0F',
      content: '#F5F5F5', muted: '#A1A1AA', soft: '#A7F3D0', highlight: '#34D399', disabled: '#A1A1AA',
      line: '#1C1C1C', control: '#34D399', focus: '#A7F3D0',
      accent: '#34D399', onAccent: '#000000', accentHover: '#A7F3D0', onAccentHover: '#000000',
      invert: '#F5F5F5', onInvert: '#000000', invertAccent: '#065F46', invertHover: '#A7F3D0',
      railFrom: '#0A0A0A', railTo: '#000000', heroEnd: '#000000', onRail: '#F5F5F5', railSoft: '#34D399',
      railHover: '#1C1C1C', railActive: '#34D399', onRailActive: '#000000',
      markA: '#A7F3D0', markB: '#34D399', markDeep: '#065F46', glow: '#34D39914', stageGlow: '#34D3991F', scrim: '#000000',
    },
  },
  {
    // Versión 1.2.2 · «Más oscuro que el negro»: Negro total con brillo dorado. Para pantallas OLED y trabajar de noche.
    id: 'brasa',
    name: 'Brasa',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#000000', raised: '#050505', surface: '#0A0A0A', field: '#000000', tint: '#140E02', tintStrong: '#0F0F0F',
      content: '#F5F5F5', muted: '#A1A1AA', soft: '#FDE68A', highlight: '#FBBF24', disabled: '#A1A1AA',
      line: '#1C1C1C', control: '#FBBF24', focus: '#FDE68A',
      accent: '#FBBF24', onAccent: '#000000', accentHover: '#FDE68A', onAccentHover: '#000000',
      invert: '#F5F5F5', onInvert: '#000000', invertAccent: '#92400E', invertHover: '#FDE68A',
      railFrom: '#0A0A0A', railTo: '#000000', heroEnd: '#000000', onRail: '#F5F5F5', railSoft: '#FBBF24',
      railHover: '#1C1C1C', railActive: '#FBBF24', onRailActive: '#000000',
      markA: '#FDE68A', markB: '#FBBF24', markDeep: '#92400E', glow: '#FBBF2414', stageGlow: '#FBBF241F', scrim: '#000000',
    },
  },
  // Versión 1.2.3: estilos cálidos y morados con las paletas que eligió la persona.
  {
    // Cafés tostados de la paleta marrón, con crema y caramelo en los acentos.
    id: 'cafe',
    name: 'Café',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#221811', raised: '#2C2018', surface: '#3A2A1F', field: '#1B130D', tint: '#33251B', tintStrong: '#553D2A',
      content: '#FFF9E1', muted: '#C7B69F', soft: '#E3D7BF', highlight: '#E0B98A', disabled: '#CDBDA6',
      line: '#4A3627', control: '#A88C70', focus: '#E3D7BF',
      accent: '#D9A066', onAccent: '#221811', accentHover: '#E8BC8C', onAccentHover: '#221811',
      invert: '#FFF9E1', onInvert: '#221811', invertAccent: '#7E5A2E', invertHover: '#E3D7BF',
      railFrom: '#735945', railTo: '#553D2A', heroEnd: '#2C2018', onRail: '#FFF9E1', railSoft: '#E3D7BF',
      railHover: '#8A6B52', railActive: '#FFF9E1', onRailActive: '#553D2A',
      markA: '#E3D7BF', markB: '#D08A4E', markDeep: '#3E1A0E', glow: '#D9A0661F', stageGlow: '#D9A0662B', scrim: '#120C08',
    },
  },
  {
    // Moca y gris pizarra: sobrio, para trabajo y documentos.
    id: 'moca',
    name: 'Moca profesional',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F5F0EB', raised: '#FBF8F5', surface: '#E6DED6', field: '#FFFFFF', tint: '#EDE5DD', tintStrong: '#DCCFC3',
      content: '#2E1E14', muted: '#54443A', soft: '#5A3D2B', highlight: '#5F4130', disabled: '#5E4E43',
      line: '#D9CCC0', control: '#8B6B5B', focus: '#5A3D2B',
      accent: '#5A3D2B', onAccent: '#FFFFFF', accentHover: '#465661', onAccentHover: '#FFFFFF',
      invert: '#2E1E14', onInvert: '#FBF8F5', invertAccent: '#E6DED6', invertHover: '#4A3528',
      railFrom: '#5A3D2B', railTo: '#3E2A1D', heroEnd: '#2E1E14', onRail: '#FFFFFF', railSoft: '#E6DED6',
      railHover: '#465661', railActive: '#FFFFFF', onRailActive: '#5A3D2B',
      markA: '#8B6B5B', markB: '#5A3D2B', markDeep: '#2E1E14', glow: '#5A3D2B1A', stageGlow: '#5A3D2B20', scrim: '#2E1E14',
    },
  },
  {
    // Crema, rosa arena, caramelo y café oscuro: madera y papel de antes.
    id: 'madera',
    name: 'Madera vintage',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F3EEE8', raised: '#FAF7F3', surface: '#EADFD5', field: '#FFFFFF', tint: '#EFE3D9', tintStrong: '#E2C9B9',
      content: '#3E160C', muted: '#5C3220', soft: '#643521', highlight: '#7A3E1F', disabled: '#674335',
      line: '#E0CFC2', control: '#A0622B', focus: '#643521',
      accent: '#643521', onAccent: '#FFF8F2', accentHover: '#7A4128', onAccentHover: '#FFF8F2',
      invert: '#3E160C', onInvert: '#F3EEE8', invertAccent: '#E2C9B9', invertHover: '#643521',
      railFrom: '#643521', railTo: '#3E160C', heroEnd: '#2A0F08', onRail: '#FFF8F2', railSoft: '#E2C9B9',
      railHover: '#7A4128', railActive: '#F3EEE8', onRailActive: '#643521',
      markA: '#A0622B', markB: '#643521', markDeep: '#3E160C', glow: '#6435211A', stageGlow: '#64352120', scrim: '#3E160C',
    },
  },
  {
    // Ciruela profunda con rosa malva en los acentos.
    id: 'malva',
    name: 'Malva',
    kind: 'dark',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#24142D', raised: '#2E1A39', surface: '#3B2349', field: '#1D1024', tint: '#33203F', tintStrong: '#5B3765',
      content: '#FBEFF5', muted: '#D7A8C4', soft: '#F3CDDE', highlight: '#E2B6D0', disabled: '#DDBCD2',
      line: '#4A2D58', control: '#C595C0', focus: '#F3CDDE',
      accent: '#D7A8C4', onAccent: '#24142D', accentHover: '#F3CDDE', onAccentHover: '#24142D',
      invert: '#F3CDDE', onInvert: '#24142D', invertAccent: '#5B3765', invertHover: '#D7A8C4',
      railFrom: '#7F4F82', railTo: '#3B2349', heroEnd: '#24142D', onRail: '#FFFFFF', railSoft: '#F3CDDE',
      railHover: '#6E426F', railActive: '#F3CDDE', onRailActive: '#3B2349',
      markA: '#F3CDDE', markB: '#C595C0', markDeep: '#3B2349', glow: '#9E69991F', stageGlow: '#9E69992B', scrim: '#140A19',
    },
  },
  {
    // Lavanda pastel a pleno día, con morado en las barras.
    id: 'lavanda',
    name: 'Lavanda',
    kind: 'light',
    tokens: {
      ...TRANSPARENCY_CHECKS,
      ground: '#F4E8F3', raised: '#FFFFFF', surface: '#E8D1E7', field: '#FFFFFF', tint: '#EEDCEC', tintStrong: '#DCBADB',
      content: '#2E1A33', muted: '#553B57', soft: '#5B3765', highlight: '#6A3D68', disabled: '#5E465F',
      line: '#DCBADB', control: '#7F4F82', focus: '#5B3765',
      accent: '#7F4F82', onAccent: '#FFFFFF', accentHover: '#5B3765', onAccentHover: '#FFFFFF',
      invert: '#2E1A33', onInvert: '#FFFFFF', invertAccent: '#E8D1E7', invertHover: '#5B3765',
      railFrom: '#7F4F82', railTo: '#5B3765', heroEnd: '#3B2349', onRail: '#FFFFFF', railSoft: '#F4E8F3',
      railHover: '#5B3765', railActive: '#FFFFFF', onRailActive: '#7F4F82',
      markA: '#8A5A88', markB: '#7F4F82', markDeep: '#3B2349', glow: '#7F4F821A', stageGlow: '#7F4F8226', scrim: '#2E1A33',
    },
  },
];

const BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && BY_ID.has(value as ThemeId);
}

/** Un id desconocido cae en NOXARA. */
export function getTheme(id: unknown): Theme {
  return BY_ID.get(isThemeId(id) ? id : DEFAULT_THEME_ID) as Theme;
}

/** `tintStrong` → `--color-tint-strong`. */
export function tokenVariable(token: string): string {
  return `--color-${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}
