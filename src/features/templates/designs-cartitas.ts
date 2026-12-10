// Cartitas coleccionables (versión 1.2.5): 52 × 75 mm, más chicas que las
// photocards. Más diseño que información: casi toda la carta es la imagen, con un marco del color
// de la rareza, el nombre abajo, el número de colección y una gema chiquitos, y la firma de la
// marca en la orilla. Sin brillos ni holo (en impresora de casa no salen bien).
// Reverso sencillo: azul marino, una línea dorada y «TU MARCA» para cambiarlo por el nombre de la persona.
// El marco de la imagen se llama {{imagen}} y los textos traen {{nombre}} y {{numero}} en su
// capa para «Crear en lote» (un renglón por carta).
import { DPI_PRINT, toPixels } from '../../core/document/units';
import { design, frame, page, polygon, rect, solid, text } from './builders';

const mm = (value: number) => toPixels(value, 'mm', DPI_PRINT);
const W = 52;
const H = 75;

/** Colores de la marca (contenido impreso). */
const NAVY = '#0D203D';
const GOLD = '#BE913D';
const CREAM = '#F5EBDD';
const EMPTY = '#D9DEE6';

export interface Rarity {
  id: 'comun' | 'rara' | 'epica' | 'legendaria';
  name: string;
  /** Marco de la carta. */
  frame: string;
  /** Gema de la esquina. */
  gem: string;
  /** Texto de la firma en la orilla (que se lea sobre el marco). */
  ink: string;
}

export const RARITIES: readonly Rarity[] = [
  { id: 'comun', name: 'Común', frame: '#5B6573', gem: '#D7DCE3', ink: '#FFFFFF' },
  { id: 'rara', name: 'Rara', frame: '#1E4FC2', gem: '#8DB8FF', ink: '#FFFFFF' },
  { id: 'epica', name: 'Épica', frame: '#6A2BC2', gem: '#D2B8FF', ink: '#FFFFFF' },
  { id: 'legendaria', name: 'Legendaria', frame: GOLD, gem: '#FFE9A8', ink: NAVY },
];

/** Las medidas de la cartita (mm), por si otra parte las necesita (hojas, pedidos). */
export const CARTITA_MM = { width: W, height: H };

function front(rarity: Rarity) {
  const objects = [
    // Fondo oscuro detrás de la imagen (se ve si la foto no llena).
    rect([mm(2.2), mm(2.2), mm(W - 4.4), mm(61.6)], NAVY, { name: 'Fondo de la imagen', radius: mm(2.2) }),
    // La imagen: casi toda la carta.
    frame([mm(2.8), mm(2.8), mm(W - 5.6), mm(60.4)], 'square', EMPTY, { name: '{{imagen}}' }),
    // Placa del nombre, montada sobre la orilla de la imagen.
    rect([mm(4), mm(58.4), mm(W - 8), mm(9.2)], CREAM, { name: 'Placa del nombre', radius: mm(1.6), stroke: rarity.frame, strokeWidth: mm(0.5) }),
    text('NOMBRE', [mm(5), mm(60.25), mm(W - 10), mm(5.5)], {
      size: mm(3.9),
      weight: 700,
      font: 'Poppins',
      color: NAVY,
      align: 'center',
      spacing: mm(0.25),
      name: '{{nombre}}',
    }),
    // Número de colección (arriba a la izquierda) y gema de rareza (arriba a la derecha).
    rect([mm(4.2), mm(4.2), mm(11.5), mm(4.6)], NAVY, { name: 'Número de colección', radius: mm(2.3), opacity: 0.88 }),
    text('01/30', [mm(4.2), mm(4.95), mm(11.5), mm(3.2)], { size: mm(2.4), weight: 700, font: 'Poppins', color: CREAM, align: 'center', name: '{{numero}}' }),
    polygon([mm(W - 9.6), mm(3.9), mm(5.4), mm(5.4)], rarity.gem, 4, { name: `Gema · ${rarity.name}`, stroke: '#FFFFFF', strokeWidth: mm(0.45) }),
    // Firma de la marca en la orilla de abajo.
    text('TU MARCA', [mm(2), mm(69.6), mm(W - 4), mm(3)], {
      size: mm(2.1),
      weight: 700,
      font: 'Lora Variable',
      color: rarity.ink,
      align: 'center',
      spacing: mm(0.6),
      name: 'Firma',
    }),
  ];
  return page(`Frente · ${rarity.name}`, solid(rarity.frame), objects);
}

function back() {
  return page('Reverso', solid(NAVY), [
    // Línea dorada sencilla a 3 mm de la orilla.
    rect([mm(3), mm(3), mm(W - 6), mm(H - 6)], NAVY, { name: 'Línea dorada', radius: mm(2.4), stroke: GOLD, strokeWidth: mm(0.5) }),
    text('TU', [mm(4), mm(27), mm(W - 8), mm(9)], { size: mm(8.2), weight: 700, font: 'Lora Variable', color: GOLD, align: 'center', spacing: mm(1), name: 'Marca' }),
    text('MARCA', [mm(4), mm(36.2), mm(W - 8), mm(6)], { size: mm(4.6), weight: 600, font: 'Lora Variable', color: GOLD, align: 'center', spacing: mm(0.9), name: 'Marca' }),
    rect([mm(W / 2 - 6), mm(44.6), mm(12), mm(0.4)], GOLD, { name: 'Separador' }),
    text('Cartas coleccionables', [mm(4), mm(46.4), mm(W - 8), mm(4)], { size: mm(2.5), weight: 400, font: 'Poppins', color: CREAM, align: 'center', spacing: mm(0.15), name: 'Texto' }),
  ]);
}

/** Plantilla: una página de frente por rareza y el reverso. Se borran las rarezas que no se usen. */
export const cartita = () =>
  design({
    name: 'Cartita coleccionable 52 × 75 mm',
    kind: 'custom',
    width: mm(W),
    height: mm(H),
    unit: 'mm',
    dpi: DPI_PRINT,
    pages: [...RARITIES.map(front), back()],
  });
