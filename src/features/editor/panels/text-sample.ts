// Muestra de un estilo de texto en HTML (mejora, bloque 5): las mismas propiedades del modelo, a
// escala de la muestra. Los colores llegan del estilo (contenido), nunca escritos aquí.
import type { CSSProperties } from 'react';
import type { TextObject } from '../../../core/document/model';

export function textSampleStyle(patch: Partial<TextObject>, sampleSize: number): CSSProperties {
  const k = sampleSize / Math.max(1, patch.fontSize ?? sampleSize);
  const style: CSSProperties = {
    fontFamily: patch.fontFamily ? `"${patch.fontFamily}", "Inter Variable", sans-serif` : undefined,
    fontWeight: patch.fontWeight,
    fontStyle: patch.italic ? 'italic' : undefined,
    fontSize: sampleSize,
    lineHeight: 1.25,
    letterSpacing: patch.letterSpacing ? patch.letterSpacing * k : undefined,
    color: patch.color,
  };
  if (patch.stroke && patch.strokeWidth) {
    style.WebkitTextStroke = `${Math.max(0.5, patch.strokeWidth * k * 2)}px ${patch.stroke}`;
    style.paintOrder = 'stroke fill';
  }
  if (patch.shadow) style.textShadow = `${patch.shadow.offsetX * k}px ${patch.shadow.offsetY * k}px ${patch.shadow.blur * k}px ${patch.shadow.color}`;
  return style;
}

/** Caja de fondo de la muestra (por línea, como en el lienzo). */
export function boxSampleStyle(patch: Partial<TextObject>, sampleSize: number): CSSProperties | undefined {
  if (!patch.box) return undefined;
  return {
    background: patch.box.color,
    padding: `${patch.box.padding * sampleSize * 0.5}px ${patch.box.padding * sampleSize}px`,
    borderRadius: patch.box.radius * sampleSize,
    boxDecorationBreak: 'clone',
    WebkitBoxDecorationBreak: 'clone',
  };
}
