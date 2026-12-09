// Plantillas de Roblox (versión 1.2.2, etapa 3). Tamaños que pide Roblox al subir cada cosa:
// icono del juego, miniatura, insignia, pase, playera, ropa clásica y un kit de interfaz.
// Se exportan en PNG; con «Quitar el fondo» al exportar, salen transparentes.
import { CLOTHING_REGIONS, CLOTHING_SIZE, type ClothingRegion } from '../../core/roblox/clothing';
import { DPI_SCREEN } from '../../core/document/units';
import type { DocumentObject, Page } from '../../core/document/model';
import { animate, design, DISPLAY_FONT, ellipse, frame, linear, motion, page, polygon, rect, solid, text } from './builders';

const INK = '#0B1020';
const WHITE = '#FFFFFF';
const EMPTY = '#CBD5E1';
const GOLD = '#FACC15';
const shadow = (blur: number, y: number) => ({ color: '#00000066', blur, offsetX: 0, offsetY: y });

function square(name: string, size: number, pages: Page[]) {
  return design({ name, kind: 'square', width: size, height: size, unit: 'px', dpi: DPI_SCREEN, pages });
}

/** Icono del juego, 512 × 512. Roblox le redondea las esquinas: lo importante, al centro. */
export const robloxIcon = () =>
  square('Roblox · Icono del juego', 512, [
    page('Icono', linear(135, '#2563EB', '#7C3AED'), [
      frame([0, 0, 512, 512], 'square', EMPTY, { name: '{{imagen}}' }),
      text('MI JUEGO', [32, 386, 448, 90], { font: DISPLAY_FONT, size: 76, weight: 800, color: WHITE, align: 'center', stroke: INK, strokeWidth: 10, name: 'Título' }),
    ]),
  ]);

/** Miniatura del juego, 1920 × 1080 (la que sale en la página del juego). */
export const robloxThumbnail = () =>
  design({
    name: 'Roblox · Miniatura del juego',
    kind: 'thumbnail',
    width: 1920,
    height: 1080,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [
      page('Miniatura', linear(160, '#0EA5E9', '#1E3A8A'), [
        frame([0, 0, 1920, 1080], 'square', EMPTY, { name: '{{imagen}}' }),
        text('MI JUEGO', [96, 640, 1300, 220], { font: DISPLAY_FONT, size: 190, weight: 800, color: WHITE, stroke: INK, strokeWidth: 22, name: 'Título' }),
        text('¡NUEVA ACTUALIZACIÓN!', [104, 870, 1100, 110], {
          font: DISPLAY_FONT,
          size: 78,
          weight: 800,
          color: INK,
          box: { color: GOLD, padding: 0.25, radius: 0.25 },
          name: 'Subtítulo',
        }),
      ]),
    ],
  });

/** Insignia (badge), 512 × 512: Roblox la muestra recortada en círculo. */
export const robloxBadge = () =>
  square('Roblox · Insignia', 512, [
    page('Insignia', solid(WHITE), [
      frame([14, 14, 484, 484], 'circle', EMPTY, { name: '{{imagen}}', stroke: GOLD, strokeWidth: 28 }),
    ]),
  ]);

/** Pase de juego (game pass), 512 × 512: también se ve en círculo. */
export const robloxGamePass = () =>
  square('Roblox · Pase de juego', 512, [
    page('Pase', solid(WHITE), [
      frame([14, 14, 484, 484], 'circle', EMPTY, { name: '{{imagen}}', stroke: '#22C55E', strokeWidth: 28 }),
      text('VIP', [156, 372, 200, 80], { font: DISPLAY_FONT, size: 64, weight: 800, color: WHITE, align: 'center', stroke: INK, strokeWidth: 10, name: 'Texto' }),
    ]),
  ]);

/** Playera (T-shirt), 512 × 512: la imagen va al frente del torso. */
export const robloxTShirt = () =>
  square('Roblox · Playera (T-shirt)', 512, [page('Playera', solid(WHITE), [frame([56, 56, 400, 400], 'square', EMPTY, { name: '{{imagen}}' })])]);

const FACE_NAMES: Record<ClothingRegion['face'], string> = { F: 'frente', B: 'espalda', L: 'lado izquierdo', R: 'lado derecho', U: 'arriba', D: 'abajo' };

function clothing(name: string, limb: string, colors: { torso: string; limbs: string }) {
  const objects = CLOTHING_REGIONS.map((region) =>
    rect([region.x, region.y, region.width, region.height], region.part === 'torso' ? colors.torso : colors.limbs, {
      name: `${region.part === 'torso' ? 'Torso' : `${limb} ${region.part}`}: ${FACE_NAMES[region.face]}`,
    }),
  );
  return design({
    name,
    kind: 'custom',
    width: CLOTHING_SIZE.width,
    height: CLOTHING_SIZE.height,
    unit: 'px',
    dpi: DPI_SCREEN,
    pages: [page('Hoja 1', solid(WHITE), objects)],
  });
}

/** Camisa clásica, 585 × 559. Cada cara del torso y de los brazos ya viene pintada para cambiarle el color. */
export const robloxShirt = () => clothing('Roblox · Camisa clásica', 'Brazo', { torso: '#2563EB', limbs: '#1D4ED8' });

/** Pantalón clásico, 585 × 559 (la misma hoja: arriba la cadera y abajo las piernas). */
export const robloxPants = () => clothing('Roblox · Pantalón clásico', 'Pierna', { torso: '#334155', limbs: '#1E293B' });

// ---- Kit de interfaz: una pieza por página, en PNG transparente ----

function button(label: string, from: string, to: string, edge: string): DocumentObject[] {
  return [
    rect([56, 196, 400, 132], edge, { radius: 36, name: 'Borde del botón', shadow: shadow(18, 10) }),
    rect([56, 184, 400, 128], from, { radius: 36, gradient: { angle: 90, from, to }, name: 'Botón' }),
    rect([80, 196, 352, 40], WHITE, { radius: 20, opacity: 0.25, name: 'Brillo' }),
    text(label, [56, 212, 400, 80], { font: DISPLAY_FONT, size: 60, weight: 800, color: WHITE, align: 'center', stroke: INK, strokeWidth: 8, name: 'Texto del botón' }),
  ];
}

function bar(fill: number): DocumentObject[] {
  const inner = 400 * fill;
  return [
    rect([48, 216, 416, 80], INK, { radius: 40, name: 'Marco de la barra', shadow: shadow(12, 6) }),
    rect([56, 224, 400, 64], '#3F1D24', { radius: 32, name: 'Fondo de la barra' }),
    ...(inner > 0 ? [rect([56, 224, inner, 64], '#22C55E', { radius: 32, gradient: { angle: 90, from: '#4ADE80', to: '#16A34A' }, name: 'Vida' })] : []),
    text(`${Math.round(fill * 100)} / 100`, [56, 230, 400, 52], { font: DISPLAY_FONT, size: 38, weight: 800, color: WHITE, align: 'center', stroke: INK, strokeWidth: 6, name: 'Número' }),
  ];
}

const clear = solid(WHITE);

export const robloxUiKit = () =>
  square('Roblox · Kit de interfaz', 512, [
    page('Botón jugar', clear, button('JUGAR', '#4ADE80', '#16A34A', '#14532D')),
    page('Botón tienda', clear, button('TIENDA', '#FDE047', '#F59E0B', '#92400E')),
    page('Botón salir', clear, button('SALIR', '#F87171', '#DC2626', '#7F1D1D')),
    page('Barra de vida llena', clear, bar(1)),
    page('Barra de vida a la mitad', clear, bar(0.5)),
    page('Marco de panel', clear, [
      rect([40, 40, 432, 432], '#1E293B', { radius: 40, stroke: GOLD, strokeWidth: 14, name: 'Panel', shadow: shadow(24, 12) }),
      rect([40, 40, 432, 96], '#334155', { radius: 40, name: 'Barra de título' }),
      text('INVENTARIO', [40, 60, 432, 60], { font: DISPLAY_FONT, size: 44, weight: 800, color: WHITE, align: 'center', name: 'Título del panel' }),
    ]),
    page('Ranura de inventario', clear, [
      rect([96, 96, 320, 320], '#0F172A', { radius: 44, stroke: '#64748B', strokeWidth: 14, name: 'Ranura', shadow: shadow(16, 8) }),
      rect([124, 124, 264, 120], WHITE, { radius: 30, opacity: 0.08, name: 'Brillo' }),
      text('x1', [300, 340, 100, 60], { font: DISPLAY_FONT, size: 44, weight: 800, color: WHITE, align: 'right', stroke: INK, strokeWidth: 6, name: 'Cantidad' }),
    ]),
    page('Botón cerrar', clear, [
      ellipse([136, 136, 240, 240], '#DC2626', { stroke: INK, strokeWidth: 14, name: 'Botón', shadow: shadow(16, 8) }),
      text('X', [136, 160, 240, 190], { font: DISPLAY_FONT, size: 160, weight: 800, color: WHITE, align: 'center', name: 'X' }),
    ]),
    page('Moneda', clear, [
      ellipse([116, 116, 280, 280], GOLD, { stroke: '#A16207', strokeWidth: 18, gradient: { angle: 90, from: '#FDE047', to: '#EAB308' }, name: 'Moneda', shadow: shadow(16, 8) }),
      polygon([196, 196, 120, 120], '#A16207', 4, { name: 'Rombo' }),
    ]),
  ]);

// ---- Videos promocionales (etapa 3, mejora 35): TikTok/Shorts vertical y YouTube horizontal ----

interface PromoSize {
  width: number;
  height: number;
}

/**
 * Tres escenas: gancho («¡NUEVO JUEGO!»), juego (marco para tu captura o clip) con frases que
 * entran una tras otra, y cierre con el nombre y «Juega gratis». Fuente grande y con contorno para
 * que se lea en el celular.
 */
function promo(name: string, size: PromoSize) {
  const { width: w, height: h } = size;
  const vertical = h > w;
  const unit = Math.min(w, h) / 1080;
  // En vertical, TikTok y Reels tapan la franja derecha con sus botones: los textos se quedan antes.
  const textX = w * 0.06;
  const textWidth = vertical ? w * 0.81 : w * 0.88;
  const title = (value: string, y: number, wanted: number, color: string, start: number, extra: { end?: number } = {}) => {
    // En una sola línea: si no cabe, la letra se achica (letra gruesa ≈ 0.7 del tamaño por carácter).
    const fontSize = Math.min(wanted, textWidth / (value.length * 0.7));
    return text(value, [textX, y + (wanted - fontSize) * 0.625, textWidth, fontSize * 1.25], {
      font: DISPLAY_FONT,
      size: fontSize,
      weight: 800,
      color,
      align: 'center',
      stroke: INK,
      strokeWidth: fontSize * 0.12,
      name: value,
      animation: animate(start, motion('pop', 500, 'back'), extra.end ? motion('fade', 300, 'ease-in') : null, { end: extra.end }),
    });
  };
  const hook = page(
    'Gancho',
    linear(160, '#7C3AED', '#1E1B4B'),
    [
      ellipse([w / 2 - 420 * unit, h / 2 - 420 * unit, 840 * unit, 840 * unit], GOLD, { name: 'Destello', opacity: 0.18, animation: animate(0, motion('zoom', 700, 'ease-out'), null, { emphasis: { type: 'pulse', duration: 1200 } }) }),
      title('¡NUEVO JUEGO', h / 2 - 260 * unit, 150 * unit, WHITE, 200),
      title('EN ROBLOX!', h / 2 - 60 * unit, 170 * unit, GOLD, 600),
    ],
    { duration: 2500 },
  );
  const shot = vertical ? [w * 0.06, h * 0.2, w * 0.88, w * 0.88 * (9 / 16) * 1.9] : [w * 0.18, h * 0.08, w * 0.64, h * 0.64];
  const phrases = ['Poda setos', 'Gana monedas', 'Decora tu local'];
  const gameplay = page(
    'Juego',
    solid('#0F172A'),
    [
      frame(shot as [number, number, number, number], 'square', EMPTY, { name: '{{imagen}}', stroke: GOLD, strokeWidth: 10 * unit, animation: animate(0, motion('zoom', 500, 'ease-out')) }),
      ...phrases.map((phrase, index) =>
        title(phrase.toUpperCase(), vertical ? h * 0.72 : h * 0.76, (vertical ? 120 : 100) * unit, index % 2 ? GOLD : WHITE, 400 + index * 1600, {
          end: index < phrases.length - 1 ? 400 + (index + 1) * 1600 : undefined,
        }),
      ),
    ],
    { duration: 5400 },
  );
  const close = page(
    'Cierre',
    linear(160, '#16A34A', '#14532D'),
    [
      title('MI JUEGO', h / 2 - 300 * unit, 170 * unit, WHITE, 100),
      text('¡JUEGA GRATIS!', [textX + textWidth / 2 - 380 * unit, h / 2 - 40 * unit, 760 * unit, 130 * unit], {
        font: DISPLAY_FONT,
        size: 84 * unit,
        weight: 800,
        color: INK,
        align: 'center',
        box: { color: GOLD, padding: 0.3, radius: 0.3 },
        name: 'Botón',
        animation: animate(600, motion('pop', 500, 'back'), null, { emphasis: { type: 'pulse', duration: 1000 } }),
      }),
      text('Búscalo en Roblox', [textX, h / 2 + 150 * unit, textWidth, 80 * unit], {
        font: DISPLAY_FONT,
        size: 60 * unit,
        weight: 700,
        color: WHITE,
        align: 'center',
        name: 'Indicación',
        animation: animate(1100, motion('slide', 500, 'ease-out', 'up')),
      }),
    ],
    { duration: 3500 },
  );
  return design({ name, kind: 'video', width: w, height: h, unit: 'px', dpi: DPI_SCREEN, pages: [hook, gameplay, close] });
}

/** Video vertical para TikTok, Reels y Shorts (1080 × 1920). */
export const robloxPromoVertical = () => promo('Roblox · Video promocional vertical', { width: 1080, height: 1920 });

/** Video horizontal para YouTube (1920 × 1080). */
export const robloxPromoWide = () => promo('Roblox · Video promocional para YouTube', { width: 1920, height: 1080 });
