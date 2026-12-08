// Plantillas para negocios que imprimen y venden (versión 1.2.2): cartas coleccionables, stickers,
// pines, llaveros, etiquetas de precio, volantes y sobres. Todas a tamaño real (300 ppp), listas
// para «Imprimir varias por hoja». Las que llevan {{campos}} sirven para «Crear en lote».
// Diseños y textos originales de NOXARA STUDIO.
import { DPI_PRINT, toPixels } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, frame, line, linear, page, rect, solid, star, text } from './builders';

const mm = (value: number) => toPixels(value, 'mm', DPI_PRINT);

function printDesign(name: string, widthMm: number, heightMm: number, pages: ReturnType<typeof page>[]) {
  return design({ name, kind: 'custom', width: mm(widthMm), height: mm(heightMm), unit: 'mm', dpi: DPI_PRINT, pages });
}

/** Carta coleccionable 63 × 88 mm (el tamaño de las cartas de juego), con frente y reverso. */
export function tradingCard() {
  const w = mm(63);
  const h = mm(88);
  const pad = mm(3.5);
  return printDesign('Carta coleccionable', 63, 88, [
    page('Frente', linear(160, '#2B1055', '#7597DE'), [
      rect([pad, pad, w - 2 * pad, h - 2 * pad], '#F4F1EA', { radius: mm(2.5), name: 'Cuerpo' }),
      rect([pad, pad, w - 2 * pad, mm(9)], '#2B1055', { radius: mm(2.5), name: 'Barra del nombre' }),
      text('{{nombre}}', [pad + mm(2.5), pad + mm(1.6), mm(38), mm(6)], { size: mm(4.2), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, name: 'Nombre' }),
      text('{{poder}}', [w - pad - mm(14), pad + mm(1.6), mm(11.5), mm(6)], { size: mm(4.2), weight: 800, color: '#FFD166', font: DISPLAY_FONT, align: 'right', name: 'Poder' }),
      frame([pad + mm(2), pad + mm(11), w - 2 * pad - mm(4), mm(40)], 'rounded', '#C9C3D9', { name: '{{imagen}}' }),
      rect([pad + mm(2), pad + mm(53), mm(22), mm(5.5)], '#7597DE', { radius: mm(2.75), name: 'Etiqueta de tipo' }),
      text('{{tipo}}', [pad + mm(2), pad + mm(53.8), mm(22), mm(4.5)], { size: mm(3), weight: 700, color: '#FFFFFF', align: 'center', name: 'Tipo' }),
      text('{{rareza}}', [w - pad - mm(26), pad + mm(53.8), mm(24), mm(4.5)], { size: mm(3), weight: 700, color: '#2B1055', align: 'right', name: 'Rareza' }),
      text('{{texto}}', [pad + mm(2.5), pad + mm(61), w - 2 * pad - mm(5), mm(16)], { size: mm(2.9), color: '#2B1055', lineHeight: 1.3, name: 'Texto de la carta' }),
      text('© Tu marca · 001/018', [pad, h - pad - mm(4.2), w - 2 * pad, mm(3)], { size: mm(2.1), color: '#6B6680', align: 'center', name: 'Pie' }),
    ]),
    page('Reverso', linear(160, '#2B1055', '#7597DE'), [
      rect([pad, pad, w - 2 * pad, h - 2 * pad], '#2B1055', { radius: mm(2.5), stroke: '#FFD166', strokeWidth: mm(0.8), name: 'Marco' }),
      star([w / 2 - mm(16), h / 2 - mm(22), mm(32), mm(32)], '#FFD166', 8, 0.5, { name: 'Emblema' }),
      text('TU MARCA', [pad, h / 2 + mm(14), w - 2 * pad, mm(8)], { size: mm(6), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, align: 'center', spacing: mm(0.6), name: 'Marca' }),
      text('JUEGO DE CARTAS', [pad, h / 2 + mm(23), w - 2 * pad, mm(5)], { size: mm(3), weight: 600, color: '#FFD166', align: 'center', spacing: mm(0.8), name: 'Subtítulo' }),
    ]),
  ]);
}

/** Sticker redondo de 5 cm. */
export function roundSticker() {
  const s = mm(50);
  return printDesign('Sticker redondo', 50, 50, [
    page('Página 1', solid('#FFFFFF'), [
      ellipse([0, 0, s, s], '#FF5E5B', { name: 'Fondo' }),
      ellipse([mm(3), mm(3), s - mm(6), s - mm(6)], '#FFF4E6', { name: 'Círculo' }),
      text('¡HOLA!', [mm(4), mm(15), s - mm(8), mm(12)], { size: mm(10), weight: 800, color: '#FF5E5B', font: DISPLAY_FONT, align: 'center', name: 'Frase' }),
      text('hecho con cariño', [mm(4), mm(29), s - mm(8), mm(6)], { size: mm(3.8), color: '#3D3B3C', align: 'center', name: 'Subtítulo' }),
    ]),
  ]);
}

/**
 * Pin o botón de 58 mm. Plano, listo para imprimir: el fondo llena todo el círculo de 70 mm (la
 * parte de afuera se dobla hacia atrás en la máquina), sin sombras ni efecto de profundidad.
 * La línea guía marca dónde empieza el doblez: queda escondida al armar el pin.
 */
export function buttonPin() {
  const s = mm(70);
  const face = mm(58);
  const offset = (s - face) / 2;
  const guide = mm(60);
  const guideOffset = (s - guide) / 2;
  return printDesign('Pin (botón 58 mm)', 70, 70, [
    page('Página 1', solid('#FFFFFF'), [
      ellipse([0, 0, s, s], '#6B48B8', { name: 'Fondo del pin (llega hasta el doblez)' }),
      ellipse([guideOffset, guideOffset, guide, guide], '#00000000', { stroke: '#FFFFFF66', strokeWidth: mm(0.25), name: 'Guía: de aquí para afuera se dobla (puedes borrarla)' }),
      star([offset + mm(19), offset + mm(8), mm(20), mm(20)], '#FFD23F', 5, 0.45, { name: 'Estrella' }),
      text('{{nombre}}', [offset + mm(4), offset + mm(30), face - mm(8), mm(10)], { size: mm(7.5), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, align: 'center', name: 'Texto' }),
    ]),
  ]);
}

/** Llavero rectangular 35 × 55 mm con su agujero. */
export function keychain() {
  const w = mm(35);
  return printDesign('Llavero', 35, 55, [
    page('Frente', solid('#0FA3B1'), [
      ellipse([w / 2 - mm(2.5), mm(3), mm(5), mm(5)], '#FFFFFF', { stroke: '#0B7A85', strokeWidth: mm(0.5), name: 'Agujero' }),
      frame([mm(4), mm(11), w - mm(8), mm(26)], 'circle', '#B5E2FA', { name: '{{imagen}}' }),
      text('{{nombre}}', [mm(2), mm(40), w - mm(4), mm(9)], { size: mm(5.5), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, align: 'center', name: 'Nombre' }),
    ]),
    page('Reverso', solid('#0FA3B1'), [
      ellipse([w / 2 - mm(2.5), mm(3), mm(5), mm(5)], '#FFFFFF', { stroke: '#0B7A85', strokeWidth: mm(0.5), name: 'Agujero' }),
      text('Tu marca', [mm(2), mm(24), w - mm(4), mm(8)], { size: mm(5), weight: 700, color: '#FFFFFF', font: DISPLAY_FONT, align: 'center', name: 'Marca' }),
    ]),
  ]);
}

/** Etiqueta de precio 50 × 30 mm. Con «Crear en lote» sale una por producto. */
export function priceTag() {
  const w = mm(50);
  const h = mm(30);
  return printDesign('Etiqueta de precio', 50, 30, [
    page('Página 1', solid('#FFFFFF'), [
      rect([0, 0, mm(14), h], '#F25F5C', { name: 'Franja' }),
      ellipse([mm(4.5), h / 2 - mm(2.5), mm(5), mm(5)], '#FFFFFF', { name: 'Ojal' }),
      text('{{producto}}', [mm(16), mm(4), w - mm(18), mm(8)], { size: mm(3.8), weight: 600, color: '#247BA0', lineHeight: 1.1, name: 'Producto' }),
      text('${{precio}}', [mm(16), mm(13), w - mm(18), mm(11)], { size: mm(6.5), weight: 800, color: '#F25F5C', font: DISPLAY_FONT, name: 'Precio' }),
      line([mm(16), h - mm(4.5), w - mm(18), 0], '#C9D6DF', mm(0.3), { name: 'Línea' }),
    ]),
  ]);
}

/** Volante media carta para un emprendimiento. */
export function smallFlyer() {
  const w = toPixels(5.5, 'in', DPI_PRINT);
  const h = toPixels(8.5, 'in', DPI_PRINT);
  const m = mm(10);
  return design({
    name: 'Volante media carta',
    kind: 'poster',
    width: w,
    height: h,
    unit: 'in',
    dpi: DPI_PRINT,
    pages: [
      page('Página 1', solid('#FFF8F0'), [
        rect([0, 0, w, mm(85)], '#264653', { name: 'Encabezado' }),
        text('NUEVA COLECCIÓN', [m, mm(14), w - 2 * m, mm(10)], { size: mm(5), weight: 700, color: '#E9C46A', spacing: mm(0.8), name: 'Antetítulo' }),
        text('Cartas, stickers\ny pines hechos a mano', [m, mm(28), w - 2 * m, mm(40)], { size: mm(11), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, lineHeight: 1.05, name: 'Título' }),
        frame([m, mm(95), w - 2 * m, mm(65)], 'rounded', '#E9C46A', { name: 'Foto del producto' }),
        text('Pedidos por mensaje · Entregas en tu ciudad', [m, mm(168), w - 2 * m, mm(8)], { size: mm(4.2), weight: 600, color: '#264653', name: 'Detalle' }),
        rect([m, h - mm(30), w - 2 * m, mm(18)], '#E76F51', { radius: mm(9), name: 'Botón' }),
        text('@tumarca', [m, h - mm(26), w - 2 * m, mm(10)], { size: mm(6.5), weight: 800, color: '#FFFFFF', font: DISPLAY_FONT, align: 'center', name: 'Contacto' }),
      ]),
    ],
  });
}

/** Sobre para cartas (bolsita de 70 × 95 mm): frente decorado. */
export function cardPack() {
  const w = mm(70);
  const h = mm(95);
  return printDesign('Sobre para cartas', 70, 95, [
    page('Frente', linear(200, '#FF006E', '#3A0CA3'), [
      rect([0, 0, w, mm(8)], '#FFBE0B', { name: 'Ceja superior' }),
      rect([0, h - mm(8), w, mm(8)], '#FFBE0B', { name: 'Ceja inferior' }),
      star([w / 2 - mm(20), mm(18), mm(40), mm(40)], '#FFBE0B', 12, 0.6, { name: 'Destello' }),
      text('SOBRE\nSORPRESA', [mm(4), mm(27), w - mm(8), mm(22)], { size: mm(8), weight: 800, color: '#3A0CA3', font: DISPLAY_FONT, align: 'center', lineHeight: 1, name: 'Título' }),
      text('5 cartas · 1 rara asegurada', [mm(4), mm(66), w - mm(8), mm(7)], { size: mm(4), weight: 700, color: '#FFFFFF', align: 'center', name: 'Contenido' }),
      text('Tu marca', [mm(4), mm(76), w - mm(8), mm(6)], { size: mm(3.5), color: '#FFFFFF', align: 'center', name: 'Marca' }),
    ]),
  ]);
}
