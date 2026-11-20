// Plantillas para redes (mejora, bloque 5): frases y videos verticales con texto animado. Diseños y
// textos originales de NOXARA STUDIO. En los verticales, los textos van dentro de la zona segura.
import type { DesignKind } from '../../core/document/model';
import { DPI_SCREEN } from '../../core/document/units';
import { DISPLAY_FONT, animate, design, ellipse, line, linear, motion, page, rect, solid, star, text } from './builders';
import { POST, SQUARE, STORY, single } from './designs-redes-a';

const MONT = 'Montserrat Variable';
const PLAYFAIR = 'Playfair Display Variable';

const VERTICAL_VIDEO = { kind: 'video' as DesignKind, width: 1080, height: 1920 };

function video(name: string, duration: number, background: Parameters<typeof page>[1], objects: Parameters<typeof page>[2]) {
  return design({ name, ...VERTICAL_VIDEO, unit: 'px', dpi: DPI_SCREEN, pages: [page('Escena 1', background, objects, { duration })] });
}

// ---- Frases ----

export function quoteMinimal() {
  return single('Frase minimalista', SQUARE, solid('#F5F1EA'), [
    text('La calma también\nes productiva.', [120, 380, 840, 190], { size: 76, weight: 700, font: PLAYFAIR, align: 'center', lineHeight: 1.2, color: '#2B2B2B', name: 'Frase' }),
    line([490, 640, 100, 6], '#C08552', 4, { name: 'Filete' }),
    text('RECUERDA RESPIRAR', [120, 700, 840, 40], { size: 28, weight: 600, spacing: 4, align: 'center', color: '#8A7967', name: 'Firma' }),
  ]);
}

export function quoteHandwritten() {
  return single('Frase manuscrita', POST, linear(180, '#FDF2F8', '#FCE7F3'), [
    ellipse([700, -150, 550, 550], '#FBCFE8', { name: 'Círculo' }),
    ellipse([-150, 1000, 500, 500], '#FBCFE8', { name: 'Círculo' }),
    text('Hoy\nempieza lo\nbonito', [120, 330, 840, 420], { size: 130, weight: 700, font: 'Caveat Variable', align: 'center', lineHeight: 1.05, color: '#831843', name: 'Frase' }),
    text('— para ti', [120, 860, 840, 80], { size: 56, weight: 700, font: 'Dancing Script Variable', align: 'center', lineHeight: 1.2, color: '#BE185D', name: 'Firma' }),
  ]);
}

export function quoteBlock() {
  return single('Frase en bloque', STORY, solid('#0A0A0A'), [
    text('NO ESPERES\nEL MOMENTO\nPERFECTO.\nCRÉALO.', [90, 520, 840, 620], {
      size: 150,
      font: 'Bebas Neue',
      lineHeight: 1,
      color: '#FFFFFF',
      highlight: { color: '#FACC15', words: [5] },
      name: 'Frase',
    }),
    line([90, 1200, 200, 12], '#FACC15', 10, { name: 'Filete' }),
    text('@tumarca', [90, 1270, 840, 50], { size: 36, weight: 600, color: '#A3A3A3', name: 'Firma' }),
  ]);
}

export function quoteRetro() {
  return single('Frase retro', SQUARE, linear(180, '#FFB703', '#FB8500'), [
    ellipse([190, 170, 700, 700], '#FFB70300', { stroke: '#023047', strokeWidth: 14, name: 'Aro' }),
    ellipse([240, 220, 600, 600], '#023047', { name: 'Círculo' }),
    star([80, 80, 120, 120], '#023047', 8, 0.5, { name: 'Estrella' }),
    star([880, 880, 120, 120], '#023047', 8, 0.5, { name: 'Estrella' }),
    text('Hecho\ncon\ncariño', [240, 300, 600, 420], { size: 120, font: 'Lobster', align: 'center', lineHeight: 1.1, color: '#FFB703', name: 'Frase' }),
    text('DESDE 2015', [240, 930, 600, 52], { size: 44, font: 'Bebas Neue', spacing: 8, align: 'center', lineHeight: 1.1, color: '#023047', name: 'Firma' }),
  ]);
}

// ---- Video vertical con texto animado (1080 × 1920; zona segura x 54–950, y 250–1536) ----

export function videoIntro() {
  return video('Intro de marca', 6000, linear(160, '#0F0C29', '#302B63'), [
    ellipse([290, 610, 500, 500], '#0F0C2900', { stroke: '#A78BFA', strokeWidth: 10, name: 'Aro', animation: animate(0, motion('zoom', 800, 'ease-out')) }),
    text('TU MARCA', [90, 780, 840, 150], { size: 140, font: 'Anton', spacing: 6, align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Nombre', animation: animate(300, motion('pop', 600, 'back'), motion('fade', 400, 'ease-in'), { end: 5600 }) }),
    text('crea sin límites', [90, 960, 840, 66], { size: 52, weight: 500, align: 'center', color: '#C4B5FD', name: 'Lema', animation: animate(900, motion('slide', 600, 'ease-out', 'down'), motion('fade', 400, 'ease-in'), { end: 5600 }) }),
    rect([390, 1080, 300, 8], '#A78BFA', { name: 'Filete', animation: animate(1200, motion('fade', 500)) }),
  ]);
}

export function videoTips() {
  const tips = ['1. Usa la luz de la ventana', '2. Limpia la lente antes', '3. Llena el cuadro'];
  return video('Tres consejos', 9000, solid('#FFF7ED'), [
    text('3 consejos para\ntus fotos', [90, 320, 840, 200], { size: 84, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.1, color: '#7C2D12', name: 'Titular', animation: animate(0, motion('fade', 500)) }),
    rect([90, 760, 840, 420], '#FFFFFF', { name: 'Tarjeta', radius: 36, animation: animate(1000, motion('zoom', 500, 'ease-out')) }),
    ...tips.map((tip, index) =>
      text(tip, [140, 860, 740, 170], {
        size: 64,
        weight: 700,
        font: DISPLAY_FONT,
        align: 'center',
        lineHeight: 1.2,
        color: '#7C2D12',
        name: `Consejo ${index + 1}`,
        animation: animate(1500 + index * 2500, motion('slide', 500, 'ease-out', 'right'), index < tips.length - 1 ? motion('slide', 400, 'ease-in', 'left') : null, { end: index < tips.length - 1 ? 1500 + (index + 1) * 2500 : undefined }),
      }),
    ),
    text('Sígueme para más', [90, 1300, 840, 60], { size: 44, weight: 600, align: 'center', color: '#EA580C', name: 'Llamada', animation: animate(7000, motion('pop', 500, 'back')) }),
  ]);
}

export function videoOffer() {
  return video('Oferta en movimiento', 6000, linear(180, '#DC2626', '#7F1D1D'), [
    text('HOY', [90, 330, 840, 110], { size: 100, font: 'Bebas Neue', spacing: 12, align: 'center', lineHeight: 1.05, color: '#FEF08A', name: 'Antetítulo', animation: animate(0, motion('drop', 700, 'bounce')) }),
    text('-40%', [90, 480, 840, 330], { size: 300, font: 'Anton', align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Descuento', animation: animate(500, motion('zoom', 700, 'back'), null, { emphasis: { type: 'pulse', duration: 1200 } }) }),
    text('en toda la tienda', [90, 860, 840, 80], { size: 60, weight: 700, align: 'center', color: '#FFFFFF', name: 'Detalle', animation: animate(1300, motion('fade', 500)) }),
    rect([240, 1160, 600, 130], '#FEF08A', { name: 'Botón', radius: 65, animation: animate(1900, motion('pop', 500, 'back'), null, { emphasis: { type: 'pulse', duration: 1600 } }) }),
    text('Compra ahora', [240, 1194, 600, 64], { size: 52, weight: 800, font: MONT, align: 'center', color: '#7F1D1D', name: 'Texto del botón', animation: animate(1900, motion('pop', 500, 'back'), null, { emphasis: { type: 'pulse', duration: 1600 } }) }),
  ]);
}

export function videoQuestion() {
  const words: [string, string][] = [
    ['¿Y tú', '#FFFFFF'],
    ['qué', '#FFFFFF'],
    ['harías?', '#FACC15'],
  ];
  return video('Pregunta al público', 7000, solid('#0B0B0F'), [
    ellipse([780, 300, 150, 150], '#FACC15', { name: 'Círculo', animation: animate(1500, motion('pop', 500, 'back'), null, { emphasis: { type: 'float', duration: 2400 } }) }),
    ...words.map(([word, color], index) =>
      text(word, [90, 540 + index * 180, 840, 170], { size: 150, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.1, color, name: `Palabra ${index + 1}`, animation: animate(index * 500, motion('slide', 500, 'ease-out', 'down')) }),
    ),
    text('Responde en los comentarios', [90, 1250, 840, 60], { size: 44, align: 'center', color: '#A1A1AA', name: 'Llamada', animation: animate(2000, motion('fade', 600)) }),
  ]);
}

export function videoQuote() {
  return video('Cita animada', 8000, linear(200, '#134E4A', '#042F2E'), [
    text('“', [90, 340, 840, 240], { size: 260, font: 'Abril Fatface', align: 'center', lineHeight: 1, color: '#5EEAD4', name: 'Comillas', animation: animate(0, motion('fade', 600)) }),
    text('Lo simple\ntambién\nes valiente.', [90, 620, 840, 400], { size: 110, weight: 700, italic: true, font: PLAYFAIR, align: 'center', lineHeight: 1.1, color: '#FFFFFF', name: 'Cita', animation: animate(600, motion('fade', 1200, 'ease-in-out')) }),
    line([440, 1100, 200, 6], '#5EEAD4', 4, { name: 'Filete', animation: animate(1800, motion('fade', 500)) }),
    text('Anónimo', [90, 1150, 840, 60], { size: 40, weight: 500, align: 'center', color: '#99F6E4', name: 'Autor', animation: animate(2200, motion('slide', 600, 'ease-out', 'down')) }),
  ]);
}
