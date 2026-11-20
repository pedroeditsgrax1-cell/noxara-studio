// Conversión documento ↔ motor en lo que se puede aislar de Fabric.
import { describe, expect, it } from 'vitest';
import type { DocumentObject, EllipseObject, GroupObject, ImageObject, RectObject, TextObject } from '../core/document/model';
import { TEXT_LINE_FACTOR, cornerRadius, cssFont, fontStack, frameToPatch, imageRects, modelFrame, strokeProps, textCenter, textEditPatch, textStyle } from './geometry';

const base = { name: 'n', x: 120.5, y: 40, width: 300, height: 200, rotation: 33.5, opacity: 0.4, locked: false, visible: true, shadow: null };

const rect: RectObject = { ...base, id: 'r', type: 'rect', fill: '#123456', stroke: '#ABCDEF', strokeWidth: 3, gradient: null, cornerRadius: 12 };
const ellipse: EllipseObject = { ...base, id: 'e', type: 'ellipse', fill: '#123456', stroke: null, strokeWidth: 0, gradient: null };
const image: ImageObject = { ...base, id: 'i', type: 'image', src: 'asset:abc', fit: 'cover' };
const text: TextObject = {
  ...base,
  id: 't',
  type: 'text',
  text: 'Hola',
  fontFamily: 'Sora Variable',
  fontSize: 40,
  fontWeight: 700,
  italic: true,
  color: '#FF0000',
  align: 'center',
  lineHeight: 1.4,
  letterSpacing: 8,
  underline: false,
  stroke: null,
  strokeWidth: 0,
  gradient: null,
  curve: 0,
};
const group: GroupObject = { ...base, id: 'g', type: 'group', children: [rect, text] };

describe('ida y vuelta sin pérdida', () => {
  it.each<[string, DocumentObject]>([
    ['rectángulo', rect],
    ['elipse', ellipse],
    ['imagen', image],
    ['texto', text],
    ['grupo', group],
  ])('un %s sin tocar sale idéntico', (_name, model) => {
    const patched = { ...model, ...frameToPatch(model, modelFrame(model)) };
    expect(patched).toEqual(model);
  });

  it('el centro del lienzo es el centro del objeto', () => {
    expect(modelFrame(rect)).toMatchObject({ left: 270.5, top: 140, angle: 33.5, scaleX: 1, scaleY: 1 });
  });
});

describe('lo que deja un gesto', () => {
  it('mover solo cambia la posición', () => {
    const frame = { ...modelFrame(rect), left: 400, top: 300 };
    expect(frameToPatch(rect, frame)).toEqual({ x: 250, y: 200, width: 300, height: 200, rotation: 33.5 });
  });

  it('girar normaliza el ángulo', () => {
    expect(frameToPatch(rect, { ...modelFrame(rect), angle: 270 }).rotation).toBe(-90);
    expect(frameToPatch(rect, { ...modelFrame(rect), angle: 180 }).rotation).toBe(180);
  });

  it('escalar deja la escala en el tamaño, conservando el centro', () => {
    const patch = frameToPatch(rect, { ...modelFrame(rect), scaleX: 2, scaleY: 0.5 }) as RectObject;
    expect(patch).toMatchObject({ width: 600, height: 100, x: -29.5, y: 90, cornerRadius: 6 });
  });

  it('nunca deja un tamaño de cero', () => {
    const patch = frameToPatch(rect, { ...modelFrame(rect), scaleX: 0, scaleY: 0 });
    expect(patch.width).toBe(1);
    expect(patch.height).toBe(1);
  });

  it('escalar un grupo escala a sus hijos', () => {
    const patch = frameToPatch(group, { ...modelFrame(group), scaleX: 2, scaleY: 2 }) as GroupObject;
    expect(patch.children[0]?.width).toBe(600);
    expect((patch.children[1] as TextObject).fontSize).toBe(80);
  });

  it('una imagen escalada conserva su recurso y su ajuste', () => {
    const patch = frameToPatch(image, { ...modelFrame(image), scaleX: 3, scaleY: 3 }) as ImageObject;
    expect({ ...image, ...patch }).toMatchObject({ src: 'asset:abc', fit: 'cover', width: 900 });
  });

  it('no acumula ruido de coma flotante', () => {
    const patch = frameToPatch(rect, { ...modelFrame(rect), left: 100.1 + 0.2 });
    expect(patch.x).toBe(-49.7);
  });
});

describe('estilo', () => {
  it('traduce el texto a las unidades del lienzo', () => {
    const style = textStyle(text);
    expect(style.lineHeight * TEXT_LINE_FACTOR).toBeCloseTo(1.4);
    expect(style.charSpacing).toBe(200);
    expect(style).toMatchObject({ fontStyle: 'italic', fill: '#FF0000', textAlign: 'center', fontWeight: 700 });
  });

  it('un objeto sin contorno no dibuja ninguno, aunque conserve el grosor', () => {
    expect(strokeProps({ stroke: null, strokeWidth: 9 })).toEqual({ stroke: null, strokeWidth: 0 });
  });

  it('el radio de esquina no pasa de la mitad del lado', () => {
    expect(cornerRadius({ cornerRadius: 500, width: 100, height: 40 })).toBe(20);
  });
});

describe('colocar texto', () => {
  it('si el alto medido coincide, no mueve nada', () => {
    const { left, top } = textCenter({ ...text, rotation: 0 }, text.height);
    expect(left).toBeCloseTo(270.5);
    expect(top).toBeCloseTo(140);
  });

  it('mantiene el borde superior cuando el texto mide más que el modelo', () => {
    const center = textCenter({ ...text, rotation: 0 }, 300);
    expect(center.top - 150).toBeCloseTo(40);
  });

  it('respeta el giro', () => {
    const center = textCenter({ ...text, rotation: 90 }, 300);
    expect(center.left).toBeCloseTo(270.5 - 50);
    expect(center.top).toBeCloseTo(140);
  });
});

describe('imagen dentro de su caja', () => {
  it('«ver completa» deja bandas y no recorta', () => {
    const rects = imageRects('contain', { width: 400, height: 200 }, { width: 100, height: 100 });
    expect(rects).toMatchObject({ sx: 0, sy: 0, sw: 400, sh: 200, dw: 100, dh: 50, dx: -50, dy: -25 });
  });

  it('«llenar el marco» recorta centrado y no deja bandas', () => {
    const rects = imageRects('cover', { width: 400, height: 200 }, { width: 100, height: 100 });
    expect(rects).toMatchObject({ sx: 100, sy: 0, sw: 200, sh: 200, dx: -50, dy: -50, dw: 100, dh: 100 });
  });
});

describe('edición de texto', () => {
  it('salir sin cambiar el texto no produce ningún cambio', () => {
    // El alto medido no coincide con el guardado: antes esto creaba un paso de historial.
    expect(textEditPatch(text, text.text, { ...modelFrame(text), height: 87.01 })).toBeNull();
  });

  it('un texto nuevo sí se guarda, con su geometría', () => {
    expect(textEditPatch(text, 'Adiós', modelFrame(text))).toMatchObject({ text: 'Adiós', width: 300 });
  });
});

describe('fuentes y contornos', () => {
  it('una fuente importada lleva respaldo; una del catálogo, no', () => {
    expect(fontStack('nxf-abc')).toContain('Inter Variable');
    expect(fontStack('Sora Variable')).toBe('Sora Variable');
  });

  it('el estilo del texto incluye subrayado y contorno detrás del relleno', () => {
    const style = textStyle({ ...text, underline: true, stroke: '#000000', strokeWidth: 3 });
    expect(style).toMatchObject({ underline: true, stroke: '#000000', strokeWidth: 3, paintFirst: 'stroke' });
    expect(textStyle(text).strokeWidth).toBe(0);
  });

  it('la declaración de fuente coincide con la del lienzo', () => {
    expect(cssFont({ italic: true, fontWeight: 700, fontSize: 20, fontFamily: 'Sora Variable' })).toBe('italic 700 20px "Sora Variable"');
  });
});
