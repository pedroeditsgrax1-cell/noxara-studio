import { describe, expect, it } from 'vitest';
import type { DocumentObject } from './model';
import { extractStyle, styleFor } from './style-copy';

const base = { id: 'a', name: 'a', x: 10, y: 20, width: 100, height: 50, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };
const rect = { ...base, type: 'rect', fill: '#FF0000', stroke: '#000000', strokeWidth: 4, gradient: null, cornerRadius: 12, opacity: 0.5 } as DocumentObject;
const text = {
  ...base,
  id: 't',
  type: 'text',
  text: 'Hola',
  fontFamily: 'Inter',
  fontSize: 40,
  fontWeight: 700,
  italic: true,
  underline: false,
  color: '#00FF00',
  align: 'center',
  lineHeight: 1.2,
  letterSpacing: 2,
  stroke: null,
  strokeWidth: 0,
  gradient: null,
  curve: 0,
} as DocumentObject;
const line = { ...base, id: 'l', type: 'line', stroke: '#111111', strokeWidth: 3, dash: 'solid', startCap: 'none', endCap: 'none' } as DocumentObject;

describe('copiar y pegar estilo', () => {
  it('pasa el relleno de una forma al color de un texto, sin tocar el contenido ni la caja', () => {
    const patch = styleFor(text, extractStyle(rect)!)!;
    expect(patch).toMatchObject({ color: '#FF0000', stroke: '#000000', strokeWidth: 4, opacity: 0.5 });
    expect(patch).not.toHaveProperty('text');
    expect(patch).not.toHaveProperty('x');
    expect(patch).not.toHaveProperty('fontFamily');
  });

  it('entre textos pasa también la letra', () => {
    const other = { ...text, id: 'u', fontFamily: 'Lora', italic: false } as DocumentObject;
    expect(styleFor(other, extractStyle(text)!)).toMatchObject({ fontFamily: 'Inter', fontWeight: 700, italic: true, align: 'center', color: '#00FF00' });
  });

  it('una línea recibe el color como trazo y nunca queda sin color', () => {
    expect(styleFor(line, extractStyle(rect)!)).toMatchObject({ stroke: '#FF0000', strokeWidth: 4 });
    const noStroke = { ...rect, stroke: null, strokeWidth: 0 } as DocumentObject;
    expect(styleFor(line, extractStyle(noStroke)!)).not.toHaveProperty('strokeWidth');
  });

  it('una forma recibe el color de una línea y el redondeo solo va a rectángulos', () => {
    expect(styleFor(rect, extractStyle(line)!)).toMatchObject({ fill: '#111111' });
    const ellipse = { ...rect, type: 'ellipse' } as DocumentObject;
    expect(styleFor(ellipse, extractStyle(rect)!)).not.toHaveProperty('cornerRadius');
  });
});
