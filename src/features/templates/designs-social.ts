// Plantillas para redes sociales. Diseños y textos originales de NOXARA STUDIO.
import { DPI_SCREEN } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, linear, page, rect, solid, text } from './builders';

export function productLaunch() {
  return design({
    name: 'Lanzamiento de producto',
    kind: 'square',
    width: 1080,
    height: 1080,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', linear(135, '#14082B', '#3B1A86'), [
        ellipse([620, -180, 640, 640], '#7C3AED', { name: 'Círculo principal' }),
        ellipse([760, 260, 180, 180], '#DDD6FE', { name: 'Círculo pequeño', opacity: 0.9 }),
        rect([80, 96, 180, 52], '#FFFFFF', { name: 'Etiqueta', radius: 26 }),
        text('NUEVO', [80, 108, 180, 34], {
          size: 24,
          weight: 700,
          color: '#14082B',
          align: 'center',
          font: DISPLAY_FONT,
          spacing: 4,
          name: 'Texto de etiqueta',
        }),
        text('Tu producto\nllega este\nviernes', [80, 520, 900, 360], {
          size: 104,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1.08,
          name: 'Titular',
        }),
        text('Regístrate y recibe acceso anticipado', [80, 900, 900, 44], {
          size: 34,
          color: '#DDD6FE',
          name: 'Detalle',
        }),
      ]),
    ],
  });
}

export function dailyQuote() {
  return design({
    name: 'Frase del día',
    kind: 'square',
    width: 1080,
    height: 1080,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', solid('#F6F0E4'), [
        rect([80, 80, 920, 920], '#F6F0E4', { name: 'Marco', stroke: '#1F2A44', strokeWidth: 4 }),
        ellipse([120, 120, 150, 150], '#E4572E', { name: 'Punto de color' }),
        text('Lo que empiezas hoy, mañana ya tiene historia.', [150, 340, 780, 400], {
          size: 76,
          weight: 700,
          color: '#1F2A44',
          font: DISPLAY_FONT,
          lineHeight: 1.18,
          name: 'Frase',
        }),
        rect([150, 830, 120, 6], '#E4572E', { name: 'Filete' }),
        text('Tu nombre o tu marca', [150, 860, 780, 44], {
          size: 32,
          color: '#1F2A44',
          name: 'Firma',
        }),
      ]),
    ],
  });
}

export function seasonOffer() {
  return design({
    name: 'Oferta de temporada',
    kind: 'story',
    width: 1080,
    height: 1920,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', linear(90, '#FF7A3D', '#D7263D'), [
        ellipse([-260, 1180, 980, 980], '#FFC145', { name: 'Sol', opacity: 0.92 }),
        text('SOLO ESTE FIN DE SEMANA', [90, 240, 900, 50], {
          size: 40,
          weight: 700,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          spacing: 4,
          name: 'Antetítulo',
        }),
        text('30%', [90, 340, 900, 340], {
          size: 300,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1,
          name: 'Descuento',
        }),
        text('de descuento en toda la tienda', [90, 700, 800, 200], {
          size: 80,
          weight: 700,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1.15,
          name: 'Titular',
        }),
        rect([90, 1560, 620, 120], '#2B1A12', { name: 'Botón', radius: 60 }),
        text('Desliza para comprar', [90, 1594, 620, 56], {
          size: 42,
          weight: 600,
          color: '#FFFFFF',
          align: 'center',
          name: 'Texto del botón',
        }),
      ]),
    ],
  });
}

export function weeklyPoll() {
  return design({
    name: 'Pregunta de la semana',
    kind: 'story',
    width: 1080,
    height: 1920,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', solid('#0F3D3E'), [
        rect([90, 200, 900, 12], '#E2F1E7', { name: 'Filete superior' }),
        text('Pregunta\nde la semana', [90, 270, 900, 340], {
          size: 112,
          weight: 800,
          color: '#E2F1E7',
          font: DISPLAY_FONT,
          lineHeight: 1.1,
          name: 'Titular',
        }),
        text('¿Qué tema quieres que tratemos en el próximo video?', [90, 640, 860, 260], {
          size: 62,
          color: '#E2F1E7',
          lineHeight: 1.3,
          name: 'Pregunta',
        }),
        rect([90, 1100, 900, 170], '#E2F1E7', { name: 'Opción A', radius: 24 }),
        text('Opción A', [140, 1150, 800, 70], { size: 54, weight: 600, color: '#0F3D3E', name: 'Texto A' }),
        rect([90, 1310, 900, 170], '#E2F1E7', { name: 'Opción B', radius: 24, opacity: 0.75 }),
        text('Opción B', [140, 1360, 800, 70], { size: 54, weight: 600, color: '#0F3D3E', name: 'Texto B' }),
      ]),
    ],
  });
}
