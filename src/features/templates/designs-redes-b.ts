// Plantillas para redes (mejora, bloque 5): carruseles de varias páginas, portadas de video y
// anuncios. Diseños y textos originales de NOXARA STUDIO; los huecos para fotos son marcos vacíos.
import type { DesignKind } from '../../core/document/model';
import { DPI_SCREEN } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, frame, line, linear, page, rect, solid, star, text } from './builders';
import { POST, SQUARE, STORY, single } from './designs-redes-a';

const MONT = 'Montserrat Variable';
const PLAYFAIR = 'Playfair Display Variable';
const LORA = 'Lora Variable';
const GROTESK = 'Space Grotesk Variable';

const THUMB = { kind: 'thumbnail' as DesignKind, width: 1280, height: 720 };

function carousel(name: string, pages: ReturnType<typeof page>[]) {
  return design({ name, ...POST, unit: 'px', dpi: DPI_SCREEN, pages });
}

// ---- Carruseles (publicación vertical 4:5, varias páginas) ----

export function carouselGuide() {
  const steps: [string, string][] = [
    ['Vacía tu cabeza', 'Escribe todo lo pendiente en una lista, sin ordenarla todavía.'],
    ['Elige tres cosas', 'Marca las tres que más te acercan a tu meta de la semana.'],
    ['Bloquea el tiempo', 'Pon cada una en tu calendario como si fuera una cita.'],
  ];
  const counter = (n: number, color: string) => text(`${n}/5`, [860, 1190, 140, 40], { size: 30, weight: 600, align: 'right', color, name: 'Contador' });
  return carousel('Guía en 5 pasos', [
    page('Portada', solid('#0B132B'), [
      ellipse([660, 760, 560, 560], '#5BC0BE', { name: 'Círculo', opacity: 0.2 }),
      text('GUÍA', [90, 160, 600, 56], { size: 44, weight: 700, font: GROTESK, spacing: 8, color: '#5BC0BE', name: 'Antetítulo' }),
      text('Cómo planear\ntu semana\nen 15 minutos', [90, 250, 900, 310], { size: 96, weight: 800, font: DISPLAY_FONT, lineHeight: 1.05, color: '#FFFFFF', name: 'Titular' }),
      text('Desliza →', [90, 1180, 600, 50], { size: 40, weight: 600, color: '#5BC0BE', name: 'Desliza' }),
      counter(1, '#6FFFE9'),
    ]),
    ...steps.map(([title, body], index) =>
      page(`Paso ${index + 1}`, solid('#F8F9FA'), [
        text(`PASO ${index + 1}`, [90, 140, 600, 48], { size: 36, weight: 700, font: GROTESK, spacing: 6, color: '#3A506B', name: 'Antetítulo' }),
        text(title, [90, 220, 900, 100], { size: 76, weight: 800, font: DISPLAY_FONT, lineHeight: 1.08, color: '#0B132B', name: 'Titular' }),
        text(body, [90, 380, 880, 200], { size: 42, lineHeight: 1.4, color: '#3A506B', name: 'Explicación' }),
        star([780, 760, 220, 220], '#5BC0BE', 4, 0.3, { name: 'Destello', opacity: 0.5 }),
        rect([90, 1140, 900, 8], '#E0E6ED', { name: 'Barra de avance' }),
        rect([90, 1140, Math.round((900 * (index + 2)) / 5), 8], '#5BC0BE', { name: 'Avance' }),
        counter(index + 2, '#3A506B'),
      ]),
    ),
    page('Cierre', solid('#5BC0BE'), [
      text('Y listo.\nRepite cada\nlunes.', [90, 300, 900, 310], { size: 96, weight: 800, font: DISPLAY_FONT, lineHeight: 1.05, color: '#0B132B', name: 'Titular' }),
      text('Guárdala y compártela con quien la necesite.', [90, 720, 880, 130], { size: 40, weight: 600, lineHeight: 1.35, color: '#0B132B', name: 'Llamada' }),
      counter(5, '#0B132B'),
    ]),
  ]);
}

export function carouselMyths() {
  const myth = (number: number, claim: string, truth: string) =>
    page(`Mito ${number}`, solid('#EDF2F4'), [
      rect([90, 150, 260, 70], '#EF233C', { name: 'Etiqueta mito', radius: 35 }),
      text('MITO', [90, 165, 260, 40], { size: 34, weight: 800, font: MONT, spacing: 4, align: 'center', color: '#FFFFFF', name: 'Texto mito' }),
      text(claim, [90, 270, 900, 260], { size: 70, weight: 700, italic: true, font: LORA, lineHeight: 1.15, color: '#2B2D42', name: 'Mito' }),
      rect([90, 640, 330, 70], '#2B2D42', { name: 'Etiqueta realidad', radius: 35 }),
      text('REALIDAD', [90, 655, 330, 40], { size: 34, weight: 800, font: MONT, spacing: 4, align: 'center', color: '#FFFFFF', name: 'Texto realidad' }),
      text(truth, [90, 760, 900, 220], { size: 48, weight: 500, lineHeight: 1.35, color: '#2B2D42', name: 'Realidad' }),
    ]);
  return carousel('Mitos y realidades', [
    page('Portada', solid('#2B2D42'), [
      star([760, 960, 220, 220], '#EF233C', 8, 0.5, { name: 'Estrella' }),
      text('Mitos y\nrealidades', [90, 300, 900, 250], { size: 110, font: 'Abril Fatface', lineHeight: 1.1, color: '#FFFFFF', name: 'Titular' }),
      text('sobre vender por internet', [90, 610, 900, 56], { size: 44, color: '#EDF2F4', name: 'Subtítulo' }),
      text('Desliza →', [90, 1180, 600, 50], { size: 40, weight: 600, color: '#EF233C', name: 'Desliza' }),
    ]),
    myth(1, '“Necesitas miles de seguidores”', 'Cien personas interesadas valen más que mil que solo miran.'),
    myth(2, '“Hay que estar en todas las redes”', 'Mejor una red bien atendida que cinco abandonadas.'),
    page('Cierre', solid('#EF233C'), [
      text('¿Qué otro\nmito conoces?', [90, 380, 900, 220], { size: 96, weight: 800, font: DISPLAY_FONT, lineHeight: 1.08, color: '#FFFFFF', name: 'Titular' }),
      text('Cuéntanos en los comentarios', [90, 700, 900, 56], { size: 44, color: '#FFFFFF', name: 'Llamada' }),
    ]),
  ]);
}

export function carouselCatalog() {
  const item = (name: string, price: string, detail: string) =>
    page(name, solid('#FAF7F2'), [
      frame([90, 110, 900, 820], 'rounded', '#E7D8C9', { name: 'Foto del producto' }),
      text(name, [90, 970, 600, 70], { size: 56, weight: 700, font: PLAYFAIR, lineHeight: 1.2, color: '#3D2C2E', name: 'Producto' }),
      text(price, [690, 975, 300, 64], { size: 48, weight: 800, font: MONT, align: 'right', lineHeight: 1.2, color: '#B5654A', name: 'Precio' }),
      text(detail, [90, 1065, 900, 100], { size: 34, lineHeight: 1.35, color: '#6B5B4E', name: 'Detalle' }),
    ]);
  return carousel('Mini catálogo', [
    page('Portada', solid('#FAF7F2'), [
      text('Colección\nde otoño', [90, 150, 900, 240], { size: 110, weight: 700, font: PLAYFAIR, lineHeight: 1.05, color: '#3D2C2E', name: 'Titular' }),
      frame([90, 450, 900, 690], 'rounded', '#E7D8C9', { name: 'Foto de portada' }),
      text('Desliza para ver todo', [90, 1190, 900, 50], { size: 36, color: '#8C6E54', name: 'Desliza' }),
    ]),
    item('Bolsa de lona', '$590', 'Hecha a mano, con forro interior y bolsillo con cierre.'),
    item('Taza esmaltada', '$240', 'Para el café de la mañana. Apta para lavavajillas.'),
    item('Cuaderno cosido', '$180', 'Hojas de papel reciclado y tapa dura.'),
  ]);
}

export function carouselStory() {
  const year = (label: string, title: string, body: string) =>
    page(label, solid('#FFF8F0'), [
      text(label, [90, 180, 900, 210], { size: 200, font: 'Bebas Neue', lineHeight: 1.05, color: '#E63946', name: 'Año' }),
      line([90, 480, 900, 10], '#1D3557', 4, { dash: 'dashed', name: 'Línea del tiempo' }),
      ellipse([80, 465, 40, 40], '#E63946', { name: 'Punto' }),
      text(title, [90, 560, 900, 90], { size: 64, weight: 800, font: DISPLAY_FONT, lineHeight: 1.15, color: '#1D3557', name: 'Titular' }),
      text(body, [90, 680, 880, 200], { size: 40, lineHeight: 1.4, color: '#457B9D', name: 'Relato' }),
    ]);
  return carousel('Nuestra historia', [
    page('Portada', solid('#FFF8F0'), [
      text('Nuestra\nhistoria', [90, 300, 900, 300], { size: 150, font: 'Bebas Neue', lineHeight: 1, color: '#1D3557', name: 'Titular' }),
      line([90, 660, 300, 10], '#E63946', 8, { name: 'Filete' }),
      text('Cómo empezó todo', [90, 720, 900, 60], { size: 48, weight: 600, color: '#457B9D', name: 'Subtítulo' }),
    ]),
    year('2019', 'Una mesa en el mercado', 'Empezamos con diez productos y muchas ganas de aprender.'),
    year('2022', 'Primer local propio', 'Abrimos la puerta de nuestra tienda con ayuda de los vecinos.'),
    year('Hoy', 'Gracias a ti', 'Seguimos creciendo con quienes nos eligieron desde el principio.'),
  ]);
}

// ---- Portadas de video (1280 × 720) ----

export function coverReaction() {
  return single('Reacción', THUMB, linear(0, '#FF0F7B', '#F89B29'), [
    frame([800, 110, 440, 500], 'blob', '#FFFFFF', { name: 'Tu foto', opacity: 0.9 }),
    text('NO LO\nPUEDO\nCREER', [60, 90, 700, 500], { size: 160, font: 'Anton', lineHeight: 1, color: '#FFFFFF', stroke: '#000000', strokeWidth: 6, name: 'Titular' }),
    star([630, 470, 170, 170], '#FFE600', 10, 0.55, { name: 'Estallido' }),
  ]);
}

export function coverVersus() {
  return single('Comparativa', THUMB, solid('#111111'), [
    rect([0, 0, 640, 720], '#2563EB', { name: 'Lado A' }),
    rect([640, 0, 640, 720], '#DC2626', { name: 'Lado B' }),
    frame([140, 150, 380, 380], 'circle', '#93C5FD', { name: 'Foto A' }),
    frame([760, 150, 380, 380], 'circle', '#FCA5A5', { name: 'Foto B' }),
    ellipse([560, 260, 160, 160], '#FFFFFF', { name: 'Círculo' }),
    text('VS', [560, 296, 160, 92], { size: 76, font: 'Anton', align: 'center', lineHeight: 1.1, color: '#111111', name: 'VS' }),
    text('¿Cuál conviene?', [40, 30, 1200, 90], { size: 64, weight: 800, font: DISPLAY_FONT, align: 'center', color: '#FFFFFF', stroke: '#111111', strokeWidth: 4, name: 'Titular' }),
    text('OPCIÓN A', [40, 580, 560, 90], { size: 76, font: 'Bebas Neue', align: 'center', lineHeight: 1.1, color: '#FFFFFF', name: 'Nombre A' }),
    text('OPCIÓN B', [680, 580, 560, 90], { size: 76, font: 'Bebas Neue', align: 'center', lineHeight: 1.1, color: '#FFFFFF', name: 'Nombre B' }),
  ]);
}

export function coverRecipe() {
  return single('Receta rápida', THUMB, solid('#FFF3D6'), [
    frame([680, 40, 560, 640], 'rounded', '#F4B860', { name: 'Foto del platillo' }),
    rect([40, 60, 290, 70], '#D62828', { name: 'Etiqueta', radius: 12 }),
    text('EN 10 MIN', [40, 74, 290, 44], { size: 38, weight: 800, font: MONT, align: 'center', color: '#FFFFFF', name: 'Tiempo' }),
    text('Pasta\ncremosa\nsin horno', [40, 160, 640, 400], { size: 108, weight: 800, font: DISPLAY_FONT, lineHeight: 1, color: '#3D0C02', name: 'Titular' }),
    text('Receta fácil', [40, 600, 600, 70], { size: 56, weight: 700, font: 'Caveat Variable', lineHeight: 1.1, color: '#D62828', name: 'Detalle' }),
  ]);
}

export function coverVlog() {
  return single('Vlog del día', THUMB, linear(135, '#134E5E', '#71B280'), [
    frame([60, 60, 700, 600], 'rounded', '#D8F3DC', { name: 'Tu foto' }),
    text('Un día\nconmigo', [800, 160, 440, 300], { size: 92, font: 'Pacifico', lineHeight: 1.3, color: '#FFFFFF', name: 'Titular' }),
    rect([800, 520, 300, 70], '#FFD60A', { name: 'Etiqueta', radius: 35 }),
    text('VLOG #12', [800, 535, 300, 40], { size: 34, weight: 800, font: MONT, align: 'center', color: '#1B4332', name: 'Número' }),
  ]);
}

// ---- Anuncios ----

export function adFlash() {
  return single('Descuento relámpago', SQUARE, solid('#111111'), [
    rect([-100, 380, 1280, 210], '#FDE047', { name: 'Franja', rotation: -8 }),
    text('OFERTA RELÁMPAGO', [60, 120, 960, 72], { size: 64, font: 'Bebas Neue', spacing: 6, align: 'center', lineHeight: 1.1, color: '#FDE047', name: 'Antetítulo' }),
    text('-50%', [60, 385, 960, 200], { size: 190, font: 'Anton', align: 'center', lineHeight: 1.05, color: '#111111', rotation: -8, name: 'Descuento' }),
    text('Solo hoy en toda la tienda', [60, 690, 960, 60], { size: 48, weight: 600, align: 'center', color: '#FFFFFF', name: 'Detalle' }),
    rect([340, 820, 400, 96], '#FDE047', { name: 'Botón', radius: 48 }),
    text('Compra ya', [340, 845, 400, 50], { size: 40, weight: 800, font: MONT, align: 'center', color: '#111111', name: 'Texto del botón' }),
  ]);
}

export function adApp() {
  return single('Descarga la app', STORY, linear(170, '#4F46E5', '#06B6D4'), [
    text('Todo en\ntu bolsillo', [90, 280, 840, 200], { size: 88, weight: 800, font: DISPLAY_FONT, align: 'center', lineHeight: 1.05, color: '#FFFFFF', name: 'Titular' }),
    rect([290, 560, 500, 860], '#0F172A', { name: 'Teléfono', radius: 64 }),
    rect([320, 600, 440, 780], '#E0E7FF', { name: 'Pantalla', radius: 40 }),
    star([480, 760, 120, 120], '#4F46E5', 4, 0.4, { name: 'Icono' }),
    text('Tu app aquí', [320, 940, 440, 60], { size: 44, weight: 700, font: DISPLAY_FONT, align: 'center', color: '#4F46E5', name: 'Nombre' }),
    text('Descárgala gratis', [90, 1450, 840, 50], { size: 40, weight: 600, align: 'center', color: '#FFFFFF', name: 'Llamada' }),
  ]);
}

export function adService() {
  const points = ['Declaraciones a tiempo', 'Facturación sin errores', 'Asesoría por mensaje'];
  return single('Servicio profesional', POST, solid('#F8FAFC'), [
    rect([0, 0, 1080, 520], '#0F766E', { name: 'Encabezado' }),
    text('Contabilidad\nsin estrés', [80, 120, 920, 200], { size: 92, weight: 800, font: DISPLAY_FONT, lineHeight: 1.05, color: '#FFFFFF', name: 'Titular' }),
    text('para pequeños negocios', [80, 380, 920, 56], { size: 44, color: '#CCFBF1', name: 'Subtítulo' }),
    ...points.flatMap((point, index) => {
      const y = 600 + index * 110;
      return [
        ellipse([80, y, 60, 60], '#14B8A6', { name: `Viñeta ${index + 1}` }),
        text(point, [170, y + 4, 830, 52], { size: 40, weight: 600, color: '#0F172A', name: `Punto ${index + 1}` }),
      ];
    }),
    rect([80, 980, 520, 110], '#0F766E', { name: 'Botón', radius: 55 }),
    text('Agenda una llamada', [80, 1012, 520, 48], { size: 38, weight: 700, font: MONT, align: 'center', color: '#FFFFFF', name: 'Texto del botón' }),
    text('Primera consulta sin costo', [80, 1140, 920, 44], { size: 32, color: '#475569', name: 'Detalle' }),
  ]);
}

export function adShipping() {
  return single('Envío gratis', SQUARE, solid('#2EC4B6'), [
    ellipse([140, 140, 800, 800], '#FFFFFF', { name: 'Círculo' }),
    star([840, 70, 190, 190], '#FF9F1C', 5, 0.5, { name: 'Estrella' }),
    text('ENVÍO', [140, 320, 800, 160], { size: 150, font: 'Anton', align: 'center', lineHeight: 1.05, color: '#011627', name: 'Titular' }),
    text('GRATIS', [140, 470, 800, 180], { size: 170, font: 'Anton', align: 'center', lineHeight: 1.05, color: '#FF3366', name: 'Titular 2' }),
    text('en compras desde $499', [140, 690, 800, 52], { size: 40, weight: 600, align: 'center', color: '#011627', name: 'Condición' }),
    text('Hasta el domingo', [140, 970, 800, 44], { size: 34, weight: 600, align: 'center', color: '#011627', name: 'Vigencia' }),
  ]);
}
