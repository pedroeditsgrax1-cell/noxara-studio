// Piezas sueltas para tablas y gráficas (versión 1.2.2, etapa 3). Puro: objetos del documento
// con id nuevo, colocados desde la esquina (0, 0); quien los inserta los mueve a su lugar.
import { newId } from '../ids';
import type { BaseObject, RectObject, TextAlign, TextObject } from '../document/model';

export interface TextLook {
  font: string;
  color: string;
}

export function base(name: string, x: number, y: number, width: number, height: number): BaseObject {
  return { id: newId(), name, x, y, width, height, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };
}

export function box(name: string, x: number, y: number, width: number, height: number, fill: string, stroke: string | null = null, strokeWidth = 0, radius = 0): RectObject {
  return { ...base(name, x, y, width, height), type: 'rect', fill, stroke, strokeWidth: stroke ? strokeWidth : 0, gradient: null, cornerRadius: radius };
}

/** Un renglón de texto centrado en vertical dentro de `height`. */
export function label(value: string, x: number, y: number, width: number, height: number, size: number, look: TextLook, align: TextAlign, weight = 400): TextObject {
  const lineHeight = 1.2;
  const textHeight = size * lineHeight;
  return {
    ...base(value || 'Texto', x, y + (height - textHeight) / 2, width, textHeight),
    type: 'text',
    text: value,
    fontFamily: look.font,
    fontSize: size,
    fontWeight: weight,
    italic: false,
    underline: false,
    color: look.color,
    align,
    lineHeight,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
  };
}

/** Tamaño de letra para que `chars` caracteres quepan en `width` y en `height`. */
export function fitSize(chars: number, width: number, height: number, max = Infinity): number {
  const byWidth = width / Math.max(1, chars * 0.58);
  return Math.max(6, Math.min(max, height * 0.5, byWidth));
}

/** Número corto: 1234 → «1,234», 1.5 → «1.5». */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString('es-MX', { maximumFractionDigits: 2 });
}
