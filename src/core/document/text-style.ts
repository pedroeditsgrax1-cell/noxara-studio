// Caja de fondo y palabras resaltadas de un texto (mejora, bloque 5). Puro: lo usan el motor, la
// miniatura SVG, los estilos de subtítulo y las pruebas.
import type { TextHighlight, TextObject } from './model';

/** Una palabra del texto: su número de orden y dónde está dentro de su línea (en caracteres). */
export interface WordSpan {
  index: number;
  /** Línea escrita (separada por saltos de línea), no la que resulta de partir por el ancho. */
  line: number;
  /** Posición en caracteres (puntos de código) dentro de la línea. */
  start: number;
  end: number;
  text: string;
}

/** Las palabras del texto, separadas por espacios y saltos de línea. */
export function wordSpans(text: string): WordSpan[] {
  const spans: WordSpan[] = [];
  let index = 0;
  text.split('\n').forEach((lineText, line) => {
    const chars = Array.from(lineText);
    let start = -1;
    for (let at = 0; at <= chars.length; at += 1) {
      const blank = at === chars.length || /\s/.test(chars[at] as string);
      if (!blank && start < 0) start = at;
      if (blank && start >= 0) {
        spans.push({ index, line, start, end: at, text: chars.slice(start, at).join('') });
        index += 1;
        start = -1;
      }
    }
  });
  return spans;
}

/** Tramos de caracteres resaltados, por línea escrita. */
export function highlightRanges(text: string, highlight: TextHighlight | null | undefined): WordSpan[] {
  if (!highlight || highlight.words.length === 0) return [];
  const chosen = new Set(highlight.words);
  return wordSpans(text).filter((span) => chosen.has(span.index));
}

/** La palabra más larga (sin contar signos): la que se resalta por omisión. */
export function longestWordIndex(text: string): number | null {
  let best: WordSpan | null = null;
  const length = (span: WordSpan) => span.text.replace(/[^\p{L}\p{N}]/gu, '').length;
  for (const span of wordSpans(text)) {
    if (!best || length(span) > length(best)) best = span;
  }
  return best ? best.index : null;
}

/** Pone o quita una palabra de las resaltadas. Sin palabras queda `null`. */
export function toggleHighlightWord(highlight: TextHighlight | null | undefined, index: number, color: string): TextHighlight | null {
  const words = new Set(highlight?.words ?? []);
  if (words.has(index)) words.delete(index);
  else words.add(index);
  if (words.size === 0) return null;
  return { color: highlight?.color ?? color, words: [...words].sort((a, b) => a - b) };
}

/** Margen (horizontal y vertical) y radio de la caja de fondo, en píxeles del documento. */
export function boxMetrics(object: Pick<TextObject, 'fontSize' | 'box'>): { padX: number; padY: number; radius: number } | null {
  if (!object.box) return null;
  const padX = object.box.padding * object.fontSize;
  const padY = object.box.padding * object.fontSize * 0.5;
  return { padX, padY, radius: object.box.radius * object.fontSize };
}
