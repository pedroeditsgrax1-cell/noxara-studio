// Plantillas para video y presentaciones. Diseños y textos originales de NOXARA STUDIO.
import { DPI_SCREEN } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, linear, page, rect, solid, text } from './builders';

export function tutorialThumbnail() {
  return design({
    name: 'Miniatura de tutorial',
    kind: 'thumbnail',
    width: 1280,
    height: 720,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', solid('#0B132B'), [
        rect([760, -120, 700, 980], '#FFD23F', { name: 'Banda diagonal', rotation: 14 }),
        rect([60, 60, 330, 72], '#FFD23F', { name: 'Etiqueta' }),
        text('TUTORIAL', [60, 76, 330, 44], {
          size: 34,
          weight: 800,
          color: '#0B132B',
          align: 'center',
          font: DISPLAY_FONT,
          spacing: 3,
          name: 'Texto de etiqueta',
        }),
        text('Aprende\nesto en\n10 minutos', [60, 180, 760, 480], {
          size: 118,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1.08,
          name: 'Titular',
        }),
        ellipse([900, 180, 300, 300], '#0B132B', { name: 'Círculo' }),
        text('10', [900, 240, 300, 170], {
          size: 140,
          weight: 800,
          color: '#FFD23F',
          align: 'center',
          font: DISPLAY_FONT,
          lineHeight: 1,
          name: 'Número',
        }),
      ]),
    ],
  });
}

export function channelCover() {
  return design({
    name: 'Portada de canal',
    kind: 'cover',
    width: 2560,
    height: 1440,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Página 1', linear(20, '#101828', '#1E4D8C'), [
        ellipse([-300, -500, 1300, 1300], '#2E90FA', { name: 'Círculo izquierdo', opacity: 0.35 }),
        ellipse([1800, 700, 1100, 1100], '#7A5AF8', { name: 'Círculo derecho', opacity: 0.4 }),
        text('Nombre de tu canal', [507, 560, 1546, 170], {
          size: 130,
          weight: 800,
          color: '#FFFFFF',
          align: 'center',
          font: DISPLAY_FONT,
          name: 'Nombre',
        }),
        rect([1160, 750, 240, 8], '#FFFFFF', { name: 'Filete' }),
        text('Videos nuevos cada semana', [507, 790, 1546, 80], {
          size: 58,
          color: '#FFFFFF',
          align: 'center',
          name: 'Descripción',
        }),
      ]),
    ],
  });
}

export function commercialDeck() {
  return design({
    name: 'Propuesta comercial',
    kind: 'presentation',
    width: 1920,
    height: 1080,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Portada', solid('#102A43'), [
        rect([0, 0, 40, 1080], '#F0B429', { name: 'Banda lateral' }),
        text('PROPUESTA', [140, 240, 1200, 60], {
          size: 40,
          weight: 700,
          color: '#F0B429',
          font: DISPLAY_FONT,
          spacing: 8,
          name: 'Antetítulo',
        }),
        text('Un plan claro para hacer crecer tu negocio', [140, 330, 1500, 360], {
          size: 112,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1.12,
          name: 'Titular',
        }),
        text('Nombre de tu empresa · Mes y año', [140, 860, 1500, 50], {
          size: 36,
          color: '#D9E2EC',
          name: 'Datos',
        }),
      ]),
      page('Agenda', solid('#F7F9FB'), [
        text('Qué veremos hoy', [140, 110, 1500, 110], {
          size: 80,
          weight: 800,
          color: '#102A43',
          font: DISPLAY_FONT,
          name: 'Titular',
        }),
        ...[
          ['01', 'Dónde estamos', 280],
          ['02', 'Qué proponemos', 480],
          ['03', 'Cuánto cuesta y cuánto rinde', 680],
        ].flatMap(([number, label, y]) => [
          text(String(number), [140, Number(y), 180, 110], {
            size: 88,
            weight: 800,
            color: '#F0B429',
            font: DISPLAY_FONT,
            name: `Número ${String(number)}`,
          }),
          text(String(label), [340, Number(y) + 24, 1400, 80], {
            size: 56,
            color: '#102A43',
            name: `Punto ${String(number)}`,
          }),
        ]),
      ]),
      page('Cierre', linear(135, '#102A43', '#243B53'), [
        text('Gracias', [140, 340, 1640, 190], {
          size: 150,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          name: 'Titular',
        }),
        text('¿Lo platicamos?', [140, 560, 1640, 90], {
          size: 64,
          color: '#F0B429',
          name: 'Invitación',
        }),
        text('hola@tuempresa.mx', [140, 690, 1640, 60], { size: 40, color: '#D9E2EC', name: 'Contacto' }),
      ]),
    ],
  });
}
