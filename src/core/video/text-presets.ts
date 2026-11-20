// Estilos de subtítulo y títulos animados listos (mejora, bloque 5). Puro. Combinaciones propias de
// las propiedades que ya existen (tipografía, contorno, sombra, caja de fondo, palabras resaltadas y
// animaciones), así que después se siguen ajustando a mano. Los colores son contenido del video.
import type { BaseObject, DocumentObject, MotionEffect, ObjectAnimation, RectObject, TextObject } from '../document/model';
import { longestWordIndex } from '../document/text-style';
import { safeZone } from './safe-zone';
import { subtitleFontSize } from './subtitles';

/** Fondo de las muestras de los estilos en el panel: un video oscuro cualquiera. */
export const SAMPLE_BACKDROP = '#26232E';

export const SUBTITLE_STYLE_IDS = ['clasico', 'grande', 'caja', 'resaltada', 'cinta', 'neon', 'minimo'] as const;
export type SubtitleStyleId = (typeof SUBTITLE_STYLE_IDS)[number];

type PageSize = { width: number; height: number };

const STYLE_RESET: Partial<TextObject> = { stroke: null, strokeWidth: 0, shadow: null, gradient: null, box: null, highlight: null, italic: false, curve: 0, letterSpacing: 0, align: 'center', lineHeight: 1.2 };

/** Lo que cambia un estilo de subtítulo en un texto. La caja (posición) la recoloca quien lo aplica. */
export function subtitleStylePatch(id: SubtitleStyleId, text: Pick<TextObject, 'text'>, page: PageSize): Partial<TextObject> {
  const base = subtitleFontSize(page);
  const round = (value: number) => Math.max(1, Math.round(value));
  switch (id) {
    case 'clasico':
      return { ...STYLE_RESET, fontFamily: 'Inter Variable', fontSize: base, fontWeight: 700, color: '#FFFFFF', stroke: '#000000', strokeWidth: round(base * 0.14) };
    case 'grande': {
      const fontSize = round(base * 1.4);
      return { ...STYLE_RESET, fontFamily: 'Anton', fontSize, fontWeight: 400, color: '#FFFFFF', stroke: '#000000', strokeWidth: round(fontSize * 0.16), letterSpacing: round(fontSize * 0.02), lineHeight: 1.1 };
    }
    case 'caja':
      return { ...STYLE_RESET, fontFamily: 'Inter Variable', fontSize: base, fontWeight: 600, color: '#FFFFFF', box: { color: '#000000B3', padding: 0.35, radius: 0.25 }, lineHeight: 1.45 };
    case 'resaltada': {
      const word = longestWordIndex(text.text);
      return {
        ...STYLE_RESET,
        fontFamily: 'Montserrat Variable',
        fontSize: round(base * 1.1),
        fontWeight: 800,
        color: '#FFFFFF',
        stroke: '#000000',
        strokeWidth: round(base * 0.13),
        highlight: { color: '#FACC15', words: word === null ? [] : [word] },
      };
    }
    case 'cinta':
      return { ...STYLE_RESET, fontFamily: 'Space Grotesk Variable', fontSize: base, fontWeight: 700, color: '#111111', box: { color: '#FACC15', padding: 0.3, radius: 0 }, lineHeight: 1.45 };
    case 'neon':
      return { ...STYLE_RESET, fontFamily: 'Montserrat Variable', fontSize: base, fontWeight: 700, color: '#FDF4FF', shadow: { color: '#D946EF', blur: round(base * 0.5), offsetX: 0, offsetY: 0 } };
    case 'minimo':
      return { ...STYLE_RESET, fontFamily: 'Inter Variable', fontSize: round(base * 0.9), fontWeight: 500, color: '#FFFFFF', shadow: { color: '#000000A6', blur: round(base * 0.3), offsetX: 0, offsetY: round(base * 0.06) } };
  }
}

// ---- Títulos animados ----

export const ANIMATED_TITLE_IDS = ['impacto', 'deslizar', 'rebote', 'acercar', 'giro', 'flotar', 'dos-lineas', 'etiqueta', 'parpadeo'] as const;
export type AnimatedTitleId = (typeof ANIMATED_TITLE_IDS)[number];

/** Textos de ejemplo (originales) de cada título. */
export interface TitleWords {
  main: string;
  second: string;
}

type Base = Omit<BaseObject, 'x' | 'y' | 'width' | 'height'>;

function motion(type: MotionEffect['type'], duration: number, easing: MotionEffect['easing'], direction: MotionEffect['direction'] = 'up'): MotionEffect {
  return { type, direction, duration, easing };
}

function animation(start: number, enter: MotionEffect | null, exit: MotionEffect | null, extra: Partial<ObjectAnimation> = {}): ObjectAnimation {
  return { start, end: null, enter, exit, emphasis: null, keyframes: [], ...extra };
}

/** Rectángulo de la página donde va un título: la zona segura en verticales; el 84 % central en lo demás. */
function titleArea(page: PageSize): { left: number; top: number; width: number; height: number } {
  const zone = safeZone(page);
  if (zone) return { left: zone.left, top: zone.top, width: zone.right - zone.left, height: zone.bottom - zone.top };
  const width = Math.round(page.width * 0.84);
  const height = Math.round(page.height * 0.84);
  return { left: Math.round((page.width - width) / 2), top: Math.round((page.height - height) / 2), width, height };
}

interface TextLook {
  font: string;
  size: number;
  weight: number;
  color: string;
  italic?: boolean;
  stroke?: string | null;
  strokeWidth?: number;
  spacing?: number;
  shadow?: TextObject['shadow'];
  lineHeight?: number;
}

function titleText(base: Base, value: string, look: TextLook, box: { x: number; y: number; width: number }, anim: ObjectAnimation): TextObject {
  const lineHeight = look.lineHeight ?? 1.15;
  const lines = value.split('\n').length;
  return {
    ...base,
    x: box.x,
    y: box.y,
    width: box.width,
    height: Math.round(look.size * lineHeight * lines),
    type: 'text',
    text: value,
    fontFamily: look.font,
    fontSize: look.size,
    fontWeight: look.weight,
    italic: look.italic ?? false,
    underline: false,
    color: look.color,
    align: 'center',
    lineHeight,
    letterSpacing: look.spacing ?? 0,
    stroke: look.stroke ?? null,
    strokeWidth: look.stroke ? (look.strokeWidth ?? 0) : 0,
    gradient: null,
    curve: 0,
    shadow: look.shadow ?? null,
    animation: anim,
  };
}

/**
 * Objetos de un título animado, centrados en la zona útil de la página. `bases` da las propiedades
 * comunes (id y nombre nuevos) de cada objeto; `dark` dice si el fondo es oscuro. Las alturas son
 * una estimación: quien los inserta los mide con el motor.
 */
export function animatedTitle(id: AnimatedTitleId, page: PageSize, dark: boolean, start: number, words: TitleWords, bases: (count: number) => Base[]): DocumentObject[] {
  const area = titleArea(page);
  const short = Math.min(page.width, page.height);
  const ink = dark ? '#FFFFFF' : '#111111';
  const contrast = dark ? '#000000' : '#FFFFFF';
  const centerY = area.top + area.height / 2;
  const full = { x: area.left, width: area.width };
  const one = (look: TextLook, anim: ObjectAnimation, value = words.main): DocumentObject[] => {
    const [base] = bases(1);
    const height = look.size * (look.lineHeight ?? 1.15) * value.split('\n').length;
    return [titleText(base as Base, value, look, { ...full, y: Math.round(centerY - height / 2) }, anim)];
  };
  switch (id) {
    case 'impacto': {
      const size = Math.round(short * 0.13);
      return one({ font: 'Anton', size, weight: 400, color: ink, stroke: contrast, strokeWidth: Math.round(size * 0.05), spacing: Math.round(size * 0.02) }, animation(start, motion('pop', 500, 'back'), motion('fade', 400, 'ease-in'), { emphasis: { type: 'pulse', duration: 1400 } }));
    }
    case 'deslizar':
      return one({ font: 'Montserrat Variable', size: Math.round(short * 0.095), weight: 800, color: ink }, animation(start, motion('slide', 700, 'ease-out', 'down'), motion('slide', 500, 'ease-in', 'up')));
    case 'rebote':
      return one({ font: 'Sora Variable', size: Math.round(short * 0.1), weight: 800, color: ink }, animation(start, motion('drop', 900, 'bounce'), motion('fade', 400, 'ease-in')));
    case 'acercar':
      return one(
        { font: 'Playfair Display Variable', size: Math.round(short * 0.11), weight: 700, italic: true, color: ink },
        animation(start, motion('zoom', 800, 'ease-out'), motion('fade', 500, 'ease-in'), {
          keyframes: [
            { id: 'acercar-a', time: start + 800, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' },
            { id: 'acercar-b', time: start + 3800, dx: 0, dy: 0, scale: 1.08, rotation: 0, opacity: 1, easing: 'ease-in-out' },
          ],
        }),
      );
    case 'giro':
      return one({ font: 'Space Grotesk Variable', size: Math.round(short * 0.09), weight: 700, color: ink }, animation(start, motion('spin', 800, 'ease-out'), motion('spin', 500, 'ease-in')));
    case 'flotar':
      return one({ font: 'Nunito Variable', size: Math.round(short * 0.085), weight: 800, color: ink, shadow: { color: dark ? '#00000080' : '#0000002E', blur: Math.round(short * 0.02), offsetX: 0, offsetY: Math.round(short * 0.008) } }, animation(start, motion('fade', 600, 'ease-out'), motion('fade', 500, 'ease-in'), { emphasis: { type: 'float', duration: 2400 } }));
    case 'parpadeo':
      return one({ font: 'Lobster', size: Math.round(short * 0.12), weight: 400, color: '#F5D0FE', shadow: { color: '#D946EF', blur: Math.round(short * 0.035), offsetX: 0, offsetY: 0 } }, animation(start, motion('fade', 300, 'linear'), motion('fade', 300, 'linear'), { emphasis: { type: 'flash', duration: 1800 } }));
    case 'dos-lineas': {
      const [first, second] = bases(2) as [Base, Base];
      const big = Math.round(short * 0.14);
      const small = Math.round(short * 0.045);
      const gap = Math.round(small * 0.6);
      const total = big * 1.05 + gap + small * 1.3;
      const top = Math.round(centerY - total / 2);
      return [
        titleText(first, words.main, { font: 'Bebas Neue', size: big, weight: 400, color: ink, spacing: Math.round(big * 0.03), lineHeight: 1.05 }, { ...full, y: top }, animation(start, motion('slide', 600, 'ease-out', 'left'), motion('slide', 400, 'ease-in', 'right'))),
        titleText(second, words.second, { font: 'Inter Variable', size: small, weight: 500, color: ink, lineHeight: 1.3 }, { ...full, y: Math.round(top + big * 1.05 + gap) }, animation(start + 400, motion('fade', 600, 'ease-out'), motion('fade', 400, 'ease-in'))),
      ];
    }
    case 'etiqueta': {
      const [plate, label] = bases(2) as [Base, Base];
      const size = Math.round(short * 0.07);
      const width = Math.min(area.width, Math.round(size * Math.max(4, words.main.length * 0.62) + size * 1.4));
      const height = Math.round(size * 1.9);
      const x = Math.round(area.left + (area.width - width) / 2);
      const y = Math.round(centerY - height / 2);
      const rect: RectObject = {
        ...plate,
        x,
        y,
        width,
        height,
        type: 'rect',
        fill: '#7C3AED',
        stroke: null,
        strokeWidth: 0,
        gradient: { angle: 0, from: '#7C3AED', to: '#DB2777' },
        cornerRadius: Math.round(height / 2),
        animation: animation(start, motion('pop', 500, 'back'), motion('zoom', 400, 'ease-in')),
      };
      return [rect, titleText(label, words.main, { font: 'Montserrat Variable', size, weight: 800, color: '#FFFFFF', lineHeight: 1.1 }, { x, y: Math.round(y + (height - size * 1.1) / 2), width }, animation(start + 250, motion('fade', 400, 'ease-out'), motion('fade', 300, 'ease-in')))];
    }
  }
}
