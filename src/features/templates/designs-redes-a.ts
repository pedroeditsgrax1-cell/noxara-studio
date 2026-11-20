// Plantillas para redes (mejora, bloque 5): publicaciones cuadradas, verticales 4:5 e historias.
// Diseños y textos originales de NOXARA STUDIO: formas, degradados y tipografías incluidas en la
// app. Los huecos para fotos son marcos vacíos: la persona pone las suyas. En las historias, los
// textos van dentro de la zona segura (lo que no tapan las redes).
import type { DesignKind } from '../../core/document/model';
import { DPI_SCREEN } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, frame, line, linear, page, polygon, rect, solid, star, text } from './builders';

const MONT = 'Montserrat Variable';
const PLAYFAIR = 'Playfair Display Variable';
const LORA = 'Lora Variable';
const GROTESK = 'Space Grotesk Variable';

export const SQUARE = { kind: 'square' as DesignKind, width: 1080, height: 1080 };
export const POST = { kind: 'post' as DesignKind, width: 1080, height: 1350 };
export const STORY = { kind: 'story' as DesignKind, width: 1080, height: 1920 };

type Format = typeof SQUARE;

export function single(name: string, format: Format, background: Parameters<typeof page>[1], objects: Parameters<typeof page>[2]) {
  return design({ name, ...format, unit: 'px', dpi: DPI_SCREEN, pages: [page('Página 1', background, objects)] });
}

const SOFT_SHADOW = { color: '#0000002E', blur: 40, offsetX: 0, offsetY: 16 };

// ---- Publicación cuadrada ----

export function squareWelcome() {
  return single('Bienvenida geométrica', SQUARE, linear(140, '#0B3C49', '#102542'), [
    ellipse([640, -160, 600, 600], '#F87060', { name: 'Círculo coral', opacity: 0.9 }),
    ellipse([760, 600, 260, 260], '#CDD7D6', { name: 'Círculo claro', opacity: 0.25 }),
    star([110, 130, 120, 120], '#FFD166', 4, 0.35, { name: 'Destello' }),
    polygon([820, 820, 180, 180], '#F87060', 3, { name: 'Triángulo', rotation: 15, opacity: 0.7 }),
    text('HOLA', [96, 380, 600, 56], { size: 44, weight: 700, font: DISPLAY_FONT, spacing: 8, color: '#FFD166', name: 'Saludo' }),
    text('Somos nuevos\nen el barrio', [96, 450, 820, 220], { size: 100, weight: 800, font: DISPLAY_FONT, lineHeight: 1.05, color: '#FFFFFF', name: 'Titular' }),
    text('Pásate a conocernos esta semana', [96, 730, 860, 48], { size: 38, color: '#CDD7D6', name: 'Detalle' }),
    rect([96, 830, 300, 84], '#F87060', { name: 'Botón', radius: 42 }),
    text('Ven a vernos', [96, 852, 300, 42], { size: 32, weight: 700, align: 'center', color: '#FFFFFF', name: 'Texto del botón' }),
  ]);
}

export function squareMenu() {
  const rows: [string, string, number][] = [
    ['Sopa de temporada', '$95', 600],
    ['Plato fuerte del día', '$160', 700],
    ['Postre de la casa', '$70', 800],
  ];
  return single('Menú del día', SQUARE, solid('#FFF4E6'), [
    frame([600, 110, 400, 400], 'circle', '#F4C095', { name: 'Foto del platillo' }),
    text('MENÚ DEL DÍA', [80, 120, 500, 50], { size: 40, weight: 800, font: MONT, spacing: 4, color: '#C8553D', name: 'Antetítulo' }),
    text('Comida casera\nhecha con calma', [80, 190, 500, 140], { size: 56, weight: 700, font: PLAYFAIR, lineHeight: 1.1, color: '#2F2D2E', name: 'Titular' }),
    line([80, 400, 160, 8], '#C8553D', 6, { name: 'Filete' }),
    ...rows.flatMap(([dish, price, y], index) => [
      text(dish, [80, y, 640, 50], { size: 40, weight: 600, color: '#2F2D2E', name: `Platillo ${index + 1}` }),
      text(price, [780, y, 220, 50], { size: 40, weight: 800, font: MONT, align: 'right', color: '#C8553D', name: `Precio ${index + 1}` }),
      line([80, y + 66, 920, 4], '#2F2D2E', 2, { dash: 'dotted', opacity: 0.4, name: `Separador ${index + 1}` }),
    ]),
    text('De lunes a viernes, de 1 a 5 p. m.', [80, 960, 920, 40], { size: 30, italic: true, color: '#6B5E62', name: 'Horario' }),
  ]);
}

export function squareTip() {
  return single('Consejo rápido', SQUARE, solid('#FFE066'), [
    rect([0, 0, 1080, 140], '#1D1D1F', { name: 'Franja' }),
    text('CONSEJO RÁPIDO', [80, 45, 920, 50], { size: 40, weight: 700, font: GROTESK, spacing: 6, color: '#FFE066', name: 'Antetítulo' }),
    text('#1', [80, 190, 400, 250], { size: 240, font: 'Anton', lineHeight: 1, color: '#1D1D1F', name: 'Número' }),
    text('Guarda tus ideas\nen cuanto lleguen', [80, 500, 920, 180], { size: 76, weight: 800, font: DISPLAY_FONT, lineHeight: 1.1, color: '#1D1D1F', name: 'Titular' }),
    text('Una nota de voz o una línea bastan. Después decides si vale la pena.', [80, 720, 860, 110], { size: 36, lineHeight: 1.35, color: '#3A3A3C', name: 'Explicación' }),
    line([80, 920, 240, 40], '#1D1D1F', 8, { end: 'arrow', name: 'Flecha' }),
    text('Guarda este post', [360, 920, 500, 44], { size: 32, weight: 600, color: '#1D1D1F', name: 'Llamada' }),
  ]);
}

export function squareLive() {
  return single('Evento en vivo', SQUARE, linear(160, '#1B0B3A', '#3D1E6D'), [
    ellipse([540, -200, 700, 700], '#3D1E6D00', { stroke: '#FF6B9D', strokeWidth: 6, opacity: 0.6, name: 'Aro grande' }),
    ellipse([660, -80, 460, 460], '#3D1E6D00', { stroke: '#FFC2E2', strokeWidth: 3, opacity: 0.5, name: 'Aro chico' }),
    ellipse([80, 132, 26, 26], '#FF6B9D', { name: 'Punto en vivo' }),
    text('EN VIVO', [124, 120, 400, 50], { size: 36, weight: 800, font: MONT, spacing: 6, color: '#FF6B9D', name: 'Etiqueta' }),
    text('Charla abierta\ncon la comunidad', [80, 300, 920, 190], { size: 84, weight: 800, font: DISPLAY_FONT, lineHeight: 1.08, color: '#FFFFFF', name: 'Titular' }),
    rect([80, 620, 420, 190], '#FFFFFF', { name: 'Tarjeta de fecha', radius: 24 }),
    text('JUE 21', [80, 645, 420, 72], { size: 72, font: 'Bebas Neue', align: 'center', lineHeight: 1, color: '#1B0B3A', name: 'Fecha' }),
    text('7:00 p. m.', [80, 735, 420, 48], { size: 36, weight: 600, align: 'center', color: '#3D1E6D', name: 'Hora' }),
    text('Enlace en la biografía', [80, 900, 920, 44], { size: 32, color: '#E9D8FD', name: 'Detalle' }),
  ]);
}

export function squareBeforeAfter() {
  return single('Antes y después', SQUARE, solid('#F5F5F0'), [
    text('Así cambió el espacio', [60, 80, 960, 76], { size: 60, weight: 800, font: DISPLAY_FONT, color: '#1F1F1F', name: 'Titular' }),
    frame([60, 200, 470, 640], 'rounded', '#D9D4C7', { name: 'Foto de antes' }),
    frame([550, 200, 470, 640], 'rounded', '#BFB6A3', { name: 'Foto de después' }),
    rect([80, 220, 180, 56], '#1F1F1F', { name: 'Etiqueta antes', radius: 28 }),
    text('ANTES', [80, 232, 180, 34], { size: 26, weight: 800, font: MONT, spacing: 3, align: 'center', color: '#FFFFFF', name: 'Texto antes' }),
    rect([570, 220, 220, 56], '#E85D04', { name: 'Etiqueta después', radius: 28 }),
    text('DESPUÉS', [570, 232, 220, 34], { size: 26, weight: 800, font: MONT, spacing: 3, align: 'center', color: '#FFFFFF', name: 'Texto después' }),
    text('Pon tus fotos dentro de cada marco', [60, 880, 960, 44], { size: 32, color: '#555555', name: 'Indicación' }),
    text('tumarca.mx', [60, 960, 960, 40], { size: 28, weight: 600, color: '#E85D04', name: 'Firma' }),
  ]);
}

// ---- Publicación vertical 4:5 ----

export function postProduct() {
  return single('Producto destacado', POST, solid('#FCE7EF'), [
    ellipse([600, -120, 620, 620], '#F9C6D8', { name: 'Círculo' }),
    frame([140, 170, 800, 760], 'arch', '#F2A6C0', { name: 'Foto del producto' }),
    star([780, 110, 230, 230], '#3A0CA3', 12, 0.8, { name: 'Sello' }),
    text('-20%', [780, 190, 230, 70], { size: 56, weight: 800, font: MONT, align: 'center', lineHeight: 1.1, color: '#FFFFFF', name: 'Descuento' }),
    text('EDICIÓN LIMITADA', [140, 975, 800, 46], { size: 34, weight: 700, font: MONT, spacing: 3, align: 'center', color: '#3A0CA3', name: 'Antetítulo' }),
    text('Tu producto estrella', [140, 1035, 800, 86], { size: 68, weight: 700, font: PLAYFAIR, align: 'center', color: '#1E1B4B', name: 'Titular' }),
    text('Desde $349', [140, 1135, 800, 56], { size: 42, weight: 600, align: 'center', color: '#3A0CA3', name: 'Precio' }),
    rect([390, 1220, 300, 68], '#3A0CA3', { name: 'Botón', radius: 34 }),
    text('Pídelo hoy', [390, 1236, 300, 38], { size: 30, weight: 700, align: 'center', color: '#FFFFFF', name: 'Texto del botón' }),
  ]);
}

export function postReview() {
  return single('Testimonio', POST, solid('#FFFFFF'), [
    rect([60, 60, 960, 1230], '#F1F5F9', { name: 'Tarjeta', radius: 48 }),
    ellipse([800, 1060, 180, 180], '#0EA5E9', { name: 'Círculo', opacity: 0.15 }),
    text('“', [110, 100, 220, 250], { size: 260, font: 'Abril Fatface', lineHeight: 1, color: '#0EA5E9', name: 'Comillas' }),
    text('Me ayudaron a ordenar mi negocio en una semana. Ahora todo es más claro.', [130, 380, 820, 400], { size: 56, weight: 500, italic: true, font: LORA, lineHeight: 1.3, color: '#0F172A', name: 'Testimonio' }),
    ...[0, 1, 2, 3, 4].map((index) => star([130 + index * 80, 850, 64, 64], '#F59E0B', 5, 0.45, { name: `Estrella ${index + 1}` })),
    text('Mariana R.', [130, 960, 820, 56], { size: 44, weight: 700, font: DISPLAY_FONT, color: '#0F172A', name: 'Nombre' }),
    text('Clienta desde 2024', [130, 1025, 820, 42], { size: 32, color: '#475569', name: 'Detalle' }),
  ]);
}

export function postSteps() {
  const steps = ['Define una meta pequeña', 'Elige un solo canal', 'Publica tres veces', 'Mide qué funcionó', 'Ajusta y repite'];
  return single('Lista de 5 pasos', POST, linear(180, '#ECFDF5', '#D1FAE5'), [
    text('Cinco pasos para\nempezar hoy', [90, 100, 900, 180], { size: 80, weight: 800, font: DISPLAY_FONT, lineHeight: 1.05, color: '#064E3B', name: 'Titular' }),
    ...steps.flatMap((step, index) => {
      const y = 360 + index * 170;
      return [
        ellipse([90, y, 110, 110], '#10B981', { name: `Círculo ${index + 1}` }),
        text(String(index + 1), [90, y + 22, 110, 66], { size: 56, weight: 800, font: MONT, align: 'center', lineHeight: 1.1, color: '#FFFFFF', name: `Número ${index + 1}` }),
        text(step, [230, y + 28, 760, 56], { size: 42, weight: 600, color: '#064E3B', name: `Paso ${index + 1}` }),
      ];
    }),
    text('Guárdalo para después', [90, 1230, 900, 44], { size: 32, weight: 500, color: '#047857', name: 'Llamada' }),
  ]);
}

export function postStat() {
  return single('Dato que impacta', POST, solid('#111827'), [
    ellipse([190, 210, 700, 700], '#11182700', { stroke: '#374151', strokeWidth: 40, name: 'Aro' }),
    ellipse([190, 210, 700, 700], '#11182700', { stroke: '#34D399', strokeWidth: 12, name: 'Aro de color' }),
    star([860, 150, 90, 90], '#34D399', 4, 0.35, { name: 'Destello' }),
    text('87%', [190, 430, 700, 260], { size: 230, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1, color: '#34D399', name: 'Cifra' }),
    text('de las personas lee\nsolo los títulos', [90, 990, 900, 160], { size: 64, weight: 700, font: DISPLAY_FONT, align: 'center', lineHeight: 1.15, color: '#FFFFFF', name: 'Dato' }),
    text('Haz que el tuyo cuente.', [90, 1190, 900, 48], { size: 36, align: 'center', color: '#9CA3AF', name: 'Remate' }),
    text('Fuente: escribe aquí la tuya', [90, 1265, 900, 34], { size: 24, align: 'center', color: '#6B7280', name: 'Fuente' }),
  ]);
}

// ---- Historias (textos dentro de la zona segura: x 54–950, y 250–1536) ----

export function storyQuestion() {
  return single('Hazme una pregunta', STORY, linear(160, '#7C2D92', '#F97316'), [
    ellipse([-200, -200, 700, 700], '#FFFFFF', { name: 'Círculo', opacity: 0.08 }),
    ellipse([600, 1400, 700, 700], '#FFFFFF', { name: 'Círculo', opacity: 0.08 }),
    text('Pregúntame\nlo que quieras', [90, 300, 840, 200], { size: 88, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Titular' }),
    rect([90, 640, 840, 420], '#FFFFFF', { name: 'Caja de pregunta', radius: 40, shadow: SOFT_SHADOW }),
    text('Escribe aquí tu pregunta…', [140, 820, 740, 56], { size: 44, align: 'center', color: '#9CA3AF', name: 'Ayuda' }),
    text('Respondo todas el viernes', [90, 1150, 840, 50], { size: 38, weight: 600, align: 'center', color: '#FFFFFF', name: 'Detalle' }),
  ]);
}

export function storyCountdown() {
  const boxes: [string, string][] = [
    ['03', 'días'],
    ['12', 'horas'],
    ['45', 'min'],
  ];
  return single('Cuenta regresiva', STORY, solid('#0F172A'), [
    text('FALTA POCO', [90, 320, 840, 60], { size: 52, font: 'Bebas Neue', spacing: 10, align: 'center', lineHeight: 1.1, color: '#FBBF24', name: 'Antetítulo' }),
    text('Gran apertura', [90, 400, 840, 120], { size: 100, font: 'Abril Fatface', align: 'center', lineHeight: 1.15, color: '#FFFFFF', name: 'Titular' }),
    ...boxes.flatMap(([number, label], index) => {
      const x = 90 + index * 290;
      return [
        rect([x, 620, 260, 300], '#1E293B', { name: `Caja ${label}`, radius: 28 }),
        text(number, [x, 660, 260, 150], { size: 140, font: 'Bebas Neue', align: 'center', lineHeight: 1.05, color: '#FBBF24', name: `Número ${label}` }),
        text(label, [x, 840, 260, 44], { size: 34, align: 'center', color: '#CBD5E1', name: `Unidad ${label}` }),
      ];
    }),
    text('Sábado 10:00 a. m.\nAv. de los Fresnos 123', [90, 1030, 840, 130], { size: 44, weight: 600, align: 'center', lineHeight: 1.3, color: '#FFFFFF', name: 'Datos' }),
    line([390, 1220, 300, 10], '#FBBF24', 6, { name: 'Filete' }),
    text('Activa el recordatorio', [90, 1270, 840, 50], { size: 38, align: 'center', color: '#FBBF24', name: 'Llamada' }),
  ]);
}

export function storyNewPost() {
  return single('Nuevo post', STORY, solid('#F3F0FF'), [
    rect([90, 290, 840, 1000], '#FFFFFF', { name: 'Tarjeta', radius: 36, shadow: SOFT_SHADOW }),
    frame([130, 330, 760, 760], 'rounded', '#D9D2FF', { name: 'Foto del post' }),
    text('Nuevo post', [130, 1120, 760, 76], { size: 64, weight: 800, font: DISPLAY_FONT, color: '#2E1065', name: 'Titular' }),
    text('Toca para verlo completo', [130, 1205, 760, 44], { size: 34, color: '#6D28D9', name: 'Detalle' }),
    star([800, 1350, 110, 110], '#7C3AED', 4, 0.4, { name: 'Destello' }),
  ]);
}

export function storyThisOrThat() {
  return single('¿Esto o aquello?', STORY, solid('#FFFFFF'), [
    rect([0, 0, 1080, 960], '#FF5D73', { name: 'Mitad de arriba' }),
    rect([0, 960, 1080, 960], '#3EC1D3', { name: 'Mitad de abajo' }),
    text('Vota en la encuesta', [90, 300, 840, 50], { size: 40, weight: 600, align: 'center', color: '#FFFFFF', name: 'Indicación' }),
    text('¿Esto…', [90, 520, 840, 130], { size: 120, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Opción A' }),
    ellipse([440, 860, 200, 200], '#FFFFFF', { name: 'Círculo' }),
    text('VS', [440, 912, 200, 96], { size: 84, font: 'Anton', align: 'center', lineHeight: 1.1, color: '#1F2937', name: 'VS' }),
    text('…o aquello?', [90, 1170, 840, 130], { size: 120, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Opción B' }),
    text('Responde con el sticker', [90, 1400, 840, 46], { size: 34, align: 'center', color: '#FFFFFF', name: 'Detalle' }),
  ]);
}

export function storySchedule() {
  const rows: [string, string][] = [
    ['Lunes a viernes', '9:00 – 19:00'],
    ['Sábado', '10:00 – 15:00'],
    ['Domingo', 'Cerrado'],
  ];
  return single('Horario de la semana', STORY, linear(180, '#FEF3C7', '#FDE68A'), [
    text('Horario', [90, 290, 840, 150], { size: 110, font: 'Pacifico', align: 'center', lineHeight: 1.3, color: '#92400E', name: 'Titular' }),
    ...rows.flatMap(([day, hours], index) => {
      const y = 540 + index * 200;
      return [
        rect([90, y, 840, 160], '#FFFFFF', { name: `Fila ${day}`, radius: 24, opacity: 0.85 }),
        text(day, [130, y + 28, 760, 50], { size: 40, weight: 700, font: MONT, color: '#92400E', name: `Día ${index + 1}` }),
        text(hours, [130, y + 86, 760, 46], { size: 38, color: '#451A03', name: `Horas ${index + 1}` }),
      ];
    }),
    text('Te esperamos', [90, 1180, 840, 80], { size: 56, font: 'Pacifico', align: 'center', lineHeight: 1.3, color: '#B45309', name: 'Remate' }),
    text('Calle Robles 45, Centro', [90, 1290, 840, 44], { size: 32, align: 'center', color: '#78350F', name: 'Dirección' }),
  ]);
}
