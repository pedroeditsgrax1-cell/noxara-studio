// Subtítulos escritos a mano (mejora, bloque 2): leer y escribir archivos .srt y el texto con estilo
// de subtítulo. Puro. Los colores son contenido del video, no de la interfaz.
import type { BaseObject, TextObject } from '../document/model';
import { safeZone } from './safe-zone';

export interface Cue {
  /** Milisegundos de la página. */
  start: number;
  end: number;
  text: string;
}

export const MAX_CUES = 2000;
const MAX_CUE_TEXT = 2000;

const TIME = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;

function parseTime(text: string): number | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return Number(h) * 3600000 + Number(m) * 60000 + Number(s) * 1000 + Number((ms ?? '0').padEnd(3, '0'));
}

/** Lee un .srt (también acepta el punto decimal de WebVTT). Las etiquetas como <i> se quitan. */
export function parseSrt(source: string): Cue[] {
  const blocks = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trimEnd());
    const timeIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeIndex < 0) continue;
    const [left, right] = (lines[timeIndex] as string).split('-->');
    const start = parseTime(left ?? '');
    const end = parseTime(right ?? '');
    if (start === null || end === null || end <= start) continue;
    const text = lines
      .slice(timeIndex + 1)
      .join('\n')
      .replace(/<[^>]*>/g, '')
      .trim()
      .slice(0, MAX_CUE_TEXT);
    if (text === '') continue;
    cues.push({ start, end, text });
    if (cues.length >= MAX_CUES) break;
  }
  return cues.sort((a, b) => a.start - b.start);
}

export function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${pad(Math.floor(safe / 3600000))}:${pad(Math.floor(safe / 60000) % 60)}:${pad(Math.floor(safe / 1000) % 60)},${pad(safe % 1000, 3)}`;
}

export function formatSrt(cues: readonly Cue[]): string {
  return cues.map((cue, index) => `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`).join('\n');
}

/** Tamaño de letra de un subtítulo: el 5,5 % del lado corto de la página. */
export function subtitleFontSize(page: { width: number; height: number }): number {
  return Math.max(12, Math.round(Math.min(page.width, page.height) * 0.055));
}

/**
 * Caja de un subtítulo de `lines` líneas abajo y al centro de la página. Mejora, bloque 4: en
 * historias y videos verticales queda dentro de la zona segura (lo que no tapan las redes).
 */
export function subtitleBox(page: { width: number; height: number }, fontSize: number, lines: number): Pick<BaseObject, 'x' | 'y' | 'width' | 'height'> {
  const height = Math.round(fontSize * 1.2 * Math.max(1, lines));
  const zone = safeZone(page);
  if (zone) {
    const width = zone.right - zone.left;
    return { x: zone.left, y: Math.max(zone.top, zone.bottom - height), width, height };
  }
  const width = Math.round(page.width * 0.9);
  return { x: Math.round((page.width - width) / 2), y: Math.round(page.height * 0.9 - height), width, height };
}

/** Texto con estilo de subtítulo: blanco con contorno negro, centrado y en negrita. */
export function subtitleText(base: Omit<BaseObject, 'x' | 'y' | 'width' | 'height'>, text: string, page: { width: number; height: number }): TextObject {
  const fontSize = subtitleFontSize(page);
  return {
    ...base,
    ...subtitleBox(page, fontSize, text.split('\n').length),
    type: 'text',
    text,
    fontFamily: 'Inter Variable',
    fontSize,
    fontWeight: 700,
    italic: false,
    underline: false,
    color: '#FFFFFF',
    align: 'center',
    lineHeight: 1.2,
    letterSpacing: 0,
    stroke: '#000000',
    strokeWidth: Math.max(1, Math.round(fontSize * 0.14)),
    gradient: null,
    curve: 0,
  };
}
